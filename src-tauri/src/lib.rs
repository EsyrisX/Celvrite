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
mod image;
mod paths;
mod recent;
mod registry;

/// Délai au-delà duquel Rust affiche lui-même la fenêtre (voir `setup`).
const REVEAL_FALLBACK: std::time::Duration = std::time::Duration::from_secs(3);

/// Taille maximale d'un fichier journal ; on garde les 3 plus récents (G1).
const LOG_MAX_BYTES: u128 = 1024 * 1024;
const LOG_KEEP: usize = 3;

/// Journal de diagnostic (G1) : dossier des journaux de l'application
/// (Windows : `%LOCALAPPDATA%\io.github.marklite\logs\marklite.log`), niveau info,
/// taille bornée avec rotation. Jamais de contenu de document : seulement des
/// décisions (modes, tailles, risques détectés) et des chemins.
fn log_plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    use tauri_plugin_log::{RotationStrategy, Target, TargetKind};
    tauri_plugin_log::Builder::new()
        .clear_targets()
        .target(Target::new(TargetKind::LogDir {
            file_name: Some("marklite".into()),
        }))
        .target(Target::new(TargetKind::Stdout))
        .level(log::LevelFilter::Info)
        .max_file_size(LOG_MAX_BYTES)
        .rotation_strategy(RotationStrategy::KeepSome(LOG_KEEP))
        .build()
}

/// Construit et lance l'application Tauri.
pub fn run() {
    tauri::Builder::default()
        // En premier : tout ce qui suit peut journaliser.
        .plugin(log_plugin())
        .plugin(tauri_plugin_dialog::init())
        // État partagé entre toutes les commandes (accessible via `State<DocumentRegistry>`).
        .manage(registry::DocumentRegistry::new())
        // Fichiers récents : lus au démarrage dans le dossier de configuration
        // (absent ou illisible : liste vide).
        .setup(|app| {
            use tauri::Manager;
            log::info!(
                "démarrage : MarkLite {} ({})",
                env!("CARGO_PKG_VERSION"),
                std::env::consts::OS
            );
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
                    if window.is_visible().unwrap_or(true) {
                        log::info!("fenêtre : affichée par le front avant le filet de 3 s");
                    } else {
                        log::warn!(
                            "fenêtre : toujours masquée après 3 s, affichée par Rust (filet)"
                        );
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
            commands::read_image,
            commands::list_recent,
            commands::open_recent,
        ])
        .run(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri");
}
