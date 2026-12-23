//! Surveillance des fichiers ouverts (6.7).
//!
//! Principe :
//! - on surveille le **dossier** de chaque document ouvert (sans sous-dossiers), pas
//!   le fichier : beaucoup d'éditeurs (et MarkLite lui-même) remplacent un fichier par
//!   renommage ; une surveillance du seul fichier perdrait sa cible au premier
//!   remplacement ;
//! - les événements rapprochés sont regroupés (300 ms sans nouvel événement, au plus
//!   1 s d'attente) ; puis, pour chaque document concerné, on compare l'empreinte du
//!   contenu sur le disque à celle que MarkLite a lue ou écrite en dernier
//!   (`DocumentRegistry::compare`). La date de modification n'est jamais utilisée ;
//! - un état n'est signalé qu'une fois (`DocumentRegistry::report`) : le front reçoit
//!   `marklite://file-changed` avec des identifiants de documents seulement, puis
//!   demande l'état (`file_status`) ; il ne reçoit jamais de chemin ;
//! - pendant une écriture de MarkLite, rien n'est signalé, et après, notre version
//!   est la référence : nos propres enregistrements ne déclenchent rien.
//!
//! Les notifications du système ne sont pas fiables partout (lecteurs réseau,
//! certains systèmes de fichiers) : le front vérifie aussi à l'activation d'un
//! onglet et quand la fenêtre reprend le focus (même commande `file_status`).
//! Un dossier qu'on ne peut pas surveiller est journalisé, sans plus.

use crate::document::Fingerprint;
use crate::fs_ops;
use crate::registry::{DiskState, DocId, DocumentRegistry};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender};
use std::time::{Duration, Instant};

/// Événement envoyé au front : identifiants des documents dont l'état a changé.
pub const FILE_EVENT: &str = "marklite://file-changed";

/// Silence attendu avant de traiter des événements regroupés.
pub const QUIET: Duration = Duration::from_millis(300);
/// Attente maximale (un fichier voisin écrit sans arrêt ne bloque pas la détection).
pub const MAX_WAIT: Duration = Duration::from_secs(1);

/// État du fichier d'un document, tel que le front le reçoit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStatus {
    pub state: DiskState,
    /// Empreinte du contenu actuel du disque (hexadécimal), `None` s'il est absent.
    /// Permet au front de reconnaître une modification déjà traitée (« Garder ma
    /// version ») sans recevoir le contenu.
    pub stamp: Option<String>,
}

/// État du fichier de `id`. `None` : document inconnu, écriture de MarkLite en
/// cours, ou fichier illisible pour le moment (droits, lecteur réseau absent) :
/// rien d'utile à dire, le front ne fait rien.
pub fn disk_status(registry: &DocumentRegistry, id: DocId) -> Option<FileStatus> {
    let (state, disk) = disk_state(registry, id)?;
    Some(FileStatus {
        state,
        stamp: disk.map(Fingerprint::to_hex),
    })
}

fn disk_state(registry: &DocumentRegistry, id: DocId) -> Option<(DiskState, Option<Fingerprint>)> {
    disk_state_with(registry, id, fs_ops::fingerprint_file)
}

/// `disk_state`, avec la lecture de l'empreinte injectée (tests de course).
fn disk_state_with(
    registry: &DocumentRegistry,
    id: DocId,
    fingerprint: impl FnOnce(&Path) -> std::io::Result<Option<Fingerprint>>,
) -> Option<(DiskState, Option<Fingerprint>)> {
    let path = registry.path_of(id)?;
    // 6.15 : version relevée AVANT la lecture ; la comparaison (sous verrou) n'a lieu
    // que si MarkLite n'a ni lu ni écrit le fichier entre-temps.
    let seen = registry.version(id)?;
    let disk = match fingerprint(&path) {
        Ok(disk) => disk,
        Err(err) => {
            log::warn!("surveillance : fichier illisible pour le moment ({err})");
            return None;
        }
    };
    let Some(state) = registry.compare_at(id, disk, seen) else {
        log::info!("surveillance : lu ou écrit par Celvrite pendant la vérification, ignoré");
        return None;
    };
    Some((state, disk))
}

/// Message reçu par le fil de surveillance.
#[derive(Debug)]
pub enum Msg {
    /// L'ensemble des documents a changé : recalculer les dossiers surveillés.
    Sync,
    /// Événement du système de fichiers.
    Fs(notify::Result<notify::Event>),
}

/// Événements regroupés, prêts à être traités.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Batch {
    /// Noms de fichiers touchés (dernier élément des chemins).
    pub names: HashSet<OsString>,
    /// Chemins complets touchés (pour reconnaître un dossier déplacé ou supprimé).
    pub paths: Vec<PathBuf>,
    /// Le système a perdu des événements : tout revérifier.
    pub rescan: bool,
}

impl Batch {
    fn add(&mut self, event: notify::Result<notify::Event>) {
        match event {
            Ok(event) => {
                if event.need_rescan() {
                    self.rescan = true;
                }
                for path in event.paths {
                    if let Some(name) = path.file_name() {
                        self.names.insert(fold(name));
                    }
                    self.paths.push(path);
                }
            }
            Err(err) => {
                log::warn!("surveillance : erreur du système ({err})");
                self.rescan = true;
            }
        }
    }

    /// Le document `path` est-il peut-être concerné ? Nom identique (casse ignorée :
    /// Windows et macOS), ou l'un de ses dossiers parents touché (déplacé, supprimé).
    pub fn concerns(&self, path: &Path) -> bool {
        self.rescan
            || path
                .file_name()
                .is_some_and(|name| self.names.contains(&fold(name)))
            || self.paths.iter().any(|p| path.starts_with(p) && p != path)
    }
}

/// Nom comparé sans la casse.
fn fold(name: &std::ffi::OsStr) -> OsString {
    OsString::from(name.to_string_lossy().to_lowercase())
}

/// Boucle du fil de surveillance : regroupe les événements (`quiet` sans nouvel
/// événement, `max_wait` au plus), traite les demandes de resynchronisation
/// aussitôt. Se termine quand plus personne ne peut envoyer de message.
pub fn debounce_loop(
    rx: &Receiver<Msg>,
    quiet: Duration,
    max_wait: Duration,
    mut on_sync: impl FnMut(),
    mut on_batch: impl FnMut(Batch),
) {
    let mut pending: Option<(Batch, Instant)> = None;
    loop {
        let msg = match &pending {
            None => match rx.recv() {
                Ok(msg) => msg,
                Err(_) => return,
            },
            Some((_, first)) => {
                let left = max_wait.saturating_sub(first.elapsed()).min(quiet);
                match rx.recv_timeout(left) {
                    Ok(msg) => msg,
                    Err(RecvTimeoutError::Timeout) => {
                        if let Some((batch, _)) = pending.take() {
                            on_batch(batch);
                        }
                        continue;
                    }
                    Err(RecvTimeoutError::Disconnected) => {
                        if let Some((batch, _)) = pending.take() {
                            on_batch(batch);
                        }
                        return;
                    }
                }
            }
        };
        match msg {
            Msg::Sync => on_sync(),
            Msg::Fs(event) => {
                let (batch, _) = pending.get_or_insert_with(|| (Batch::default(), Instant::now()));
                batch.add(event);
            }
        }
    }
}

/// Traite un lot : documents concernés dont l'état a changé depuis le dernier
/// signalement (à envoyer au front).
pub fn changed_documents(registry: &DocumentRegistry, batch: &Batch) -> Vec<DocId> {
    let mut changed = Vec::new();
    for (id, path) in registry.all_paths() {
        if !batch.concerns(&path) {
            continue;
        }
        if let Some((state, disk)) = disk_state(registry, id) {
            if registry.report(id, state, disk) {
                changed.push(id);
            }
        }
    }
    changed.sort_by_key(|id| serde_json::to_string(id).unwrap_or_default());
    changed
}

/// Dossiers à surveiller : le dossier de chaque document.
pub fn wanted_dirs(registry: &DocumentRegistry) -> HashSet<PathBuf> {
    registry
        .all_paths()
        .into_iter()
        .filter_map(|(_, path)| path.parent().map(Path::to_path_buf))
        .filter(|dir| !dir.as_os_str().is_empty())
        .collect()
}

/// Met les dossiers surveillés à jour (`watched` : ceux qui le sont déjà).
pub fn sync_dirs(
    watcher: &mut impl notify::Watcher,
    watched: &mut HashMap<PathBuf, bool>,
    wanted: &HashSet<PathBuf>,
) {
    let stale: Vec<PathBuf> = watched
        .keys()
        .filter(|dir| !wanted.contains(*dir))
        .cloned()
        .collect();
    for dir in stale {
        if watched.remove(&dir) == Some(true) {
            let _ = watcher.unwatch(&dir);
        }
    }
    for dir in wanted {
        if watched.contains_key(dir) {
            continue;
        }
        let ok = match watcher.watch(dir, notify::RecursiveMode::NonRecursive) {
            Ok(()) => true,
            Err(err) => {
                // Lecteur réseau, dossier disparu... : vérification à l'activation de
                // l'onglet et au retour du focus seulement (côté front).
                log::warn!("surveillance : dossier non surveillé ({err})");
                false
            }
        };
        // Retenu même en cas d'échec : on ne réessaie pas à chaque événement.
        watched.insert(dir.clone(), ok);
    }
}

/// Démarre la surveillance : un fil dédié, prévenu par le registre quand les
/// documents changent. `emit` reçoit les documents à signaler au front.
pub fn start<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    emit: impl Fn(&tauri::AppHandle<R>, Vec<DocId>) + Send + 'static,
) {
    use tauri::Manager;
    let (tx, rx) = std::sync::mpsc::channel::<Msg>();
    let events: Sender<Msg> = tx.clone();
    let watcher = notify::recommended_watcher(move |event| {
        let _ = events.send(Msg::Fs(event));
    });
    let mut watcher = match watcher {
        Ok(watcher) => watcher,
        Err(err) => {
            log::warn!("surveillance indisponible ({err}) : vérification au focus seulement");
            return;
        }
    };
    let hook = std::sync::Mutex::new(tx);
    app.state::<DocumentRegistry>()
        .set_changed_hook(Box::new(move || {
            if let Ok(tx) = hook.lock() {
                let _ = tx.send(Msg::Sync);
            }
        }));
    let spawned = std::thread::Builder::new()
        .name("marklite-watch".into())
        .spawn(move || {
            let mut watched = HashMap::new();
            let sync_app = app.clone();
            debounce_loop(
                &rx,
                QUIET,
                MAX_WAIT,
                || {
                    let wanted = wanted_dirs(&sync_app.state::<DocumentRegistry>());
                    sync_dirs(&mut watcher, &mut watched, &wanted);
                },
                |batch| {
                    let changed = changed_documents(&app.state::<DocumentRegistry>(), &batch);
                    if !changed.is_empty() {
                        log::info!("surveillance : {} document(s) à vérifier", changed.len());
                        emit(&app, changed);
                    }
                },
            );
        });
    if let Err(err) = spawned {
        log::warn!("surveillance indisponible ({err})");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::document::LineEnding;
    use std::sync::Arc;

    fn event(paths: &[&Path]) -> Msg {
        let mut ev = notify::Event::new(notify::EventKind::Any);
        for p in paths {
            ev = ev.add_path(p.to_path_buf());
        }
        Msg::Fs(Ok(ev))
    }

    #[test]
    fn close_events_are_grouped_and_sync_is_immediate() {
        let (tx, rx) = std::sync::mpsc::channel();
        let dir = std::env::temp_dir();
        tx.send(event(&[&dir.join("a.md")])).unwrap();
        tx.send(Msg::Sync).unwrap();
        tx.send(event(&[&dir.join(".x.celvrite-tmp"), &dir.join("B.md")]))
            .unwrap();
        drop(tx);
        let mut syncs = 0;
        let mut batches = Vec::new();
        debounce_loop(
            &rx,
            Duration::from_millis(50),
            Duration::from_secs(1),
            || syncs += 1,
            |b| batches.push(b),
        );
        assert_eq!(syncs, 1);
        assert_eq!(
            batches.len(),
            1,
            "un seul lot pour des événements rapprochés"
        );
        let batch = &batches[0];
        assert!(batch.concerns(&dir.join("a.md")));
        assert!(batch.concerns(&dir.join("b.md")), "casse ignorée");
        assert!(!batch.concerns(&dir.join("c.md")));
    }

    #[test]
    fn a_moved_folder_concerns_its_documents_and_errors_force_a_rescan() {
        let mut batch = Batch::default();
        let dir = std::env::temp_dir().join("projet");
        batch.add(Ok(
            notify::Event::new(notify::EventKind::Any).add_path(dir.clone())
        ));
        assert!(batch.concerns(&dir.join("notes.md")));
        assert!(!batch.concerns(&std::env::temp_dir().join("autre.md")));
        batch.add(Err(notify::Error::generic("perdu")));
        assert!(batch.concerns(&std::env::temp_dir().join("autre.md")));
    }

    #[test]
    fn grouping_does_not_wait_forever_when_events_never_stop() {
        let (tx, rx) = std::sync::mpsc::channel();
        let dir = std::env::temp_dir();
        let sender = std::thread::spawn(move || {
            for _ in 0..40 {
                if tx.send(event(&[&dir.join("journal.log")])).is_err() {
                    return;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
        });
        let mut batches = 0;
        debounce_loop(
            &rx,
            Duration::from_millis(50),
            Duration::from_millis(150),
            || {},
            |_| batches += 1,
        );
        sender.join().unwrap();
        assert!(batches >= 2, "au moins un lot pendant le flot ({batches})");
    }

    /// 6.15 : un enregistrement de MarkLite terminé entre la lecture de l'empreinte et
    /// la comparaison ne doit pas passer pour une modification extérieure.
    #[test]
    fn our_save_finished_between_reading_and_comparing_is_not_an_external_change() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        std::fs::write(&path, "v1\n").unwrap();
        let registry = DocumentRegistry::new();
        let (_, known) = fs_ops::read_document_known(&path).unwrap();
        let id = registry.register_known(path.clone(), Some(known));
        let state = disk_state_with(&registry, id, |p| {
            // Empreinte lue (ancienne version), puis notre enregistrement se termine.
            let old = fs_ops::fingerprint_file(p);
            crate::commands::save_entry(&registry, id, "v2\n", LineEnding::Lf, false).unwrap();
            old
        });
        assert_ne!(
            state.map(|(s, _)| s),
            Some(DiskState::Changed),
            "notre propre écriture signalée comme une modification extérieure"
        );
        // Ensuite, l'état est bien « identique » (notre version).
        assert_eq!(disk_status(&registry, id).unwrap().state, DiskState::Same);
    }

    #[test]
    fn changed_documents_reports_external_changes_once_and_never_our_own_writes() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        std::fs::write(&path, "v1\n").unwrap();
        let registry = DocumentRegistry::new();
        let (_, known) = fs_ops::read_document_known(&path).unwrap();
        let id = registry.register_known(path.clone(), Some(known));
        let all = Batch {
            rescan: true,
            ..Batch::default()
        };
        assert!(changed_documents(&registry, &all).is_empty());

        // Notre propre enregistrement : rien.
        crate::commands::save_entry(&registry, id, "v2\n", LineEnding::Lf, false).unwrap();
        assert!(changed_documents(&registry, &all).is_empty());

        // Un autre programme : signalé une fois.
        std::fs::write(&path, "externe\n").unwrap();
        assert_eq!(changed_documents(&registry, &all), vec![id]);
        assert!(changed_documents(&registry, &all).is_empty());
        let status = disk_status(&registry, id).unwrap();
        assert_eq!(status.state, DiskState::Changed);
        assert_eq!(status.stamp, Some(Fingerprint::of(b"externe\n").to_hex()));

        // Supprimé : signalé ; réapparu avec le contenu de MarkLite : « same ».
        std::fs::remove_file(&path).unwrap();
        assert_eq!(changed_documents(&registry, &all), vec![id]);
        assert_eq!(
            disk_status(&registry, id).unwrap().state,
            DiskState::Missing
        );
        std::fs::write(&path, "v2\n").unwrap();
        assert_eq!(changed_documents(&registry, &all), vec![id]);
        assert_eq!(disk_status(&registry, id).unwrap().state, DiskState::Same);

        // K3 : remplacé par un dossier du même nom : « supprimé » sur tous les
        // systèmes (sous Windows, avant K3 : « illisible pour le moment », rien signalé).
        std::fs::remove_file(&path).unwrap();
        std::fs::create_dir(&path).unwrap();
        assert_eq!(changed_documents(&registry, &all), vec![id]);
        assert_eq!(
            disk_status(&registry, id).unwrap().state,
            DiskState::Missing
        );
    }

    /// K3 : fichier momentanément illisible (verrouillé par un autre programme sous
    /// Windows ; ici, droits retirés) : rien n'est signalé ni retenu, et la
    /// modification est vue à la vérification suivante, une fois le fichier lisible
    /// (événement, activation de l'onglet, retour du focus). Sauté en root.
    #[cfg(unix)]
    #[test]
    fn an_unreadable_file_reports_nothing_and_its_change_is_seen_once_readable() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        std::fs::write(&path, "v1\n").unwrap();
        let registry = DocumentRegistry::new();
        let (_, known) = fs_ops::read_document_known(&path).unwrap();
        let id = registry.register_known(path.clone(), Some(known));
        let all = Batch {
            rescan: true,
            ..Batch::default()
        };
        std::fs::write(&path, "externe\n").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o000)).unwrap();
        if std::fs::File::open(&path).is_ok() {
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o644)).unwrap();
            eprintln!("droits ignorés (root ?) : test du fichier illisible sauté");
            return;
        }
        assert_eq!(disk_status(&registry, id), None, "illisible : rien à dire");
        assert!(changed_documents(&registry, &all).is_empty());

        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o644)).unwrap();
        assert_eq!(changed_documents(&registry, &all), vec![id]);
        assert_eq!(
            disk_status(&registry, id).unwrap().state,
            DiskState::Changed
        );
    }

    #[test]
    fn wanted_dirs_follow_the_registry() {
        let registry = DocumentRegistry::new();
        let a = registry.register("/d/a.md".into());
        registry.register("/d/b.md".into());
        registry.register("/e/c.md".into());
        assert_eq!(wanted_dirs(&registry).len(), 2);
        registry.release(a);
        assert_eq!(wanted_dirs(&registry).len(), 2);
    }

    /// Bout en bout avec le vrai observateur du système (inotify sous Linux) :
    /// modification par un autre programme détectée ; notre enregistrement atomique
    /// ne déclenche rien ; remplacement par renommage (comme d'autres éditeurs)
    /// détecté.
    #[test]
    fn real_watcher_detects_external_changes_but_not_our_saves() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        std::fs::write(&path, "v1\n").unwrap();
        let registry = Arc::new(DocumentRegistry::new());
        let (_, known) = fs_ops::read_document_known(&path).unwrap();
        let id = registry.register_known(path.clone(), Some(known));

        let (tx, rx) = std::sync::mpsc::channel::<Msg>();
        let events = tx.clone();
        let mut watcher = notify::recommended_watcher(move |e| {
            let _ = events.send(Msg::Fs(e));
        })
        .unwrap();
        let mut watched = HashMap::new();
        sync_dirs(&mut watcher, &mut watched, &wanted_dirs(&registry));
        assert_eq!(watched.values().copied().collect::<Vec<_>>(), vec![true]);

        let (out_tx, out_rx) = std::sync::mpsc::channel::<Vec<DocId>>();
        let reg = registry.clone();
        let worker = std::thread::spawn(move || {
            debounce_loop(
                &rx,
                Duration::from_millis(100),
                Duration::from_secs(1),
                || {},
                |batch| {
                    let changed = changed_documents(&reg, &batch);
                    if !changed.is_empty() {
                        let _ = out_tx.send(changed);
                    }
                },
            );
        });
        let wait = Duration::from_secs(5);

        // 1. Notre enregistrement : aucun signalement.
        crate::commands::save_entry(&registry, id, "v2\n", LineEnding::Lf, false).unwrap();
        assert!(out_rx.recv_timeout(Duration::from_millis(800)).is_err());

        // 2. Écriture directe par un autre programme.
        std::fs::write(&path, "externe\n").unwrap();
        assert_eq!(out_rx.recv_timeout(wait).unwrap(), vec![id]);
        assert_eq!(
            disk_status(&registry, id).unwrap().state,
            DiskState::Changed
        );

        // 3. Remplacement par renommage (temporaire puis renommage).
        let tmp = dir.path().join("a.md.tmp~");
        std::fs::write(&tmp, "renommé\n").unwrap();
        std::fs::rename(&tmp, &path).unwrap();
        assert_eq!(out_rx.recv_timeout(wait).unwrap(), vec![id]);
        assert_eq!(
            disk_status(&registry, id).unwrap().stamp,
            Some(Fingerprint::of("renommé\n".as_bytes()).to_hex())
        );

        // 4. Suppression.
        std::fs::remove_file(&path).unwrap();
        assert_eq!(out_rx.recv_timeout(wait).unwrap(), vec![id]);
        assert_eq!(
            disk_status(&registry, id).unwrap().state,
            DiskState::Missing
        );

        drop(watcher);
        drop(tx);
        worker.join().unwrap();
    }
}
