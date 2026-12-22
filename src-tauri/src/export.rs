//! 6.11 : export d'un document vers un autre format (base commune à tous les formats).
//!
//! Le front produit le contenu exporté (il connaît le rendu : formules, diagrammes,
//! coloration) ; Rust choisit le chemin (dialogue « Exporter sous ») et écrit. Le
//! front ne choisit jamais le chemin et n'a toujours aucun accès au disque.
//!
//! Ajouter un format écrit par MarkLite = ajouter une variante à [`ExportFormat`]
//! (extension, extensions acceptées) et son implémentation côté TS
//! (`src/export/`). Le PDF n'en fait pas partie : il est écrit par le dialogue
//! d'impression du système (voir `src/export/pdf.ts`).
//!
//! L'export ne touche jamais au document : ni au registre (le chemin exporté n'est
//! pas associé à l'onglet, l'empreinte connue ne change pas), ni aux fichiers
//! récents.

use crate::error::{AppError, AppResult};
use crate::fs_ops;
use crate::registry::{DocId, DocumentRegistry};
use serde::Deserialize;
use std::path::{Path, PathBuf};

/// Formats écrits par MarkLite.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    /// HTML autonome (6.12).
    Html,
}

impl ExportFormat {
    /// Extension ajoutée au nom choisi si besoin (sans point).
    pub fn extension(self) -> &'static str {
        match self {
            Self::Html => "html",
        }
    }

    /// Extensions acceptées telles quelles (filtre du dialogue).
    pub fn accepted(self) -> &'static [&'static str] {
        match self {
            Self::Html => &["html", "htm"],
        }
    }
}

/// Nom définitif : l'extension du format est ajoutée si le nom n'en a pas une
/// acceptée. `notes.md` devient `notes.md.html` : un export ne remplace jamais un
/// fichier Markdown (ou autre) parce que l'utilisateur a tapé son nom.
pub fn ensure_extension(path: PathBuf, format: ExportFormat) -> PathBuf {
    let accepted = path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| format.accepted().iter().any(|a| a.eq_ignore_ascii_case(e)));
    if accepted {
        return path;
    }
    let mut name = path
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    name.push(".");
    name.push(format.extension());
    path.with_file_name(name)
}

/// Nom proposé dans le dialogue : celui du document, avec l'extension du format.
pub fn suggested_name(document_name: &str, format: ExportFormat) -> String {
    let stem = Path::new(document_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("export");
    format!("{stem}.{}", format.extension())
}

/// Écrit l'export (écriture atomique de `fs_ops`). Refusé si le fichier choisi est
/// ouvert dans un onglet : l'export remplacerait le fichier d'un document ouvert.
pub fn write_export(registry: &DocumentRegistry, path: &Path, content: &str) -> AppResult<()> {
    if registry.find_same_file(path, None).is_some() {
        return Err(AppError::OpenInAnotherTab {
            path: path.display().to_string(),
        });
    }
    fs_ops::write_atomic(path, content.as_bytes())
}

/// Dossier où ouvrir le dialogue : celui du document, s'il en a un.
pub fn start_dir(registry: &DocumentRegistry, doc_id: Option<DocId>) -> Option<PathBuf> {
    let path = registry.path_of(doc_id?)?;
    path.parent().map(Path::to_path_buf)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn the_format_extension_is_added_unless_an_accepted_one_is_there() {
        let f = ExportFormat::Html;
        assert_eq!(
            ensure_extension("a/notes".into(), f),
            PathBuf::from("a/notes.html")
        );
        assert_eq!(
            ensure_extension("a/notes.html".into(), f),
            PathBuf::from("a/notes.html")
        );
        assert_eq!(
            ensure_extension("a/NOTES.HTM".into(), f),
            PathBuf::from("a/NOTES.HTM")
        );
        // Jamais par-dessus un fichier Markdown (ou autre) dont on aurait tapé le nom.
        assert_eq!(
            ensure_extension("a/notes.md".into(), f),
            PathBuf::from("a/notes.md.html")
        );
        assert_eq!(
            ensure_extension("a/v1.2".into(), f),
            PathBuf::from("a/v1.2.html")
        );
    }

    #[test]
    fn the_suggested_name_comes_from_the_document() {
        let f = ExportFormat::Html;
        assert_eq!(suggested_name("notes.md", f), "notes.html");
        assert_eq!(
            suggested_name("Compte rendu.markdown", f),
            "Compte rendu.html"
        );
        assert_eq!(suggested_name("", f), "export.html");
    }

    #[test]
    fn the_format_comes_from_the_front_as_a_known_identifier_only() {
        assert_eq!(
            serde_json::from_str::<ExportFormat>("\"html\"").unwrap(),
            ExportFormat::Html
        );
        assert!(serde_json::from_str::<ExportFormat>("\"exe\"").is_err());
    }

    #[test]
    fn writing_is_atomic_never_touches_the_document_and_refuses_an_open_file() {
        let dir = tempfile::tempdir().unwrap();
        let doc = dir.path().join("notes.md");
        fs::write(&doc, "# Notes\n").unwrap();
        let registry = DocumentRegistry::new();
        let (_, known) = fs_ops::read_document_known(&doc).unwrap();
        let id = registry.register_known(doc.clone(), Some(known));
        let out = dir.path().join("notes.html");
        write_export(&registry, &out, "<!DOCTYPE html>é").unwrap();
        assert_eq!(fs::read_to_string(&out).unwrap(), "<!DOCTYPE html>é");
        // Rien d'autre dans le dossier (pas de temporaire laissé).
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
        // Le document n'a pas changé, ni son chemin ni sa référence.
        assert_eq!(registry.path_of(id), Some(doc.clone()));
        assert_eq!(registry.known(id), Some(known));
        assert_eq!(fs::read_to_string(&doc).unwrap(), "# Notes\n");
        assert_eq!(
            start_dir(&registry, Some(id)),
            Some(dir.path().to_path_buf())
        );
        assert_eq!(start_dir(&registry, None), None);
        // Fichier ouvert dans un onglet : refusé, fichier intact.
        let err = write_export(&registry, &doc, "<html>").unwrap_err();
        assert!(matches!(err, AppError::OpenInAnotherTab { .. }));
        assert_eq!(fs::read_to_string(&doc).unwrap(), "# Notes\n");
    }
}
