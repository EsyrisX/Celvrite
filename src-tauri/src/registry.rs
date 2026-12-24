//! Registre des documents ouverts : identifiant -> chemin sur disque.
//!
//! Pourquoi (correction P1) : le front ne doit pas pouvoir demander l'écriture
//! d'un chemin de son choix. Il ne manipule donc que des identifiants opaques.
//! Un chemin n'entre dans ce registre que s'il a été obtenu par Rust lui-même :
//! dialogue « Ouvrir », dialogue « Enregistrer sous », et plus tard (phase 6)
//! fichier passé en argument au lancement ou transmis par l'instance unique.
//!
//! Le registre gère plusieurs documents dès maintenant, pour les onglets (phase 4).
//! Il ne dépend pas de Tauri : il est enregistré comme état géré dans `lib.rs`.

use crate::document::Fingerprint;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};

/// 0.4.0 (V1) : un document PMD ouvert. La tête et la queue du fichier restent ici,
/// côté Rust : le front ne reçoit que le corps (`pmd_file.rs`, décision 2).
#[derive(Debug)]
pub struct PmdDoc {
    pub opened: crate::pmd_file::Opened,
    /// Pages de l'aperçu, calculées une fois pour cette version du fichier (un
    /// rechargement ou un enregistrement remplace le document entier, donc l'aperçu).
    preview: OnceLock<Result<Arc<PmdPages>, crate::pmd_file::PreviewError>>,
    /// E1 (0.4.0) : aperçu du corps modifié, pas encore enregistré (le dernier
    /// demandé seulement), avec sa clé.
    draft: Mutex<Option<Draft>>,
}

/// E1 (0.4.0) : aperçu d'un corps modifié. Clé unique (jamais 0, réservé à l'aperçu
/// du fichier enregistré) : une page demandée avec une autre clé est refusée.
#[derive(Debug, Clone)]
pub struct Draft {
    pub key: u32,
    body: String,
    pub result: Result<Arc<PmdPages>, DraftError>,
}

/// Pourquoi un corps modifié n'a pas d'aperçu : il ne pourrait pas être enregistré
/// (même vérification que l'enregistrement), ou sa mise en page a échoué.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DraftError {
    Refused(crate::pmd_file::SaveRefusal),
    Preview(crate::pmd_file::PreviewError),
}

/// Source des clés de brouillon (1, 2, 3...), communes à tous les documents.
static DRAFT_KEYS: AtomicU32 = AtomicU32::new(1);

/// Pages de l'aperçu : SVG nettoyés (`pmd_svg.rs`), et taille d'une page en points
/// telle que `pmd-layout` l'écrit (`595.276` pour un A4).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PmdPages {
    pub pages: Vec<String>,
    pub width_pt: String,
    pub height_pt: String,
}

impl PmdDoc {
    pub fn new(opened: crate::pmd_file::Opened) -> Self {
        Self {
            opened,
            preview: OnceLock::new(),
            draft: Mutex::new(None),
        }
    }

    /// Aperçu du fichier enregistré (calculé au premier appel, puis gardé).
    pub fn pages(&self) -> Result<Arc<PmdPages>, crate::pmd_file::PreviewError> {
        self.preview
            .get_or_init(|| {
                let parts = &self.opened.parts;
                let src = crate::pmd_file::assemble(&parts.head, &parts.body, &parts.tail);
                pages_of(&src)
            })
            .clone()
    }

    /// E1 (0.4.0) : aperçu du corps `body`, modifié dans l'éditeur. Même vérification
    /// que l'enregistrement (`prepare_save`, `layout` réenregistrée comprise) : les
    /// pages sont celles du fichier qui serait écrit. Le même corps redemandé réutilise
    /// le dernier calcul.
    pub fn draft(&self, body: &str) -> Draft {
        let mut slot = self.draft.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(draft) = slot.as_ref().filter(|d| d.body == body) {
            return draft.clone();
        }
        let result = match crate::pmd_file::prepare_save(&self.opened, body) {
            Ok(prepared) => pages_of(&prepared.content).map_err(DraftError::Preview),
            Err(refusal) => Err(DraftError::Refused(refusal)),
        };
        let draft = Draft {
            key: DRAFT_KEYS.fetch_add(1, Ordering::Relaxed),
            body: body.to_string(),
            result,
        };
        *slot = Some(draft.clone());
        draft
    }

    /// Pages de la clé `key` : 0 = fichier enregistré, sinon le dernier brouillon
    /// (une clé périmée ne donne rien).
    pub fn pages_for(&self, key: u32) -> Option<Arc<PmdPages>> {
        if key == 0 {
            return self.pages().ok();
        }
        let slot = self.draft.lock().unwrap_or_else(|e| e.into_inner());
        slot.as_ref()
            .filter(|d| d.key == key)
            .and_then(|d| d.result.as_ref().ok().cloned())
    }
}

/// Pages d'un fichier PMD complet : mise en page (`pmd svg`), puis SVG imbriqués
/// nettoyés (`pmd_svg.rs`).
fn pages_of(src: &str) -> Result<Arc<PmdPages>, crate::pmd_file::PreviewError> {
    let pages = crate::pmd_file::preview(src.as_bytes())?;
    let (width_pt, height_pt) = pages
        .first()
        .map(|page| page_size(page))
        .unwrap_or_default();
    Ok(Arc::new(PmdPages {
        pages: pages
            .iter()
            .map(|page| crate::pmd_svg::sanitize_page(page))
            .collect(),
        width_pt,
        height_pt,
    }))
}

/// Largeur et hauteur en points d'une page de `pmd-layout` (`width="595.276pt"`).
fn page_size(page: &str) -> (String, String) {
    let attr = |name: &str| {
        let key = format!(" {name}=\"");
        page.split('\n')
            .next()
            .and_then(|head| head.split_once(&key))
            .and_then(|(_, rest)| rest.split_once("pt\""))
            .map(|(value, _)| value.to_string())
            .unwrap_or_default()
    };
    (attr("width"), attr("height"))
}

/// Identifiant opaque d'un document. Sérialisé comme un simple nombre JSON
/// (`transparent`) ; les valeurs restent bien en dessous de 2^53, limite des
/// entiers exacts en JavaScript.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct DocId(u64);

/// État du fichier sur le disque, par rapport à ce que MarkLite y a lu ou écrit (6.7).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum DiskState {
    /// Contenu identique à la dernière lecture ou écriture de MarkLite.
    Same,
    /// Contenu différent : modifié par un autre programme.
    Changed,
    /// Fichier absent (supprimé, renommé, dossier déplacé).
    Missing,
}

/// Ce que MarkLite sait d'un document ouvert.
#[derive(Debug, Clone)]
struct Entry {
    path: PathBuf,
    /// Empreinte du contenu que MarkLite a lu ou écrit en dernier (6.7). `None` :
    /// inconnue (document créé avant cette information, tests).
    known: Option<Fingerprint>,
    /// Nombre d'écritures de MarkLite en cours sur ce fichier (6.7) : pendant ce
    /// temps, le disque peut montrer l'ancienne OU la nouvelle version ; on ne
    /// signale donc rien.
    writing: u32,
    /// Dernier état signalé au front (6.7) : un même état n'est signalé qu'une fois.
    reported: Option<(DiskState, Option<Fingerprint>)>,
    /// 6.15 : version de ce que MarkLite sait du fichier, changée (valeur unique dans
    /// tout le registre) à chaque lecture ou écriture de MarkLite. La surveillance la
    /// relève AVANT de lire le disque et ne compare que si elle n'a pas changé : un
    /// enregistrement terminé entre la lecture et la comparaison ne peut pas passer
    /// pour une modification extérieure.
    version: u64,
    /// 0.4.0 : document PMD (`None` : Markdown).
    pmd: Option<Arc<PmdDoc>>,
}

#[derive(Default)]
pub struct DocumentRegistry {
    next_id: AtomicU64,
    /// 6.15 : source des versions (`Entry::version`), jamais réutilisées.
    next_version: AtomicU64,
    paths: Mutex<HashMap<DocId, Entry>>,
    /// 6.7 : prévenu quand l'ensemble des documents change (dossiers à surveiller).
    changed_hook: OnceLock<Box<dyn Fn() + Send + Sync>>,
}

impl std::fmt::Debug for DocumentRegistry {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("DocumentRegistry")
            .field("paths", &self.lock())
            .finish_non_exhaustive()
    }
}

impl DocumentRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    /// Un `Mutex` est « empoisonné » si un thread a paniqué en le tenant. La table
    /// reste cohérente (chaque opération est une seule insertion ou suppression),
    /// on récupère donc simplement son contenu.
    fn lock(&self) -> MutexGuard<'_, HashMap<DocId, Entry>> {
        self.paths.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// 6.7 : fonction appelée après chaque ouverture, « Enregistrer sous » ou
    /// libération (la surveillance recalcule ses dossiers). Une seule fois.
    pub fn set_changed_hook(&self, hook: Box<dyn Fn() + Send + Sync>) {
        let _ = self.changed_hook.set(hook);
    }

    fn changed(&self) {
        if let Some(hook) = self.changed_hook.get() {
            hook();
        }
    }

    /// Enregistre un chemin obtenu par Rust et renvoie un nouvel identifiant (tests ;
    /// l'application passe l'empreinte du contenu lu, [`register_known`](Self::register_known)).
    #[cfg(test)]
    pub fn register(&self, path: PathBuf) -> DocId {
        self.register_known(path, None)
    }

    /// Comme [`register`](Self::register), avec l'empreinte du contenu lu (6.7).
    pub fn register_known(&self, path: PathBuf, known: Option<Fingerprint>) -> DocId {
        // Commence à 1 : un 0 côté JS pourrait être confondu avec « faux ».
        let id = DocId(self.next_id.fetch_add(1, Ordering::Relaxed) + 1);
        let entry = Entry::new(path, known, self.bump());
        self.lock().insert(id, entry);
        self.changed();
        id
    }

    /// 0.4.0 : enregistre un fichier PMD ouvert (`pmd_file::open`).
    pub fn register_pmd(&self, path: PathBuf, known: Fingerprint, doc: PmdDoc) -> DocId {
        let id = DocId(self.next_id.fetch_add(1, Ordering::Relaxed) + 1);
        let mut entry = Entry::new(path, Some(known), self.bump());
        entry.pmd = Some(Arc::new(doc));
        self.lock().insert(id, entry);
        self.changed();
        id
    }

    /// 0.4.0 : le document PMD de `id`, ou `None` (Markdown, inconnu ou libéré).
    pub fn pmd(&self, id: DocId) -> Option<Arc<PmdDoc>> {
        self.lock().get(&id).and_then(|e| e.pmd.clone())
    }

    /// 0.4.0 : fichier PMD relu (rechargement) : nouvelles parties, nouvel aperçu.
    /// Sans effet si `id` est inconnu ou n'est pas un document PMD.
    pub fn set_pmd(&self, id: DocId, doc: PmdDoc) {
        if let Some(entry) = self.lock().get_mut(&id).filter(|e| e.pmd.is_some()) {
            entry.pmd = Some(Arc::new(doc));
        }
    }

    /// E2 (0.4.0) : « Enregistrer sous » en `.pmd` : même identifiant, nouveau chemin,
    /// nouvelles parties, empreinte de ce qui a été écrit. Sans effet (faux) si `id`
    /// est inconnu.
    pub fn rebind_pmd(&self, id: DocId, path: PathBuf, known: Fingerprint, doc: PmdDoc) -> bool {
        let version = self.bump();
        let mut paths = self.lock();
        let Some(slot) = paths.get_mut(&id) else {
            return false;
        };
        let mut entry = Entry::new(path, Some(known), version);
        entry.pmd = Some(Arc::new(doc));
        *slot = entry;
        drop(paths);
        self.changed();
        true
    }

    /// Chemin associé, ou `None` si l'identifiant est inconnu ou libéré.
    pub fn path_of(&self, id: DocId) -> Option<PathBuf> {
        self.lock().get(&id).map(|e| e.path.clone())
    }

    /// Après « Enregistrer sous » : garde l'identifiant (l'onglet reste le même)
    /// et change le chemin. Si l'identifiant est inconnu, en crée un nouveau (tests ;
    /// l'application utilise [`rebind_known`](Self::rebind_known)).
    #[cfg(test)]
    pub fn rebind_or_register(&self, id: Option<DocId>, path: PathBuf) -> DocId {
        self.rebind_known(id, path, None)
    }

    /// Comme [`rebind_or_register`](Self::rebind_or_register), avec l'empreinte du
    /// contenu écrit (6.7).
    pub fn rebind_known(
        &self,
        id: Option<DocId>,
        path: PathBuf,
        known: Option<Fingerprint>,
    ) -> DocId {
        if let Some(id) = id {
            let version = self.bump();
            let mut paths = self.lock();
            if let Some(slot) = paths.get_mut(&id) {
                *slot = Entry::new(path, known, version);
                drop(paths);
                self.changed();
                return id;
            }
        }
        self.register_known(path, known)
    }

    /// Oublie un document (fermeture d'onglet, nouveau document à la place).
    pub fn release(&self, id: DocId) {
        let removed = self.lock().remove(&id).is_some();
        if removed {
            self.changed();
        }
    }

    /// Document déjà ouvert sur le même fichier que `path`, sauf `except` (4.4).
    ///
    /// Comparaison par **identité de fichier** (volume + numéro de fichier sous
    /// Windows, périphérique + inode ailleurs, crate `same-file`), et non par
    /// texte : casse, liens symboliques et préfixes `\\?\` sont couverts.
    ///
    /// L'identité est recalculée ici, à chaque comparaison, à partir du chemin de
    /// chaque document : l'écriture atomique de MarkLite REMPLACE le fichier, son
    /// identité change donc à chaque enregistrement ; une identité mémorisée à
    /// l'ouverture ne correspondrait plus. Un document dont le fichier a disparu
    /// (ou illisible) ne correspond à rien.
    pub fn find_same_file(&self, path: &Path, except: Option<DocId>) -> Option<DocId> {
        self.lock()
            .iter()
            .filter(|(id, _)| Some(**id) != except)
            .find(|(_, known)| same_file::is_same_file(&known.path, path).unwrap_or(false))
            .map(|(id, _)| *id)
    }

    // --- 6.7 : suivi du contenu sur le disque ---------------------------------

    /// Tous les documents et leur chemin (surveillance des dossiers).
    pub fn all_paths(&self) -> Vec<(DocId, PathBuf)> {
        self.lock()
            .iter()
            .map(|(id, e)| (*id, e.path.clone()))
            .collect()
    }

    /// Empreinte du contenu que MarkLite a lu ou écrit en dernier (6.8 : base d'une
    /// copie de récupération).
    pub fn known(&self, id: DocId) -> Option<Fingerprint> {
        self.lock().get(&id).and_then(|e| e.known)
    }

    /// MarkLite vient de relire le fichier (rechargement, 6.7).
    pub fn set_known(&self, id: DocId, known: Fingerprint) {
        let version = self.bump();
        if let Some(e) = self.lock().get_mut(&id) {
            e.version = version;
            e.known = Some(known);
            e.reported = Some((DiskState::Same, Some(known)));
        }
    }

    /// Écriture de MarkLite sur le fichier de `id` (`write` fait l'écriture).
    ///
    /// L'empreinte de ce qui va être écrit est connue AVANT l'écriture ; pendant
    /// l'écriture, aucun état n'est signalé (le disque peut montrer l'une ou
    /// l'autre version) ; après une écriture réussie, c'est la nouvelle référence.
    /// Un événement du système qui arrive ensuite (notre propre renommage) trouve
    /// donc un contenu identique : rien n'est signalé.
    pub fn write_known<T, E>(
        &self,
        id: DocId,
        new: Fingerprint,
        write: impl FnOnce() -> Result<T, E>,
    ) -> Result<T, E> {
        let version = self.bump();
        if let Some(e) = self.lock().get_mut(&id) {
            e.version = version;
            e.writing += 1;
        }
        let result = write();
        let version = self.bump();
        if let Some(e) = self.lock().get_mut(&id) {
            e.version = version;
            e.writing = e.writing.saturating_sub(1);
            if result.is_ok() {
                e.known = Some(new);
                e.reported = Some((DiskState::Same, Some(new)));
            }
        }
        result
    }

    /// 6.15 : version actuelle de ce que MarkLite sait de `id`, à relever AVANT de
    /// lire le disque puis à passer à [`compare_at`](Self::compare_at).
    pub fn version(&self, id: DocId) -> Option<u64> {
        self.lock().get(&id).map(|e| e.version)
    }

    /// Compare le disque à la référence, sans contrôle de version (tests).
    #[cfg(test)]
    pub fn compare(&self, id: DocId, disk: Option<Fingerprint>) -> Option<DiskState> {
        let seen = self.version(id)?;
        self.compare_at(id, disk, seen)
    }

    /// Compare le disque (`disk` : empreinte lue, `None` si le fichier est absent) à
    /// la référence de `id`. `None` (rien à signaler) si `id` est inconnu, si une
    /// écriture de MarkLite est en cours, ou si MarkLite a lu ou écrit le fichier
    /// depuis `seen` (version relevée avant la lecture du disque, 6.15) : la lecture
    /// ne correspond peut-être plus à la référence ; une vérification suivante
    /// tranchera.
    pub fn compare_at(&self, id: DocId, disk: Option<Fingerprint>, seen: u64) -> Option<DiskState> {
        let paths = self.lock();
        let entry = paths.get(&id)?;
        if entry.writing > 0 || entry.version != seen {
            return None;
        }
        Some(match (disk, entry.known) {
            (None, _) => DiskState::Missing,
            (Some(d), Some(k)) if d == k => DiskState::Same,
            // Référence inconnue : on ne peut rien affirmer, rien n'est signalé.
            (Some(_), None) => DiskState::Same,
            (Some(_), Some(_)) => DiskState::Changed,
        })
    }

    /// Retient l'état signalé au front ; `true` s'il est nouveau (à signaler).
    pub fn report(&self, id: DocId, state: DiskState, disk: Option<Fingerprint>) -> bool {
        let mut paths = self.lock();
        let Some(entry) = paths.get_mut(&id) else {
            return false;
        };
        let next = Some((state, disk));
        if entry.reported == next {
            return false;
        }
        entry.reported = next;
        true
    }
}

impl Entry {
    fn new(path: PathBuf, known: Option<Fingerprint>, version: u64) -> Self {
        Self {
            path,
            known,
            writing: 0,
            reported: known.map(|k| (DiskState::Same, Some(k))),
            version,
            pmd: None,
        }
    }
}

impl DocumentRegistry {
    /// 6.15 : nouvelle version, unique dans tout le registre.
    fn bump(&self) -> u64 {
        self.next_version.fetch_add(1, Ordering::Relaxed) + 1
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_unique_and_start_at_one() {
        let r = DocumentRegistry::new();
        let a = r.register("/a.md".into());
        let b = r.register("/a.md".into());
        assert_eq!(a, DocId(1));
        assert_ne!(a, b);
        assert_eq!(r.path_of(b), Some(PathBuf::from("/a.md")));
    }

    #[test]
    fn unknown_or_released_id_has_no_path() {
        let r = DocumentRegistry::new();
        assert_eq!(r.path_of(DocId(42)), None);
        let id = r.register("/a.md".into());
        r.release(id);
        assert_eq!(r.path_of(id), None);
    }

    #[test]
    fn save_as_keeps_the_id() {
        let r = DocumentRegistry::new();
        let id = r.register("/a.md".into());
        assert_eq!(r.rebind_or_register(Some(id), "/b.md".into()), id);
        assert_eq!(r.path_of(id), Some(PathBuf::from("/b.md")));
        // Identifiant absent ou inconnu : nouvel identifiant.
        let fresh = r.rebind_or_register(None, "/c.md".into());
        assert_ne!(fresh, id);
        let other = r.rebind_or_register(Some(DocId(999)), "/d.md".into());
        assert_ne!(other, DocId(999));
    }

    #[test]
    fn serializes_as_plain_number() {
        assert_eq!(serde_json::to_string(&DocId(7)).unwrap(), "7");
        assert_eq!(serde_json::from_str::<DocId>("7").unwrap(), DocId(7));
    }

    mod same_file_tests {
        use super::*;
        use crate::document::LineEnding;
        use crate::fs_ops;

        fn file(dir: &Path, name: &str) -> PathBuf {
            let path = dir.join(name);
            std::fs::write(&path, "# x\n").unwrap();
            path
        }

        #[test]
        fn same_path_is_found_and_other_files_are_not() {
            let dir = tempfile::tempdir().unwrap();
            let r = DocumentRegistry::new();
            let a = r.register(file(dir.path(), "a.md"));
            let b = file(dir.path(), "b.md");
            assert_eq!(r.find_same_file(&dir.path().join("a.md"), None), Some(a));
            assert_eq!(r.find_same_file(&b, None), None);
            // Le document lui-même est exclu (« Enregistrer sous » au même endroit).
            assert_eq!(r.find_same_file(&dir.path().join("a.md"), Some(a)), None);
        }

        #[test]
        fn identity_is_recomputed_after_an_atomic_save() {
            let dir = tempfile::tempdir().unwrap();
            let r = DocumentRegistry::new();
            let path = file(dir.path(), "a.md");
            let id = r.register(path.clone());
            // L'écriture atomique remplace le fichier : nouvel inode / numéro de fichier.
            fs_ops::write_document(&path, "# y\n", LineEnding::Lf, false).unwrap();
            fs_ops::write_document(&path, "# z\n", LineEnding::Lf, false).unwrap();
            assert_eq!(r.find_same_file(&path, None), Some(id));
        }

        #[test]
        fn after_save_as_the_old_path_no_longer_matches() {
            let dir = tempfile::tempdir().unwrap();
            let r = DocumentRegistry::new();
            let old = file(dir.path(), "a.md");
            let id = r.register(old.clone());
            let new = dir.path().join("b.md");
            fs_ops::write_document(&new, "# a\n", LineEnding::Lf, false).unwrap();
            assert_eq!(r.rebind_or_register(Some(id), new.clone()), id);
            assert_eq!(r.find_same_file(&old, None), None);
            assert_eq!(r.find_same_file(&new, None), Some(id));
        }

        #[test]
        fn a_vanished_file_matches_nothing() {
            let dir = tempfile::tempdir().unwrap();
            let r = DocumentRegistry::new();
            let path = file(dir.path(), "a.md");
            r.register(path.clone());
            std::fs::remove_file(&path).unwrap();
            assert_eq!(r.find_same_file(&path, None), None);
        }

        #[cfg(unix)]
        #[test]
        fn a_symbolic_link_is_the_same_file() {
            let dir = tempfile::tempdir().unwrap();
            let r = DocumentRegistry::new();
            let target = file(dir.path(), "a.md");
            let link = dir.path().join("lien.md");
            std::os::unix::fs::symlink(&target, &link).unwrap();
            let id = r.register(target);
            assert_eq!(r.find_same_file(&link, None), Some(id));
        }

        #[cfg(windows)]
        #[test]
        fn windows_case_and_verbatim_prefix_are_the_same_file() {
            let dir = tempfile::tempdir().unwrap();
            let r = DocumentRegistry::new();
            let path = file(dir.path(), "Notes.md");
            let id = r.register(path.clone());
            assert_eq!(
                r.find_same_file(&dir.path().join("NOTES.MD"), None),
                Some(id)
            );
            // `canonicalize` renvoie la forme `\\?\C:\...`.
            let verbatim = std::fs::canonicalize(&path).unwrap();
            assert!(verbatim.to_string_lossy().starts_with(r"\\?\"));
            assert_eq!(r.find_same_file(&verbatim, None), Some(id));
        }
    }

    mod tracking_tests {
        use super::*;

        fn fp(text: &str) -> Fingerprint {
            Fingerprint::of(text.as_bytes())
        }

        #[test]
        fn disk_is_compared_with_what_marklite_read_or_wrote() {
            let r = DocumentRegistry::new();
            let id = r.register_known("/d/a.md".into(), Some(fp("v1")));
            assert_eq!(r.compare(id, Some(fp("v1"))), Some(DiskState::Same));
            assert_eq!(r.compare(id, Some(fp("v2"))), Some(DiskState::Changed));
            assert_eq!(r.compare(id, None), Some(DiskState::Missing));
            // Notre propre écriture : la nouvelle version devient la référence.
            let ok: Result<(), ()> = r.write_known(id, fp("v3"), || Ok(()));
            assert!(ok.is_ok());
            assert_eq!(r.compare(id, Some(fp("v3"))), Some(DiskState::Same));
            // Écriture échouée : la référence ne change pas.
            let err: Result<(), ()> = r.write_known(id, fp("v4"), || Err(()));
            assert!(err.is_err());
            assert_eq!(r.compare(id, Some(fp("v3"))), Some(DiskState::Same));
            assert_eq!(r.compare(DocId(999), None), None);
            // 6.15 (supervision) : empreinte lue, puis `write_known` terminé, puis
            // comparaison : la lecture date d'avant notre écriture, rien n'est signalé.
            let seen = r.version(id).unwrap();
            let read_before = Some(fp("v3"));
            r.write_known(id, fp("v4"), || Ok::<(), ()>(())).unwrap();
            assert_eq!(r.compare_at(id, read_before, seen), None);
            // Nouvelle vérification (version relevée maintenant) : notre version.
            let seen = r.version(id).unwrap();
            assert_eq!(
                r.compare_at(id, Some(fp("v4")), seen),
                Some(DiskState::Same)
            );
            assert_eq!(
                r.compare_at(id, Some(fp("v9")), seen),
                Some(DiskState::Changed)
            );
            // Rechargement confirmé entre-temps : même règle.
            r.set_known(id, fp("v5"));
            assert_eq!(r.compare_at(id, Some(fp("v4")), seen), None);
        }

        #[test]
        fn nothing_is_reported_while_marklite_writes() {
            let r = DocumentRegistry::new();
            let id = r.register_known("/d/a.md".into(), Some(fp("v1")));
            let during: Result<Option<DiskState>, ()> = r.write_known(id, fp("v2"), || {
                // Pendant l'écriture, le disque montre encore l'ancienne version
                // (ou déjà la nouvelle) : rien n'est signalé.
                Ok(r.compare(id, Some(fp("v1"))))
            });
            assert_eq!(during, Ok(None));
            // Après : l'événement de notre propre renommage ne signale rien.
            assert_eq!(r.compare(id, Some(fp("v2"))), Some(DiskState::Same));
        }

        #[test]
        fn a_state_is_reported_once() {
            let r = DocumentRegistry::new();
            let id = r.register_known("/d/a.md".into(), Some(fp("v1")));
            assert!(!r.report(id, DiskState::Same, Some(fp("v1"))));
            assert!(r.report(id, DiskState::Changed, Some(fp("v2"))));
            assert!(!r.report(id, DiskState::Changed, Some(fp("v2"))));
            assert!(r.report(id, DiskState::Changed, Some(fp("v3"))));
            assert!(r.report(id, DiskState::Missing, None));
            r.set_known(id, fp("v4"));
            assert!(!r.report(id, DiskState::Same, Some(fp("v4"))));
        }

        #[test]
        fn hook_is_called_when_documents_change() {
            use std::sync::atomic::AtomicUsize;
            use std::sync::Arc;
            let r = DocumentRegistry::new();
            let calls = Arc::new(AtomicUsize::new(0));
            let seen = calls.clone();
            r.set_changed_hook(Box::new(move || {
                seen.fetch_add(1, Ordering::SeqCst);
            }));
            let id = r.register("/d/a.md".into());
            r.rebind_or_register(Some(id), "/e/a.md".into());
            r.release(id);
            r.release(id); // déjà libéré : rien
            assert_eq!(calls.load(Ordering::SeqCst), 3);
            assert_eq!(r.all_paths(), vec![]);
        }
    }
}
