//! 6.3 : garde sur la taille des fichiers ouverts (limite de la phase 1).
//!
//! Au-delà de `CONFIRM_ABOVE_BYTES`, `open_path` ne lit PAS le fichier : il garde
//! le chemin sous un jeton à usage unique et renvoie `OpenOutcome::TooLarge` (nom
//! et taille, jamais le chemin). Le front pose la question ; s'il confirme, il
//! demande la lecture par `open_large(jeton)`. Tous les chemins d'ouverture passent
//! par `open_path` : dialogue, récents, dépôt, arguments, instance unique.
//!
//! Seuil mesuré (application compilée, Linux, WebKitGTK, 17/12 et 21/12/2026) :
//! 15,4 Mo s'ouvrent en 2,2 s (+180 Mo de mémoire), 100 Mo en 15 s (+600 Mo, dont
//! le processus de la page de 305 à 900 Mo). 20 Mo : environ 3 s et 250 Mo.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// 20 Mo (20 × 1 024 × 1 024 octets), mesurés sur le disque avant la lecture.
pub const CONFIRM_ABOVE_BYTES: u64 = 20 * 1024 * 1024;

/// Ouvertures en attente de confirmation : quelques-unes au plus (les plus
/// anciennes, sans réponse, sont oubliées).
const MAX_PENDING: usize = 8;

/// Vrai si un fichier de `size` octets demande une confirmation avant la lecture.
pub fn needs_confirmation(size: u64) -> bool {
    size > CONFIRM_ABOVE_BYTES
}

#[derive(Debug, Default)]
struct Inner {
    next: u64,
    items: VecDeque<(u64, PathBuf)>,
}

/// Chemins en attente de confirmation, par jeton à usage unique.
#[derive(Debug, Default)]
pub struct PendingOpens(Mutex<Inner>);

impl PendingOpens {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn add(&self, path: &Path) -> u64 {
        let mut inner = self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        inner.next += 1;
        let token = inner.next;
        inner.items.push_back((token, path.to_path_buf()));
        while inner.items.len() > MAX_PENDING {
            inner.items.pop_front();
        }
        token
    }

    pub fn take(&self, token: u64) -> Option<PathBuf> {
        let mut inner = self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let index = inner.items.iter().position(|(t, _)| *t == token)?;
        inner.items.remove(index).map(|(_, path)| path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn threshold_is_exclusive() {
        assert!(!needs_confirmation(CONFIRM_ABOVE_BYTES));
        assert!(needs_confirmation(CONFIRM_ABOVE_BYTES + 1));
        assert!(!needs_confirmation(16_148_002)); // fichier de la recette 2.14
    }

    #[test]
    fn tokens_are_single_use_and_bounded() {
        let pending = PendingOpens::new();
        let a = pending.add(Path::new("/d/a.md"));
        let b = pending.add(Path::new("/d/b.md"));
        assert_eq!(pending.take(b), Some(PathBuf::from("/d/b.md")));
        assert_eq!(pending.take(b), None);
        assert_eq!(pending.take(999), None);
        for i in 0..MAX_PENDING {
            pending.add(Path::new(&format!("/d/{i}.md")));
        }
        assert_eq!(pending.take(a), None); // oubliée, la plus ancienne
    }
}
