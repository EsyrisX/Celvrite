//! Point d'entrée du backend MarkLite.
//!
//! Organisation :
//! - [`error`] : type d'erreur unique, sérialisable vers le front ;
//! - [`document`] : logique pure (décodage UTF-8, fins de ligne), sans E/S, facile à tester ;
//! - [`fs_ops`] : lecture / écriture sur disque (écriture atomique) ;
//! - [`commands`] : commandes Tauri appelées par le front via `invoke`.

mod commands;
mod document;
mod error;
mod fs_ops;

/// Construit et lance l'application Tauri.
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::open_file_dialog,
            commands::save_file,
            commands::save_file_as,
            commands::ask_unsaved_changes,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri");
}
