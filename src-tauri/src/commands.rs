//! Commandes Tauri exposées au front.
//!
//! Choix de sécurité : le front n'a pas accès au plugin `fs` ni au plugin `dialog`
//! (voir `capabilities/default.json`). Il ne peut que demander « ouvre un fichier »
//! ou « enregistre ce texte » ; c'est Rust qui affiche le dialogue natif et choisit
//! le chemin. Même si du JavaScript malveillant s'exécutait dans la WebView (ex. via
//! un document piégé), il ne pourrait pas lire ou écrire un fichier arbitraire en silence.
//!
//! Les commandes sont `async` : Tauri les exécute alors hors du thread principal,
//! ce qui permet d'utiliser les variantes `blocking_*` des dialogues sans figer l'interface.

use crate::document::LineEnding;
use crate::error::{AppError, AppResult};
use crate::fs_ops;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::WebviewWindow;
use tauri_plugin_dialog::{
    DialogExt, FilePath, MessageDialogButtons, MessageDialogKind, MessageDialogResult,
};

const MARKDOWN_EXTENSIONS: &[&str] = &["md", "markdown"];

/// Document chargé, renvoyé au front.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    pub path: String,
    pub content: String,
    pub line_ending: LineEnding,
    pub has_bom: bool,
}

/// Textes des dialogues, fournis par le front (traductions centralisées côté TS).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDialogText {
    pub title: String,
    pub filter_name: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UnsavedDialogText {
    pub title: String,
    pub message: String,
    pub save: String,
    pub discard: String,
    pub cancel: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum UnsavedChoice {
    Save,
    Discard,
    Cancel,
}

fn file_path_to_buf(fp: FilePath) -> AppResult<PathBuf> {
    let display = fp.to_string();
    fp.into_path()
        .map_err(|_| AppError::InvalidPath { path: display })
}

/// Affiche le dialogue « Ouvrir » puis lit le fichier choisi.
/// Renvoie `None` si l'utilisateur annule.
#[tauri::command]
pub async fn open_file_dialog(
    window: WebviewWindow,
    text: FileDialogText,
) -> AppResult<Option<OpenedFile>> {
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .add_filter(text.filter_name, MARKDOWN_EXTENSIONS)
        .blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = file_path_to_buf(fp)?;
    let doc = fs_ops::read_document(&path)?;
    Ok(Some(OpenedFile {
        path: path.display().to_string(),
        content: doc.content,
        line_ending: doc.line_ending,
        has_bom: doc.has_bom,
    }))
}

/// Enregistre à un chemin déjà connu.
#[tauri::command]
pub async fn save_file(
    path: String,
    content: String,
    line_ending: LineEnding,
    has_bom: bool,
) -> AppResult<()> {
    fs_ops::write_document(&PathBuf::from(path), &content, line_ending, has_bom)
}

/// Affiche « Enregistrer sous » puis écrit le fichier.
/// Renvoie le chemin choisi, ou `None` si l'utilisateur annule.
#[tauri::command]
pub async fn save_file_as(
    window: WebviewWindow,
    text: FileDialogText,
    suggested_name: String,
    content: String,
    line_ending: LineEnding,
    has_bom: bool,
) -> AppResult<Option<String>> {
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .set_file_name(suggested_name)
        .add_filter(text.filter_name, MARKDOWN_EXTENSIONS)
        .blocking_save_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = fs_ops::ensure_markdown_extension(file_path_to_buf(fp)?);
    fs_ops::write_document(&path, &content, line_ending, has_bom)?;
    Ok(Some(path.display().to_string()))
}

/// Dialogue « Enregistrer les modifications ? » à trois boutons.
#[tauri::command]
pub async fn ask_unsaved_changes(window: WebviewWindow, text: UnsavedDialogText) -> UnsavedChoice {
    let result = window
        .dialog()
        .message(text.message)
        .title(text.title)
        .kind(MessageDialogKind::Warning)
        .parent(&window)
        .buttons(MessageDialogButtons::YesNoCancelCustom(
            text.save.clone(),
            text.discard.clone(),
            text.cancel,
        ))
        .blocking_show_with_result();
    map_unsaved_result(&result, &text.save, &text.discard)
}

/// Selon la plateforme, le plugin renvoie soit `Yes`/`No`, soit le libellé du bouton.
fn map_unsaved_result(result: &MessageDialogResult, save: &str, discard: &str) -> UnsavedChoice {
    match result {
        MessageDialogResult::Yes => UnsavedChoice::Save,
        MessageDialogResult::No => UnsavedChoice::Discard,
        MessageDialogResult::Custom(label) if label == save => UnsavedChoice::Save,
        MessageDialogResult::Custom(label) if label == discard => UnsavedChoice::Discard,
        _ => UnsavedChoice::Cancel,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_dialog_results() {
        let m = |r| map_unsaved_result(&r, "Enregistrer", "Ne pas enregistrer");
        assert_eq!(m(MessageDialogResult::Yes), UnsavedChoice::Save);
        assert_eq!(
            m(MessageDialogResult::Custom("Ne pas enregistrer".into())),
            UnsavedChoice::Discard
        );
        assert_eq!(
            m(MessageDialogResult::Custom("Enregistrer".into())),
            UnsavedChoice::Save
        );
        assert_eq!(m(MessageDialogResult::Cancel), UnsavedChoice::Cancel);
    }
}
