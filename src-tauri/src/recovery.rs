//! Copies de récupération après plantage (6.8).
//!
//! **Où** : dossier de données de MarkLite, sous-dossier `recovery/` (Windows :
//! `%APPDATA%\io.github.marklite\recovery`, Linux : `~/.local/share/io.github.marklite/recovery`,
//! macOS : `~/Library/Application Support/io.github.marklite/recovery`). Jamais à côté
//! du fichier du document, et jamais DANS le fichier du document (règles 1 et 2 :
//! une copie ne marque rien « enregistré »).
//!
//! **Quoi** : un fichier JSON par document modifié (`copy-<session>-<clé>.json`) :
//! texte, nom affiché, chemin d'origine (connu de Rust seulement : le front n'envoie
//! que l'identifiant du document), fin de ligne, BOM, mode, date, et l'empreinte du
//! fichier sur laquelle la copie repose (pour dire, après un plantage, si le fichier
//! a changé depuis). **Ces copies contiennent le texte des documents**, contrairement
//! au journal.
//!
//! **Session** : chaque instance crée `session-<id>.lock` et le garde VERROUILLÉ
//! (`File::try_lock`) tant qu'elle tourne. Au démarrage, une copie dont la session
//! n'a plus de verrou vivant vient d'une instance qui ne s'est pas fermée
//! normalement : plantage (ou arrêt brutal). Une instance qui tourne encore (deux
//! instances sans instance unique, Linux sans D-Bus) garde son verrou : ses copies
//! ne sont pas proposées. Le système libère le verrou à la mort du processus, même
//! tué.
//!
//! **Quand elles disparaissent** : après un enregistrement réussi du document (le
//! front efface la copie quand le document n'est plus modifié), quand l'onglet est
//! fermé (« Ne pas enregistrer » compris), à la fermeture normale de l'application
//! (`end_session`, sur `RunEvent::Exit`), et après « Ignorer » au démarrage suivant.
//!
//! Seule l'instance principale ouvre ce dossier : un second lancement se termine dans
//! l'initialisation de `tauri-plugin-single-instance`, avant `setup` (6.2).

use crate::document::{Fingerprint, LineEnding};
use crate::error::{AppError, AppResult};
use crate::fs_ops;
use crate::registry::{DocId, DocumentRegistry};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const FORMAT_VERSION: u32 = 1;

/// Ce que le front envoie pour écrire une copie (jamais de chemin).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct CopyRequest {
    pub name: String,
    pub doc_id: Option<DocId>,
    pub content: String,
    pub line_ending: LineEnding,
    pub has_bom: bool,
    pub mode: String,
}

/// Copie écrite sur le disque.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
struct StoredCopy {
    version: u32,
    session: String,
    key: u32,
    name: String,
    path: Option<PathBuf>,
    content: String,
    line_ending: LineEnding,
    has_bom: bool,
    mode: String,
    /// Millisecondes depuis 1970 (UTC).
    saved_at: u64,
    /// Empreinte du fichier sur laquelle repose la copie (ce que MarkLite avait lu ou
    /// écrit), en hexadécimal.
    disk_stamp: Option<String>,
}

/// Copie proposée au démarrage (sans le texte ni le chemin).
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryItem {
    pub id: u64,
    pub name: String,
    pub saved_at: u64,
    /// La copie vient d'un fichier enregistré (sinon : document sans titre).
    pub has_path: bool,
    /// Le fichier a changé depuis la copie (modifié par un autre programme, ou par
    /// MarkLite après la copie).
    pub file_changed: bool,
    /// Le fichier n'existe plus.
    pub file_missing: bool,
}

/// Copie récupérée, prête à être chargée dans un onglet.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recovered {
    pub content: String,
    pub line_ending: LineEnding,
    pub has_bom: bool,
    pub mode: String,
    /// Document associé à son chemin d'origine (inscrit au registre) ; `None` : le
    /// fichier n'existe plus, ou il est déjà ouvert dans un onglet.
    pub doc_id: Option<DocId>,
    pub path: Option<String>,
    pub file_changed: bool,
    /// E3 (0.4.0) : copie d'un document PMD rouverte en PMD (le fichier n'a pas changé
    /// depuis la copie) : son état ; `content` est alors le corps récupéré. Absent :
    /// document Markdown, ou corps d'un PMD proposé comme document sans titre.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pmd: Option<crate::commands::PmdInfo>,
}

#[derive(Debug, Default)]
struct Inner {
    /// Copies laissées par des instances arrêtées : identifiant -> fichier.
    orphans: HashMap<u64, PathBuf>,
    next_id: u64,
}

#[derive(Debug)]
pub struct RecoveryStore {
    /// `None` : pas de dossier de données (rien n'est écrit, rien n'est proposé).
    dir: Option<PathBuf>,
    session: String,
    /// Verrou de la session, gardé ouvert tant que l'application tourne.
    lock: Mutex<Option<fs::File>>,
    inner: Mutex<Inner>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}

fn copy_name(session: &str, key: u32) -> String {
    format!("copy-{session}-{key}.json")
}

/// Session d'une copie, d'après son nom (`copy-<session>-<clé>.json`).
fn session_of_copy(name: &str) -> Option<&str> {
    let rest = name.strip_prefix("copy-")?.strip_suffix(".json")?;
    let (session, key) = rest.rsplit_once('-')?;
    key.parse::<u32>().ok()?;
    Some(session)
}

fn session_of_lock(name: &str) -> Option<&str> {
    name.strip_prefix("session-")?.strip_suffix(".lock")
}

impl RecoveryStore {
    /// Ouvre le dossier (le crée), prend le verrou de cette session et repère les
    /// copies laissées par des instances arrêtées. `dir` : `None` = désactivé.
    pub fn open(dir: Option<PathBuf>) -> Self {
        // Date, processus, et un compteur (plusieurs magasins dans un même processus :
        // tests ; ailleurs, le numéro de processus suffit).
        static COUNTER: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        let n = COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let session = format!("{}-{}-{n}", now_ms(), std::process::id());
        let store = Self {
            dir: None,
            session,
            lock: Mutex::new(None),
            inner: Mutex::new(Inner::default()),
        };
        let Some(dir) = dir else { return store };
        if let Err(err) = fs::create_dir_all(&dir) {
            log::warn!("récupération : dossier indisponible ({err})");
            return store;
        }
        let lock_path = dir.join(format!("session-{}.lock", store.session));
        let lock = fs::File::create(&lock_path).and_then(|file| {
            file.try_lock().map_err(std::io::Error::from)?;
            Ok(file)
        });
        match lock {
            Ok(file) => *store.lock.lock().unwrap_or_else(|e| e.into_inner()) = Some(file),
            Err(err) => {
                log::warn!("récupération : verrou de session impossible ({err})");
                return store;
            }
        }
        let mut store = store;
        store.dir = Some(dir);
        store.scan();
        store
    }

    fn inner(&self) -> std::sync::MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Sessions encore vivantes (verrou tenu par un autre processus).
    fn alive_sessions(dir: &Path, own: &str) -> Vec<String> {
        let Ok(entries) = fs::read_dir(dir) else {
            return Vec::new();
        };
        let mut alive = Vec::new();
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            let Some(session) = session_of_lock(&name) else {
                continue;
            };
            if session == own {
                continue;
            }
            let held = fs::File::open(entry.path())
                .map(|file| matches!(file.try_lock(), Err(fs::TryLockError::WouldBlock)))
                .unwrap_or(false);
            if held {
                alive.push(session.to_owned());
            } else {
                // Instance arrêtée sans fermeture normale : plantage détecté.
                log::warn!("récupération : session précédente non terminée");
                let _ = fs::remove_file(entry.path());
            }
        }
        alive
    }

    /// Repère les copies orphelines (session sans verrou vivant).
    fn scan(&self) {
        let Some(dir) = &self.dir else { return };
        let alive = Self::alive_sessions(dir, &self.session);
        let Ok(entries) = fs::read_dir(dir) else {
            return;
        };
        let mut found: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|path| {
                let name = path.file_name().map(|n| n.to_string_lossy().into_owned());
                let Some(name) = name else { return false };
                match session_of_copy(&name) {
                    Some(session) => session != self.session && !alive.iter().any(|a| a == session),
                    None => false,
                }
            })
            .collect();
        found.sort();
        let mut inner = self.inner();
        for path in found {
            inner.next_id += 1;
            let id = inner.next_id;
            inner.orphans.insert(id, path);
        }
        if !inner.orphans.is_empty() {
            log::warn!(
                "récupération : {} copie(s) d'une session arrêtée",
                inner.orphans.len()
            );
        }
    }

    /// Écrit (atomiquement) la copie du document de l'onglet `key`.
    pub fn save(&self, registry: &DocumentRegistry, key: u32, req: CopyRequest) -> AppResult<()> {
        let Some(dir) = &self.dir else { return Ok(()) };
        let (path, stamp) = match req.doc_id {
            Some(id) => (
                registry.path_of(id),
                registry.known(id).map(Fingerprint::to_hex),
            ),
            None => (None, None),
        };
        let copy = StoredCopy {
            version: FORMAT_VERSION,
            session: self.session.clone(),
            key,
            name: req.name,
            path,
            content: req.content,
            line_ending: req.line_ending,
            has_bom: req.has_bom,
            mode: req.mode,
            saved_at: now_ms(),
            disk_stamp: stamp,
        };
        let bytes = serde_json::to_vec(&copy).map_err(|e| AppError::Io {
            path: String::new(),
            detail: e.to_string(),
        })?;
        fs_ops::write_atomic(&dir.join(copy_name(&self.session, key)), &bytes)
    }

    /// Efface la copie de l'onglet `key` (sans effet si elle n'existe pas).
    pub fn clear(&self, key: u32) {
        if let Some(dir) = &self.dir {
            let _ = fs::remove_file(dir.join(copy_name(&self.session, key)));
        }
    }

    /// Copies laissées par des instances arrêtées, de la plus ancienne à la plus
    /// récente. Une copie illisible (abîmée) est ignorée et journalisée.
    pub fn pending(&self) -> Vec<RecoveryItem> {
        let orphans: Vec<(u64, PathBuf)> = {
            let inner = self.inner();
            inner
                .orphans
                .iter()
                .map(|(id, p)| (*id, p.clone()))
                .collect()
        };
        let mut items: Vec<RecoveryItem> = orphans
            .into_iter()
            .filter_map(|(id, file)| {
                let copy = read_copy(&file)?;
                let (changed, missing) = disk_versus_copy(&copy);
                Some(RecoveryItem {
                    id,
                    name: copy.name,
                    saved_at: copy.saved_at,
                    has_path: copy.path.is_some(),
                    file_changed: changed,
                    file_missing: missing,
                })
            })
            .collect();
        items.sort_by_key(|item| (item.saved_at, item.id));
        items
    }

    /// Récupère la copie `id` pour l'onglet `key` : le fichier de la copie passe à
    /// cette session (il reste protégé jusqu'à l'enregistrement du document).
    pub fn restore(&self, registry: &DocumentRegistry, id: u64, key: u32) -> AppResult<Recovered> {
        let file = self
            .inner()
            .orphans
            .remove(&id)
            .ok_or(AppError::UnknownPendingOpen {
                path: String::new(),
            })?;
        let copy = read_copy(&file).ok_or_else(|| AppError::Io {
            path: String::new(),
            detail: "copie de récupération illisible".into(),
        })?;
        let (file_changed, missing) = disk_versus_copy(&copy);
        let mut doc_id = None;
        let mut shown = None;
        let mut pmd = None;
        let is_pmd = copy
            .path
            .as_deref()
            .is_some_and(crate::commands::is_pmd_path);
        if is_pmd {
            // E3 (0.4.0) : la copie ne contient que le corps ; la tête et la queue sont
            // celles du fichier. On ne les associe que si le fichier est exactement celui
            // sur lequel la copie repose (même empreinte) et qu'il se rouvre en PMD
            // modifiable ; sinon, le corps est proposé comme document Markdown sans titre
            // (rien n'est perdu, rien n'est mélangé à une autre version du fichier).
            if let (Some(path), false, false) = (&copy.path, missing, file_changed) {
                if registry.find_same_file(path, None).is_none() {
                    if let Some((opened, known)) = fs_ops::read_bytes_known(path)
                        .ok()
                        .and_then(|(bytes, known)| {
                            crate::pmd_file::open(&bytes).ok().map(|o| (o, known))
                        })
                        .filter(|(opened, _)| opened.is_editable())
                    {
                        pmd = Some(crate::commands::pmd_info(&opened));
                        doc_id = Some(registry.register_pmd(
                            path.clone(),
                            known,
                            crate::registry::PmdDoc::new(opened),
                        ));
                        shown = Some(path.display().to_string());
                    }
                }
            }
        } else if let (Some(path), false) = (&copy.path, missing) {
            if registry.find_same_file(path, None).is_none() {
                // Référence : le fichier tel qu'il est maintenant (une modification
                // extérieure ultérieure sera détectée ; « Enregistrer » écrit la copie).
                let known = fs_ops::fingerprint_file(path).ok().flatten();
                doc_id = Some(registry.register_known(path.clone(), known));
                shown = Some(path.display().to_string());
            }
        }
        if let Some(dir) = &self.dir {
            let _ = fs::rename(&file, dir.join(copy_name(&self.session, key)));
        }
        Ok(Recovered {
            content: copy.content,
            line_ending: copy.line_ending,
            has_bom: copy.has_bom,
            mode: copy.mode,
            doc_id,
            path: shown,
            file_changed,
            pmd,
        })
    }

    /// « Ignorer » : la copie `id` est effacée.
    pub fn discard(&self, id: u64) {
        if let Some(file) = self.inner().orphans.remove(&id) {
            let _ = fs::remove_file(file);
        }
    }

    /// Fermeture normale : copies de cette session et verrou effacés.
    pub fn end_session(&self) {
        let Some(dir) = &self.dir else { return };
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if session_of_copy(&name) == Some(self.session.as_str()) {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
        drop(self.lock.lock().unwrap_or_else(|e| e.into_inner()).take());
        let _ = fs::remove_file(dir.join(format!("session-{}.lock", self.session)));
    }
}

fn read_copy(file: &Path) -> Option<StoredCopy> {
    let bytes = fs::read(file).ok()?;
    match serde_json::from_slice::<StoredCopy>(&bytes) {
        Ok(copy) if copy.version == FORMAT_VERSION => Some(copy),
        _ => {
            log::warn!("récupération : copie illisible ignorée");
            None
        }
    }
}

/// (le fichier a changé depuis la copie, le fichier n'existe plus)
fn disk_versus_copy(copy: &StoredCopy) -> (bool, bool) {
    let Some(path) = &copy.path else {
        return (false, false);
    };
    match fs_ops::fingerprint_file(path) {
        Ok(None) => (false, true),
        Ok(Some(disk)) => {
            let base = copy.disk_stamp.as_deref().and_then(Fingerprint::from_hex);
            (base != Some(disk), false)
        }
        Err(_) => (false, false),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(name: &str, doc_id: Option<DocId>, content: &str) -> CopyRequest {
        CopyRequest {
            name: name.into(),
            doc_id,
            content: content.into(),
            line_ending: LineEnding::Crlf,
            has_bom: true,
            mode: "rich".into(),
        }
    }

    #[test]
    fn copy_names_are_parsed() {
        assert_eq!(session_of_copy("copy-17-42-0-3.json"), Some("17-42-0"));
        assert_eq!(session_of_copy("copy-17-42-x.json"), None);
        assert_eq!(session_of_copy("notes.json"), None);
        assert_eq!(session_of_lock("session-17-42.lock"), Some("17-42"));
    }

    #[test]
    fn copies_of_a_running_instance_are_not_offered_and_normal_exit_leaves_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let registry = DocumentRegistry::new();
        let first = RecoveryStore::open(Some(dir.path().to_path_buf()));
        first
            .save(&registry, 1, request("Sans titre", None, "brouillon"))
            .unwrap();
        // Une seconde instance pendant que la première tourne : rien à proposer.
        let second = RecoveryStore::open(Some(dir.path().to_path_buf()));
        assert!(second.pending().is_empty());
        second.end_session();
        // Fermeture normale : plus rien dans le dossier.
        first.clear(1);
        first
            .save(&registry, 2, request("a.md", None, "x"))
            .unwrap();
        first.end_session();
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
        let third = RecoveryStore::open(Some(dir.path().to_path_buf()));
        assert!(third.pending().is_empty());
        third.end_session();
    }

    #[test]
    fn orphan_copy_is_offered_restored_with_its_path_and_moved_to_the_new_session() {
        let dir = tempfile::tempdir().unwrap();
        let docs = tempfile::tempdir().unwrap();
        let path = docs.path().join("notes.md");
        fs::write(&path, "v1\n").unwrap();
        let registry = DocumentRegistry::new();
        let (_, known) = fs_ops::read_document_known(&path).unwrap();
        let id = registry.register_known(path.clone(), Some(known));

        // Instance « plantée » : son verrou est libéré sans fermeture normale.
        let crashed = RecoveryStore::open(Some(dir.path().to_path_buf()));
        crashed
            .save(&registry, 7, request("notes.md", Some(id), "v1 modifié"))
            .unwrap();
        crashed
            .save(&registry, 8, request("Sans titre", None, "brouillon"))
            .unwrap();
        drop(crashed.lock.lock().unwrap().take());

        let next = RecoveryStore::open(Some(dir.path().to_path_buf()));
        let items = next.pending();
        assert_eq!(items.len(), 2);
        let notes = items.iter().find(|i| i.name == "notes.md").unwrap();
        assert!(notes.has_path);
        assert!(!notes.file_changed);
        assert!(!notes.file_missing);

        // Le fichier a changé depuis : signalé.
        fs::write(&path, "v2 externe\n").unwrap();
        let notes = next
            .pending()
            .into_iter()
            .find(|i| i.name == "notes.md")
            .unwrap();
        assert!(notes.file_changed);

        // Récupérer : contenu exact, chemin d'origine inscrit (nouveau registre).
        let fresh = DocumentRegistry::new();
        let restored = next.restore(&fresh, notes.id, 3).unwrap();
        assert_eq!(restored.content, "v1 modifié");
        assert_eq!(restored.line_ending, LineEnding::Crlf);
        assert!(restored.has_bom);
        assert_eq!(restored.mode, "rich");
        assert!(restored.file_changed);
        let doc = restored.doc_id.unwrap();
        assert_eq!(fresh.path_of(doc), Some(path.clone()));
        // Référence : le fichier tel qu'il est maintenant.
        assert_eq!(
            crate::watch::disk_status(&fresh, doc).unwrap().state,
            crate::registry::DiskState::Same
        );
        assert!(dir.path().join(copy_name(&next.session, 3)).exists());
        assert!(matches!(
            next.restore(&fresh, notes.id, 3),
            Err(AppError::UnknownPendingOpen { .. })
        ));

        // Ignorer : effacée.
        let other = next.pending();
        assert_eq!(other.len(), 1);
        next.discard(other[0].id);
        assert!(next.pending().is_empty());
        next.end_session();
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    /// E3 (0.4.0) : copie d'un document PMD (le corps seul). Fichier inchangé : rouvert
    /// en PMD avec le corps récupéré ; fichier changé (ou disparu) : le corps devient un
    /// document Markdown sans titre, sans rien associer.
    #[test]
    fn copie_d_un_pmd_rouverte_en_pmd_si_le_fichier_n_a_pas_change() {
        let fixture =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/pmd/demo.pmd");
        for changed in [false, true] {
            let dir = tempfile::tempdir().unwrap();
            let docs = tempfile::tempdir().unwrap();
            let path = docs.path().join("rapport.pmd");
            fs::copy(&fixture, &path).unwrap();
            let registry = DocumentRegistry::new();
            let (bytes, known) = fs_ops::read_bytes_known(&path).unwrap();
            let opened = crate::pmd_file::open(&bytes).unwrap();
            let body = format!("{}\nAjout récupéré.\n", opened.parts.body);
            let id =
                registry.register_pmd(path.clone(), known, crate::registry::PmdDoc::new(opened));
            let crashed = RecoveryStore::open(Some(dir.path().to_path_buf()));
            let mut copy = request("rapport.pmd", Some(id), &body);
            copy.line_ending = LineEnding::Lf;
            copy.has_bom = false;
            copy.mode = "raw".into();
            crashed.save(&registry, 4, copy).unwrap();
            drop(crashed.lock.lock().unwrap().take());
            if changed {
                let text = fs::read_to_string(&path).unwrap().replacen(
                    "%PMD:meta\n",
                    "%PMD:meta\nsubject: ailleurs\n",
                    1,
                );
                fs::write(&path, text).unwrap();
            }
            let disk_before = fs::read(&path).unwrap();

            let next = RecoveryStore::open(Some(dir.path().to_path_buf()));
            let item = next.pending().pop().unwrap();
            assert_eq!(item.file_changed, changed);
            let fresh = DocumentRegistry::new();
            let restored = next.restore(&fresh, item.id, 1).unwrap();
            assert_eq!(restored.content, body, "le corps récupéré, intact");
            if changed {
                assert!(restored.doc_id.is_none(), "document sans titre");
                assert!(restored.path.is_none());
                assert!(restored.pmd.is_none());
            } else {
                let doc = restored.doc_id.unwrap();
                assert_eq!(fresh.path_of(doc), Some(path.clone()));
                assert!(fresh.pmd(doc).is_some());
                assert_eq!(
                    restored.pmd.unwrap().state,
                    crate::commands::PmdState::Valid
                );
            }
            // La récupération n'écrit jamais dans le fichier du document.
            assert_eq!(fs::read(&path).unwrap(), disk_before);
            next.end_session();
        }
    }

    #[test]
    fn missing_file_or_already_open_file_restores_without_path() {
        let dir = tempfile::tempdir().unwrap();
        let docs = tempfile::tempdir().unwrap();
        let path = docs.path().join("parti.md");
        fs::write(&path, "v1\n").unwrap();
        let registry = DocumentRegistry::new();
        let id = registry.register_known(path.clone(), None);
        let crashed = RecoveryStore::open(Some(dir.path().to_path_buf()));
        crashed
            .save(&registry, 1, request("parti.md", Some(id), "texte"))
            .unwrap();
        drop(crashed.lock.lock().unwrap().take());

        // Déjà ouvert (fichier reçu en argument au démarrage) : pas de second onglet
        // sur le même fichier.
        let next = RecoveryStore::open(Some(dir.path().to_path_buf()));
        let item = next.pending().remove(0);
        let restored = next.restore(&registry, item.id, 1).unwrap();
        assert_eq!(restored.doc_id, None);
        assert_eq!(restored.content, "texte");
        next.end_session();

        let crashed = RecoveryStore::open(Some(dir.path().to_path_buf()));
        crashed
            .save(&registry, 1, request("parti.md", Some(id), "texte"))
            .unwrap();
        drop(crashed.lock.lock().unwrap().take());
        fs::remove_file(&path).unwrap();
        let next = RecoveryStore::open(Some(dir.path().to_path_buf()));
        let item = next.pending().remove(0);
        assert!(item.file_missing);
        let fresh = DocumentRegistry::new();
        let restored = next.restore(&fresh, item.id, 1).unwrap();
        assert_eq!(restored.doc_id, None);
        next.end_session();

        // K3 : remplacé par un dossier du même nom : « n'existe plus », récupéré sans
        // chemin (sous Windows, avant K3, l'onglet était associé au dossier).
        let crashed = RecoveryStore::open(Some(dir.path().to_path_buf()));
        crashed
            .save(&registry, 1, request("parti.md", Some(id), "texte"))
            .unwrap();
        drop(crashed.lock.lock().unwrap().take());
        fs::create_dir(&path).unwrap();
        let next = RecoveryStore::open(Some(dir.path().to_path_buf()));
        let item = next.pending().remove(0);
        assert!(item.file_missing);
        assert!(!item.file_changed);
        let fresh = DocumentRegistry::new();
        let restored = next.restore(&fresh, item.id, 1).unwrap();
        assert_eq!(restored.doc_id, None);
        assert!(fresh.all_paths().is_empty());
        next.end_session();
    }

    #[test]
    fn damaged_copy_is_ignored_and_no_dir_means_nothing() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("copy-1-2-3.json"), b"{pas du json").unwrap();
        let store = RecoveryStore::open(Some(dir.path().to_path_buf()));
        assert!(store.pending().is_empty());
        store.end_session();
        let none = RecoveryStore::open(None);
        let registry = DocumentRegistry::new();
        none.save(&registry, 1, request("a", None, "x")).unwrap();
        assert!(none.pending().is_empty());
    }

    /// 6.8 : VRAI plantage. Le test relance son propre exécutable dans un processus
    /// enfant qui écrit une copie puis s'arrête brutalement (`abort`, comme un
    /// plantage : aucun destructeur, aucune fermeture normale). Le parent vérifie
    /// ensuite que la copie est proposée, avec son texte.
    #[test]
    fn a_killed_process_leaves_a_copy_that_is_offered_at_the_next_start() {
        let dir = tempfile::tempdir().unwrap();
        let exe = std::env::current_exe().unwrap();
        let status = std::process::Command::new(exe)
            .args([
                "--exact",
                "recovery::tests::crash_child",
                "--nocapture",
                "--test-threads=1",
            ])
            .env("MARKLITE_CRASH_DIR", dir.path())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .unwrap();
        assert!(!status.success(), "l'enfant doit s'arrêter brutalement");
        let store = RecoveryStore::open(Some(dir.path().to_path_buf()));
        let items = store.pending();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].name, "Sans titre");
        let restored = store
            .restore(&DocumentRegistry::new(), items[0].id, 1)
            .unwrap();
        assert_eq!(restored.content, "tapé avant le plantage");
        store.end_session();
    }

    /// Processus enfant du test précédent (sans effet hors de ce test).
    #[test]
    fn crash_child() {
        let Some(dir) = std::env::var_os("MARKLITE_CRASH_DIR") else {
            return;
        };
        let store = RecoveryStore::open(Some(PathBuf::from(dir)));
        store
            .save(
                &DocumentRegistry::new(),
                1,
                request("Sans titre", None, "tapé avant le plantage"),
            )
            .unwrap();
        std::process::abort();
    }
}
