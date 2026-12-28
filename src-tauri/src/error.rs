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

    /// X5 (0.4.0) : l'extension ajoutée après le dialogue d'enregistrement donne le
    /// nom d'un fichier qui existe déjà. Le dialogue n'a demandé confirmation que
    /// pour le nom tapé : refusé, rien n'est écrit (`path` : le nom complété).
    #[error("file with the completed name already exists: {path}")]
    AppendedNameExists { path: String },

    /// 5.5 : image de plus de 20 Mo ; `detail` porte la taille en octets.
    #[error("image too large: {path} ({detail} bytes)")]
    ImageTooLarge { path: String, detail: String },

    /// 5.5 : extension d'image inconnue, contenu qui n'est pas une image acceptée
    /// (signature), ou dossier.
    #[error("not an image: {path}")]
    NotAnImage { path: String },

    /// 5.5 : chemin réseau ou de périphérique (UNC, `\\?\UNC\`, `\\.\`,
    /// `file://serveur/`), refusé sans aucun accès (fuite d'identité Windows).
    #[error("network path refused: {path}")]
    NetworkPathRefused { path: String },

    /// 5.5 : cible qui n'est pas un fichier local (`http:`, `data:`, autre schéma).
    #[error("not a local image: {path}")]
    ImageNotLocal { path: String },

    /// 5.6 : élément déposé inconnu, déjà utilisé ou d'un autre type (identifiant
    /// à usage unique, seul le dernier dépôt compte). `path` est vide.
    #[error("unknown dropped item")]
    UnknownDrop { path: String },

    /// 6.3 : jeton d'ouverture d'un gros fichier inconnu, déjà utilisé ou oublié.
    #[error("unknown pending open")]
    UnknownPendingOpen { path: String },

    /// R1 (0.3.0) : contenu d'export qui n'a pas la forme du format (un fichier PMD
    /// doit commencer par `%PMD-0.1\n` et finir par `%PMD:end\n`). Rien n'est écrit.
    /// `path` : fichier visé (vide si le dialogue n'est pas encore ouvert) ; `detail` :
    /// extension du format.
    #[error("invalid export content ({detail}): {path}")]
    InvalidExportContent { path: String, detail: String },

    /// V1 (0.4.0) : fichier `.pmd` qui n'est pas du Portable Markdown (pas d'en-tête
    /// `%PMD-` : un document PageMaker, par exemple). Refusé à l'ouverture.
    #[error("not a Portable Markdown file: {path}")]
    PmdNotPmd { path: String },

    /// V1 (0.4.0) : version de PMD autre que 0.1 ; `detail` : la version lue (`1.0`).
    #[error("unsupported PMD version {detail}: {path}")]
    PmdUnsupportedVersion { path: String, detail: String },

    /// V1 (0.4.0) : enveloppe illisible (BOM, retour chariot, section absente,
    /// désordonnée ou inconnue, `%PMD:end` manquant ou suivi de données). `detail` :
    /// `bom`, ou `<code>:<ligne du fichier>` (`carriage-return:3`, `missing-end:12`).
    #[error("unreadable PMD file ({detail}): {path}")]
    PmdUnreadable { path: String, detail: String },

    /// V1 (0.4.0) : enregistrement d'un document PMD demandé : pas encore possible
    /// (étape 4), et jamais par `save_file` (qui écrirait le corps seul à la place du
    /// fichier). Rien n'est écrit.
    #[error("PMD document cannot be saved here: {path}")]
    PmdNotSavable { path: String },

    /// V1 (0.4.0) : page d'aperçu inexistante, ou aperçu demandé pour un document qui
    /// n'est pas un PMD. `path` vide ; `detail` : le numéro de page demandé.
    #[error("no such PMD page {detail}")]
    PmdPageMissing { path: String, detail: String },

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

    #[test]
    fn pmd_errors_keep_common_shape() {
        let cases = [
            (
                AppError::PmdNotPmd {
                    path: "/a.pmd".into(),
                },
                "pmdNotPmd",
                None,
            ),
            (
                AppError::PmdUnsupportedVersion {
                    path: "/a.pmd".into(),
                    detail: "1.0".into(),
                },
                "pmdUnsupportedVersion",
                Some("1.0"),
            ),
            (
                AppError::PmdUnreadable {
                    path: "/a.pmd".into(),
                    detail: "missing-end:12".into(),
                },
                "pmdUnreadable",
                Some("missing-end:12"),
            ),
            (
                AppError::PmdNotSavable {
                    path: "/a.pmd".into(),
                },
                "pmdNotSavable",
                None,
            ),
            (
                AppError::PmdPageMissing {
                    path: String::new(),
                    detail: "7".into(),
                },
                "pmdPageMissing",
                Some("7"),
            ),
            // X5 (0.4.0) : aussi dans src/ipc/index.ts (test tests/errors.test.ts).
            (
                AppError::AppendedNameExists {
                    path: "/d/a.md".into(),
                },
                "appendedNameExists",
                None,
            ),
        ];
        for (err, kind, detail) in cases {
            let json = serde_json::to_value(&err).unwrap();
            assert_eq!(json["kind"], kind);
            assert!(json["path"].is_string());
            match detail {
                Some(d) => assert_eq!(json["detail"], d),
                None => assert!(json.get("detail").is_none()),
            }
        }
    }

    #[test]
    fn image_errors_keep_common_shape() {
        let cases = [
            (
                AppError::ImageTooLarge {
                    path: "/a.png".into(),
                    detail: "30000000".into(),
                },
                "imageTooLarge",
            ),
            (
                AppError::NotAnImage {
                    path: "/a.png".into(),
                },
                "notAnImage",
            ),
            (
                AppError::NetworkPathRefused {
                    path: r"\\srv\a.png".into(),
                },
                "networkPathRefused",
            ),
            (
                AppError::UnknownPendingOpen {
                    path: String::new(),
                },
                "unknownPendingOpen",
            ),
            (
                AppError::UnknownDrop {
                    path: String::new(),
                },
                "unknownDrop",
            ),
            (
                AppError::ImageNotLocal {
                    path: "https://x/a.png".into(),
                },
                "imageNotLocal",
            ),
            (
                AppError::InvalidExportContent {
                    path: "/a.pmd".into(),
                    detail: "pmd".into(),
                },
                "invalidExportContent",
            ),
        ];
        for (err, kind) in cases {
            let json = serde_json::to_value(&err).unwrap();
            assert_eq!(json["kind"], kind);
            assert!(json["path"].is_string());
        }
    }
}
