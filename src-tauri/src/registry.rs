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

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};

/// Identifiant opaque d'un document. Sérialisé comme un simple nombre JSON
/// (`transparent`) ; les valeurs restent bien en dessous de 2^53, limite des
/// entiers exacts en JavaScript.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct DocId(u64);

#[derive(Debug, Default)]
pub struct DocumentRegistry {
    next_id: AtomicU64,
    paths: Mutex<HashMap<DocId, PathBuf>>,
}

impl DocumentRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    /// Un `Mutex` est « empoisonné » si un thread a paniqué en le tenant. La table
    /// reste cohérente (chaque opération est une seule insertion ou suppression),
    /// on récupère donc simplement son contenu.
    fn lock(&self) -> MutexGuard<'_, HashMap<DocId, PathBuf>> {
        self.paths.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Enregistre un chemin obtenu par Rust et renvoie un nouvel identifiant.
    pub fn register(&self, path: PathBuf) -> DocId {
        // Commence à 1 : un 0 côté JS pourrait être confondu avec « faux ».
        let id = DocId(self.next_id.fetch_add(1, Ordering::Relaxed) + 1);
        self.lock().insert(id, path);
        id
    }

    /// Chemin associé, ou `None` si l'identifiant est inconnu ou libéré.
    pub fn path_of(&self, id: DocId) -> Option<PathBuf> {
        self.lock().get(&id).cloned()
    }

    /// Après « Enregistrer sous » : garde l'identifiant (l'onglet reste le même)
    /// et change le chemin. Si l'identifiant est inconnu, en crée un nouveau.
    pub fn rebind_or_register(&self, id: Option<DocId>, path: PathBuf) -> DocId {
        if let Some(id) = id {
            let mut paths = self.lock();
            if let Some(slot) = paths.get_mut(&id) {
                *slot = path;
                return id;
            }
        }
        self.register(path)
    }

    /// Oublie un document (fermeture d'onglet, nouveau document à la place).
    pub fn release(&self, id: DocId) {
        self.lock().remove(&id);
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
}
