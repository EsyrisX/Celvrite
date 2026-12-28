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

/// Formats écrits par Celvrite.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    /// HTML autonome (6.12).
    Html,
    /// R1 (0.3.0) : Portable Markdown, PMD 0.1 (brouillon), produit par
    /// `src/export/pmd-writer.ts`. Écrit tel que reçu (UTF-8, LF : aucune conversion).
    Pmd,
    /// X1 (0.4.0) : PDF fidèle d'un document PMD ouvert, produit par Rust
    /// (`pmd-layout`) ; jamais reçu du front (`export_file` le refuse).
    Pdf,
}

/// Première et dernière lignes d'un fichier PMD 0.1 (`SPEC.md` 2).
const PMD_FIRST_LINE: &str = "%PMD-0.1\n";
const PMD_LAST_LINE: &str = "%PMD:end\n";

impl ExportFormat {
    /// Extension ajoutée au nom choisi si besoin (sans point).
    pub fn extension(self) -> &'static str {
        match self {
            Self::Html => "html",
            Self::Pmd => "pmd",
            Self::Pdf => "pdf",
        }
    }

    /// Extensions acceptées telles quelles (filtre du dialogue).
    pub fn accepted(self) -> &'static [&'static str] {
        match self {
            Self::Html => &["html", "htm"],
            Self::Pmd => &["pmd"],
            Self::Pdf => &["pdf"],
        }
    }

    /// Le contenu a-t-il la forme du format ? Vérification de forme seulement (le
    /// contenu complet est produit et testé côté TS) : un fichier PMD commence par
    /// `%PMD-0.1\n` et finit par `%PMD:end\n`. HTML : pas de contrôle (inchangé).
    pub fn accepts_content(self, content: &str) -> bool {
        match self {
            Self::Html => true,
            Self::Pmd => content.starts_with(PMD_FIRST_LINE) && content.ends_with(PMD_LAST_LINE),
            // Le PDF est produit par Rust (`write_pdf`) : un texte envoyé par le front
            // n'est jamais écrit comme PDF.
            Self::Pdf => false,
        }
    }

    /// Erreur pour un contenu refusé (rien n'est écrit).
    pub fn check_content(self, path: &str, content: &str) -> AppResult<()> {
        if self.accepts_content(content) {
            Ok(())
        } else {
            Err(AppError::InvalidExportContent {
                path: path.to_string(),
                detail: self.extension().to_string(),
            })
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

/// Chemin d'export après le dialogue : extension du format ajoutée si besoin, sans
/// jamais remplacer sans question un fichier qui porte le nom complété (X5).
pub fn export_target(chosen: PathBuf, format: ExportFormat) -> AppResult<PathBuf> {
    let target = ensure_extension(chosen.clone(), format);
    crate::fs_ops::refuse_completed_name_if_taken(&chosen, &target)?;
    Ok(target)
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

/// Écrit l'export (écriture atomique de `fs_ops`), octets tels que reçus. Refusé,
/// sans rien écrire, si le contenu n'a pas la forme du format (R1) ou si le fichier
/// choisi est ouvert dans un onglet (l'export remplacerait un document ouvert).
pub fn write_export(
    registry: &DocumentRegistry,
    path: &Path,
    format: ExportFormat,
    content: &str,
) -> AppResult<()> {
    format.check_content(&path.display().to_string(), content)?;
    if registry.find_same_file(path, None).is_some() {
        return Err(AppError::OpenInAnotherTab {
            path: path.display().to_string(),
        });
    }
    fs_ops::write_atomic(path, content.as_bytes())
}

/// X1 (0.4.0) : écrit un PDF produit par Rust (écriture atomique), mêmes refus que
/// `write_export` : contenu qui n'est pas un PDF, fichier ouvert dans un onglet.
pub fn write_pdf(registry: &DocumentRegistry, path: &Path, pdf: &[u8]) -> AppResult<()> {
    if !pdf.starts_with(b"%PDF-") {
        return Err(AppError::InvalidExportContent {
            path: path.display().to_string(),
            detail: "pdf".into(),
        });
    }
    if registry.find_same_file(path, None).is_some() {
        return Err(AppError::OpenInAnotherTab {
            path: path.display().to_string(),
        });
    }
    fs_ops::write_atomic(path, pdf)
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

    // X5 (0.4.0) : « notes.md » choisi pour un export HTML, « notes.md.html » existe.
    #[test]
    fn export_never_replaces_a_file_named_by_the_added_extension() {
        let dir = tempfile::tempdir().unwrap();
        let taken = dir.path().join("notes.md.html");
        fs::write(&taken, b"ancien").unwrap();
        for format in [ExportFormat::Html, ExportFormat::Pdf] {
            let chosen = dir.path().join("notes.md");
            if format == ExportFormat::Pdf {
                fs::write(dir.path().join("notes.md.pdf"), b"ancien").unwrap();
            }
            let err = export_target(chosen, format).unwrap_err();
            assert!(
                matches!(err, AppError::AppendedNameExists { .. }),
                "{format:?}"
            );
        }
        assert_eq!(fs::read(&taken).unwrap(), b"ancien");
        assert_eq!(
            export_target(taken.clone(), ExportFormat::Html).unwrap(),
            taken
        );
        assert_eq!(
            export_target(dir.path().join("libre"), ExportFormat::Pdf).unwrap(),
            dir.path().join("libre.pdf")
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
    fn pmd_extension_is_added_unless_already_there() {
        let f = ExportFormat::Pmd;
        assert_eq!(
            ensure_extension("a/notes".into(), f),
            PathBuf::from("a/notes.pmd")
        );
        assert_eq!(
            ensure_extension("a/notes.pmd".into(), f),
            PathBuf::from("a/notes.pmd")
        );
        assert_eq!(
            ensure_extension("a/NOTES.PMD".into(), f),
            PathBuf::from("a/NOTES.PMD")
        );
        assert_eq!(
            ensure_extension("a/notes.md".into(), f),
            PathBuf::from("a/notes.md.pmd")
        );
        assert_eq!(
            ensure_extension("a/notes.html".into(), f),
            PathBuf::from("a/notes.html.pmd")
        );
        assert_eq!(suggested_name("notes.md", f), "notes.pmd");
    }

    #[test]
    fn pmd_content_must_start_and_end_like_a_pmd_file() {
        let f = ExportFormat::Pmd;
        assert!(f.accepts_content("%PMD-0.1\n%PMD:meta\n%PMD:body\n%PMD:end\n"));
        for bad in [
            "",
            "%PMD-0.1\n%PMD:end",           // pas de saut de ligne final
            "%PMD-0.2\n%PMD:end\n",         // autre version
            "\u{feff}%PMD-0.1\n%PMD:end\n", // BOM
            "%PMD-0.1\r\n%PMD:end\r\n",     // CRLF
            "<!DOCTYPE html>",
        ] {
            assert!(!f.accepts_content(bad), "{bad:?}");
            assert_eq!(
                f.check_content("/x.pmd", bad),
                Err(AppError::InvalidExportContent {
                    path: "/x.pmd".into(),
                    detail: "pmd".into(),
                })
            );
        }
        // HTML : pas de contrôle de forme (inchangé depuis 6.12).
        assert!(ExportFormat::Html.accepts_content(""));
    }

    #[test]
    fn pmd_is_written_atomically_as_received_and_nothing_on_error() {
        let dir = tempfile::tempdir().unwrap();
        let registry = DocumentRegistry::new();
        let out = dir.path().join("notes.pmd");
        // Octets tels que reçus : UTF-8, LF, aucune conversion.
        let content = "%PMD-0.1\n%PMD:meta\ntitle: Été\n%PMD:body\nœ\n%PMD:end\n";
        write_export(&registry, &out, ExportFormat::Pmd, content).unwrap();
        assert_eq!(fs::read(&out).unwrap(), content.as_bytes());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);

        // Contenu refusé : erreur typée, fichier existant intact, aucun temporaire.
        let err = write_export(&registry, &out, ExportFormat::Pmd, "pas du PMD").unwrap_err();
        assert!(matches!(err, AppError::InvalidExportContent { .. }));
        assert_eq!(fs::read(&out).unwrap(), content.as_bytes());
        let fresh = dir.path().join("neuf.pmd");
        assert!(write_export(&registry, &fresh, ExportFormat::Pmd, "%PMD-0.1\n").is_err());
        assert!(!fresh.exists());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn the_format_comes_from_the_front_as_a_known_identifier_only() {
        assert_eq!(
            serde_json::from_str::<ExportFormat>("\"html\"").unwrap(),
            ExportFormat::Html
        );
        assert_eq!(
            serde_json::from_str::<ExportFormat>("\"pmd\"").unwrap(),
            ExportFormat::Pmd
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
        write_export(&registry, &out, ExportFormat::Html, "<!DOCTYPE html>é").unwrap();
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
        let err = write_export(&registry, &doc, ExportFormat::Html, "<html>").unwrap_err();
        assert!(matches!(err, AppError::OpenInAnotherTab { .. }));
        assert_eq!(fs::read_to_string(&doc).unwrap(), "# Notes\n");
    }
}
