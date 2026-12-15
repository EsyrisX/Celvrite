//! Erreurs de l'application.
//!
//! Le front reçoit un objet JSON `{ kind, path, detail }`. Le message affiché à
//! l'utilisateur est construit côté TypeScript à partir de `kind` : les textes
//! restent ainsi centralisés dans le fichier de traduction du front.

use serde::Serialize;
use std::io;
use std::path::Path;

#[derive(Debug, thiserror::Error, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum AppError {
    #[error("file not found: {path}")]
    NotFound { path: String },

    #[error("permission denied: {path}")]
    PermissionDenied { path: String },

    #[error("file is not valid UTF-8: {path}")]
    InvalidEncoding { path: String },

    #[error("invalid path: {path}")]
    InvalidPath { path: String },

    /// Identifiant de document absent du registre (jamais ouvert par Rust, ou libéré).
    /// Il n'y a pas de chemin connu : `path` est vide et `detail` porte l'identifiant,
    /// pour garder la forme commune `{ kind, path, detail? }`.
    #[error("unknown document id {detail}")]
    UnknownDocument { path: String, detail: String },

    /// Action qui exige un document déjà enregistré (ex. insérer une image locale,
    /// dont le chemin est relatif au dossier du document). `path` est vide.
    #[error("document not saved yet")]
    DocumentNotSaved { path: String },

    /// « Enregistrer sous » vers un fichier déjà ouvert dans un autre onglet :
    /// refusé, deux onglets écriraient le même fichier (4.4).
    #[error("file already open in another tab: {path}")]
    OpenInAnotherTab { path: String },

    /// Fichier récent disparu (ou entrée inconnue : `path` vide) ; l'entrée a
    /// été retirée de la liste (4.7).
    #[error("recent file missing: {path}")]
    RecentMissing { path: String },

    #[error("I/O error on {path}: {detail}")]
    Io { path: String, detail: String },
}

impl AppError {
    /// Convertit une erreur d'E/S standard en ajoutant le chemin concerné,
    /// information que `std::io::Error` ne contient pas.
    pub fn from_io(path: &Path, err: &io::Error) -> Self {
        let path = path.display().to_string();
        match err.kind() {
            io::ErrorKind::NotFound => Self::NotFound { path },
            io::ErrorKind::PermissionDenied => Self::PermissionDenied { path },
            _ => Self::Io {
                path,
                detail: err.to_string(),
            },
        }
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_with_kind_tag() {
        let err = AppError::NotFound {
            path: "/tmp/a.md".into(),
        };
        let json = serde_json::to_value(&err).unwrap();
        assert_eq!(json["kind"], "notFound");
        assert_eq!(json["path"], "/tmp/a.md");
    }

    #[test]
    fn unknown_document_keeps_common_shape() {
        let err = AppError::UnknownDocument {
            path: String::new(),
            detail: "7".into(),
        };
        let json = serde_json::to_value(&err).unwrap();
        assert_eq!(json["kind"], "unknownDocument");
        assert_eq!(json["path"], "");
        assert_eq!(json["detail"], "7");
    }

    #[test]
    fn recent_missing_keeps_common_shape() {
        let json = serde_json::to_value(AppError::RecentMissing {
            path: "/a.md".into(),
        })
        .unwrap();
        assert_eq!(json["kind"], "recentMissing");
        assert_eq!(json["path"], "/a.md");
    }

    #[test]
    fn open_in_another_tab_keeps_common_shape() {
        let json = serde_json::to_value(AppError::OpenInAnotherTab {
            path: "/a.md".into(),
        })
        .unwrap();
        assert_eq!(json["kind"], "openInAnotherTab");
        assert_eq!(json["path"], "/a.md");
    }

    #[test]
    fn document_not_saved_keeps_common_shape() {
        let json = serde_json::to_value(AppError::DocumentNotSaved {
            path: String::new(),
        })
        .unwrap();
        assert_eq!(json["kind"], "documentNotSaved");
        assert_eq!(json["path"], "");
    }

    #[test]
    fn maps_io_error_kinds() {
        let p = Path::new("x.md");
        let denied = io::Error::from(io::ErrorKind::PermissionDenied);
        assert!(matches!(
            AppError::from_io(p, &denied),
            AppError::PermissionDenied { .. }
        ));
        let other = io::Error::other("disque plein");
        assert!(matches!(AppError::from_io(p, &other), AppError::Io { .. }));
    }
}
