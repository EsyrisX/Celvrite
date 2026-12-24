//! Fichiers récents (4.7), tenus **côté Rust**.
//!
//! - Au plus [`MAX_ENTRIES`] entrées, la plus récente en tête, sans doublon.
//! - Persistées dans `recent.json` du dossier de configuration de l'application,
//!   par l'écriture atomique de `fs_ops` (règle de sécurité n° 2).
//! - Le front reçoit `{ id, name, dir }` pour l'affichage et ne renvoie que `id` :
//!   jamais de chemin venant du front (même modèle que `DocId`). Les `id` sont
//!   attribués à la lecture et ne valent que pendant la vie du processus.
//! - Fichier de configuration absent, illisible ou corrompu : liste vide, jamais
//!   d'erreur bloquante. Échec d'écriture de la liste : ignoré (la liste n'est
//!   qu'une commodité ; le document, lui, a bien été ouvert ou enregistré).

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

use crate::fs_ops;

pub const MAX_ENTRIES: usize = 10;

/// Entrée affichée par le front.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentEntry {
    pub id: u64,
    /// Nom du fichier.
    pub name: String,
    /// Dossier, pour l'infobulle (affichage seulement).
    pub dir: String,
    /// 0.4.0 : sorte du document (`markdown` ou `pmd`), d'après son extension, pour
    /// le badge du menu.
    pub kind: &'static str,
}

#[derive(Debug, Clone)]
struct Entry {
    id: u64,
    path: PathBuf,
}

/// Format du fichier `recent.json` (versionné pour pouvoir évoluer).
#[derive(Debug, Serialize, Deserialize)]
struct Stored {
    version: u32,
    paths: Vec<PathBuf>,
}

#[derive(Debug, Default)]
struct Inner {
    entries: Vec<Entry>,
    next_id: u64,
}

#[derive(Debug)]
pub struct RecentFiles {
    /// `recent.json`, ou `None` si le dossier de configuration est inconnu
    /// (liste tenue en mémoire seulement).
    file: Option<PathBuf>,
    inner: Mutex<Inner>,
}

impl RecentFiles {
    /// Lit la liste ; tout problème donne une liste vide.
    pub fn load(file: Option<PathBuf>) -> Self {
        let paths = file
            .as_deref()
            .and_then(|f| std::fs::read(f).ok())
            .and_then(|bytes| serde_json::from_slice::<Stored>(&bytes).ok())
            .map(|stored| stored.paths)
            .unwrap_or_default();
        let recent = Self {
            file,
            inner: Mutex::new(Inner::default()),
        };
        {
            let mut inner = recent.lock();
            for path in paths {
                if inner.entries.len() >= MAX_ENTRIES {
                    break;
                }
                if path.as_os_str().is_empty() || inner.entries.iter().any(|e| same(&e.path, &path))
                {
                    continue;
                }
                inner.next_id += 1;
                let id = inner.next_id;
                inner.entries.push(Entry { id, path });
            }
        }
        recent
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn list(&self) -> Vec<RecentEntry> {
        self.lock()
            .entries
            .iter()
            .map(|e| RecentEntry {
                id: e.id,
                name: e
                    .path
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_else(|| e.path.display().to_string()),
                dir: e
                    .path
                    .parent()
                    .map(|p| p.display().to_string())
                    .unwrap_or_default(),
                kind: if crate::commands::is_pmd_path(&e.path) {
                    "pmd"
                } else {
                    "markdown"
                },
            })
            .collect()
    }

    pub fn path_of(&self, id: u64) -> Option<PathBuf> {
        self.lock()
            .entries
            .iter()
            .find(|e| e.id == id)
            .map(|e| e.path.clone())
    }

    /// Place `path` en tête (ouvert ou enregistré à l'instant), puis enregistre la liste.
    pub fn touch(&self, path: &Path) {
        {
            let mut inner = self.lock();
            let existing = inner.entries.iter().position(|e| same(&e.path, path));
            let entry = match existing {
                Some(i) => {
                    let mut e = inner.entries.remove(i);
                    e.path = path.to_path_buf();
                    e
                }
                None => {
                    inner.next_id += 1;
                    Entry {
                        id: inner.next_id,
                        path: path.to_path_buf(),
                    }
                }
            };
            inner.entries.insert(0, entry);
            inner.entries.truncate(MAX_ENTRIES);
        }
        self.persist();
    }

    /// Retire une entrée (fichier disparu), puis enregistre la liste.
    pub fn remove(&self, id: u64) {
        self.lock().entries.retain(|e| e.id != id);
        self.persist();
    }

    fn persist(&self) {
        let Some(file) = &self.file else { return };
        let stored = Stored {
            version: 1,
            paths: self.lock().entries.iter().map(|e| e.path.clone()).collect(),
        };
        let Ok(bytes) = serde_json::to_vec_pretty(&stored) else {
            return;
        };
        if let Some(dir) = file.parent() {
            if std::fs::create_dir_all(dir).is_err() {
                return;
            }
        }
        // Best effort : un échec ne doit pas faire échouer l'ouverture ou
        // l'enregistrement du document qui a déclenché la mise à jour.
        let _ = fs_ops::write_atomic(file, &bytes);
    }
}

/// Même fichier : même chemin, ou même identité de fichier s'ils existent
/// (casse sous Windows et macOS, liens symboliques).
fn same(a: &Path, b: &Path) -> bool {
    a == b || same_file::is_same_file(a, b).unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn md(dir: &Path, name: &str) -> PathBuf {
        let p = dir.join(name);
        std::fs::write(&p, "# x\n").unwrap();
        p
    }

    fn names(r: &RecentFiles) -> Vec<String> {
        r.list().into_iter().map(|e| e.name).collect()
    }

    #[test]
    fn missing_config_file_gives_an_empty_list() {
        let dir = tempfile::tempdir().unwrap();
        assert!(
            RecentFiles::load(Some(dir.path().join("absent/recent.json")))
                .list()
                .is_empty()
        );
        assert!(RecentFiles::load(None).list().is_empty());
    }

    #[test]
    fn corrupt_config_file_gives_an_empty_list() {
        let dir = tempfile::tempdir().unwrap();
        for content in ["{pas du json", "[]", r#"{"version":1,"paths":42}"#, ""] {
            let file = dir.path().join("recent.json");
            std::fs::write(&file, content).unwrap();
            assert!(RecentFiles::load(Some(file)).list().is_empty(), "{content}");
        }
    }

    #[test]
    fn touch_puts_in_front_merges_duplicates_and_keeps_ten() {
        let dir = tempfile::tempdir().unwrap();
        let r = RecentFiles::load(None);
        for i in 0..12 {
            r.touch(&md(dir.path(), &format!("f{i}.md")));
        }
        let list = names(&r);
        assert_eq!(list.len(), MAX_ENTRIES);
        assert_eq!(list[0], "f11.md");
        assert_eq!(list[9], "f2.md");
        // Doublon : remonté en tête, pas ajouté une deuxième fois ; même id.
        let id = r.list()[5].id;
        r.touch(&dir.path().join("f6.md"));
        assert_eq!(names(&r)[0], "f6.md");
        assert_eq!(r.list()[0].id, id);
        assert_eq!(r.list().len(), MAX_ENTRIES);
    }

    #[test]
    fn list_is_persisted_and_reloaded() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("config").join("recent.json");
        let r = RecentFiles::load(Some(file.clone()));
        let a = md(dir.path(), "a.md");
        let b = md(dir.path(), "b.md");
        r.touch(&a);
        r.touch(&b);
        let again = RecentFiles::load(Some(file));
        assert_eq!(names(&again), ["b.md", "a.md"]);
        assert_eq!(again.list()[1].dir, dir.path().display().to_string());
    }

    #[test]
    fn remove_drops_the_entry_and_persists() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("recent.json");
        let r = RecentFiles::load(Some(file.clone()));
        r.touch(&md(dir.path(), "a.md"));
        r.touch(&md(dir.path(), "b.md"));
        let id = r.list()[1].id;
        r.remove(id);
        assert_eq!(names(&r), ["b.md"]);
        assert_eq!(r.path_of(id), None);
        assert_eq!(names(&RecentFiles::load(Some(file))), ["b.md"]);
    }

    #[test]
    fn duplicates_in_the_stored_file_are_merged() {
        let dir = tempfile::tempdir().unwrap();
        let a = md(dir.path(), "a.md");
        let file = dir.path().join("recent.json");
        let stored = Stored {
            version: 1,
            paths: vec![a.clone(), a, PathBuf::new()],
        };
        std::fs::write(&file, serde_json::to_vec(&stored).unwrap()).unwrap();
        assert_eq!(names(&RecentFiles::load(Some(file))), ["a.md"]);
    }
}

/// 0.4.0 (V1) : la sorte du document est donnée avec chaque entrée (badge du menu).
#[cfg(test)]
mod pmd_tests {
    use super::*;

    #[test]
    fn la_sorte_du_document_suit_son_extension() {
        let dir = tempfile::tempdir().unwrap();
        let r = RecentFiles::load(None);
        for name in ["a.md", "b.pmd", "c.PMD"] {
            let path = dir.path().join(name);
            std::fs::write(&path, "x").unwrap();
            r.touch(&path);
        }
        let kinds: Vec<(String, &str)> = r.list().into_iter().map(|e| (e.name, e.kind)).collect();
        assert_eq!(
            kinds,
            [
                ("c.PMD".to_string(), "pmd"),
                ("b.pmd".to_string(), "pmd"),
                ("a.md".to_string(), "markdown")
            ]
        );
    }
}
