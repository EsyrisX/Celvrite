//! Point d'entrée du backend MarkLite.
//!
//! Organisation :
//! - [`error`] : type d'erreur unique, sérialisable vers le front ;
//! - [`document`] : logique pure (décodage UTF-8, fins de ligne), sans E/S, facile à tester ;
//! - [`fs_ops`] : lecture / écriture sur disque (écriture atomique) ;
//! - [`paths`] : chemin d'une image relatif au document (pur, sans E/S) ;
//! - [`recent`] : fichiers récents, persistés dans le dossier de configuration ;
//! - [`registry`] : identifiants de documents -> chemins obtenus par Rust ;
//! - [`commands`] : commandes Tauri appelées par le front via `invoke`.

mod commands;
mod document;
mod error;
mod fs_ops;
mod paths;
mod recent;
mod registry;

/// Délai au-delà duquel Rust affiche lui-même la fenêtre (voir `setup`).
const REVEAL_FALLBACK: std::time::Duration = std::time::Duration::from_secs(3);

/// Construit et lance l'application Tauri.
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        // État partagé entre toutes les commandes (accessible via `State<DocumentRegistry>`).
        .manage(registry::DocumentRegistry::new())
        // Fichiers récents : lus au démarrage dans le dossier de configuration
        // (absent ou illisible : liste vide).
        .setup(|app| {
            use tauri::Manager;
            let file = app
                .path()
                .app_config_dir()
                .ok()
                .map(|dir| dir.join("recent.json"));
            app.manage(recent::RecentFiles::load(file));
            // 4.12 : la fenêtre est créée masquée (`visible: false`) et affichée par
            // le front après son premier rendu, dans le bon thème. Filet : si le front
            // ne l'a pas fait (erreur JavaScript au démarrage), on l'affiche quand même.
            if let Some(window) = app.get_webview_window("main") {
                std::thread::spawn(move || {
                    std::thread::sleep(REVEAL_FALLBACK);
                    if !window.is_visible().unwrap_or(true) {
                        let _ = window.show();
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::open_file_dialog,
            commands::save_file,
            commands::save_file_as,
            commands::release_document,
            commands::ask_unsaved_changes,
            commands::ask_confirm,
            commands::choose_image,
            commands::list_recent,
            commands::open_recent,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri");
}
