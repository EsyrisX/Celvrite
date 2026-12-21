//! Fichiers reçus du système (6.1, 6.2).
//!
//! Trois sources, un seul traitement :
//! - les arguments de la ligne de commande au démarrage (double-clic sous Windows et
//!   Linux, `marklite notes.md`) ;
//! - les arguments d'un second lancement, transmis par `tauri-plugin-single-instance`
//!   à l'instance déjà ouverte (avec le dossier courant du second processus) ;
//! - l'événement d'ouverture de macOS (`RunEvent::Opened`), qui remplace les
//!   arguments quand on ouvre un fichier depuis le Finder.
//!
//! Les chemins restent côté Rust, comme pour le glisser-déposer (5.6) : la file
//! [`LaunchQueue`] les garde sous des identifiants **à usage unique**, le front ne
//! reçoit que des identifiants et des noms, puis appelle `open_launched(id)`, qui
//! suit exactement le chemin de « Ouvrir » (`open_path` : registre, onglet déjà
//! ouvert, garde de taille 6.3, UTF-8, BOM, fins de ligne).
//!
//! Le front TIRE la file (`pending_launch_files`) : au démarrage, une fois prêt, puis
//! à chaque signal `marklite://launch`. Un signal émis avant que le front écoute
//! n'est donc jamais perdu : les fichiers attendent dans la file.

use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::Url;

/// Événement (sans contenu) : « des fichiers attendent dans la file ».
pub const LAUNCH_EVENT: &str = "marklite://launch";

/// Nombre maximal de fichiers gardés en attente (un lancement avec des milliers
/// d'arguments ne doit pas ouvrir des milliers d'onglets).
pub const MAX_PENDING: usize = 64;

/// Fichier reçu, tel que le front le voit : un identifiant et un nom, jamais le chemin.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchItem {
    pub id: u64,
    pub name: String,
}

/// Chemins de fichiers parmi les arguments d'un lancement (pur, sans E/S).
///
/// - le premier argument (le programme) est ignoré ;
/// - les options (`-x`, `--x`, et `-psn_...` que macOS ajoutait autrefois) sont ignorées ;
/// - une URL `file://` (certains lanceurs Linux) devient un chemin ;
/// - un chemin relatif est résolu par rapport au dossier courant **du lancement**
///   (celui du second processus pour l'instance unique, pas celui de l'instance ouverte).
pub fn file_args<I, S>(args: I, cwd: &Path) -> Vec<PathBuf>
where
    I: IntoIterator<Item = S>,
    S: Into<OsString>,
{
    args.into_iter()
        .skip(1)
        .map(Into::into)
        .filter(|arg| !arg.is_empty() && !arg.to_string_lossy().starts_with('-'))
        .map(|arg| {
            let text = arg.to_string_lossy();
            if text.starts_with("file://") {
                if let Some(path) = Url::parse(&text)
                    .ok()
                    .and_then(|url| url.to_file_path().ok())
                {
                    return path;
                }
            }
            let path = PathBuf::from(arg);
            if path.is_absolute() {
                path
            } else {
                cwd.join(path)
            }
        })
        .collect()
}

/// Chemins reçus par l'événement d'ouverture de macOS : seulement des URL `file:`.
// Utilisée seulement sous macOS (et par les tests).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub fn file_urls(urls: &[Url]) -> Vec<PathBuf> {
    urls.iter()
        .filter(|url| url.scheme() == "file")
        .filter_map(|url| url.to_file_path().ok())
        .collect()
}

#[derive(Debug, Default)]
struct Inner {
    next_id: u64,
    /// Pas encore annoncés au front (dans l'ordre de réception).
    waiting: VecDeque<LaunchItem>,
    /// Annoncés ou non, pas encore ouverts : identifiant -> chemin.
    paths: HashMap<u64, PathBuf>,
}

/// File des fichiers reçus du système, en attente d'ouverture par le front.
#[derive(Debug, Default)]
pub struct LaunchQueue(Mutex<Inner>);

impl LaunchQueue {
    pub fn new() -> Self {
        Self::default()
    }

    /// Ajoute des fichiers ; renvoie le nombre réellement gardé (au plus [`MAX_PENDING`]
    /// en attente en tout, les suivants sont ignorés et journalisés).
    pub fn push(&self, paths: Vec<PathBuf>) -> usize {
        let mut inner = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let mut kept = 0;
        for path in paths {
            if inner.paths.len() >= MAX_PENDING {
                break;
            }
            inner.next_id += 1;
            let id = inner.next_id;
            let name = display_name(&path);
            inner.paths.insert(id, path);
            inner.waiting.push_back(LaunchItem { id, name });
            kept += 1;
        }
        kept
    }

    /// Fichiers pas encore annoncés : chacun n'est renvoyé qu'une fois.
    pub fn take_waiting(&self) -> Vec<LaunchItem> {
        let mut inner = self.0.lock().unwrap_or_else(|e| e.into_inner());
        inner.waiting.drain(..).collect()
    }

    /// Chemin d'un fichier annoncé (usage unique).
    pub fn take(&self, id: u64) -> Option<PathBuf> {
        let mut inner = self.0.lock().unwrap_or_else(|e| e.into_inner());
        inner.paths.remove(&id)
    }
}

/// Nom affiché (messages seulement) : le nom du fichier, ou le chemin entier s'il
/// n'en a pas (racine d'un disque).
fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.display().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cwd() -> PathBuf {
        std::env::temp_dir().join("dossier-courant")
    }

    #[test]
    fn program_and_options_are_ignored() {
        let args = ["marklite", "--verbose", "-psn_0_12345", "", "a.md"];
        assert_eq!(file_args(args, &cwd()), vec![cwd().join("a.md")]);
        assert!(file_args(["marklite"], &cwd()).is_empty());
        assert!(file_args(Vec::<String>::new(), &cwd()).is_empty());
    }

    #[test]
    fn relative_paths_use_the_launch_directory_absolute_paths_are_kept() {
        let absolute = std::env::temp_dir().join("notes.md");
        let args = vec![
            OsString::from("marklite"),
            OsString::from("sous/b.markdown"),
            absolute.clone().into_os_string(),
        ];
        assert_eq!(
            file_args(args, &cwd()),
            vec![cwd().join("sous").join("b.markdown"), absolute]
        );
    }

    #[test]
    fn file_urls_become_paths_other_urls_are_ignored() {
        let path = std::env::temp_dir().join("é t.md");
        let url = Url::from_file_path(&path).expect("chemin absolu");
        assert_eq!(
            file_args(["marklite", url.as_str()], &cwd()),
            vec![path.clone()]
        );
        let urls = [url, Url::parse("https://exemple.org/a.md").expect("URL")];
        assert_eq!(file_urls(&urls), vec![path]);
    }

    #[test]
    fn queue_announces_once_and_paths_are_single_use() {
        let queue = LaunchQueue::new();
        assert_eq!(
            queue.push(vec![PathBuf::from("/x/a.md"), PathBuf::from("/y/b.md")]),
            2
        );
        let items = queue.take_waiting();
        let names: Vec<_> = items.iter().map(|i| i.name.as_str()).collect();
        assert_eq!(names, ["a.md", "b.md"]);
        assert!(queue.take_waiting().is_empty(), "annoncés une seule fois");
        let first = items[0].id;
        assert_eq!(queue.take(first), Some(PathBuf::from("/x/a.md")));
        assert_eq!(queue.take(first), None, "usage unique");
        assert_eq!(queue.take(9999), None);
        // Un nouvel envoi après lecture : nouveaux identifiants.
        queue.push(vec![PathBuf::from("/z/c.md")]);
        let again = queue.take_waiting();
        assert_eq!(again.len(), 1);
        assert!(again[0].id > items[1].id);
    }

    #[test]
    fn queue_is_bounded() {
        let queue = LaunchQueue::new();
        let many: Vec<_> = (0..MAX_PENDING + 10)
            .map(|i| PathBuf::from(format!("/d/{i}.md")))
            .collect();
        assert_eq!(queue.push(many), MAX_PENDING);
        assert_eq!(queue.push(vec![PathBuf::from("/d/x.md")]), 0);
        assert_eq!(queue.take_waiting().len(), MAX_PENDING);
    }

    #[test]
    fn serialized_item_has_no_path() {
        let json = serde_json::to_value(LaunchItem {
            id: 3,
            name: "a.md".into(),
        })
        .expect("sérialisation");
        assert_eq!(json, serde_json::json!({ "id": 3, "name": "a.md" }));
    }
}
