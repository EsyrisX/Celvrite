//! Point d'entrée du backend MarkLite.
//!
//! Organisation :
//! - [`error`] : type d'erreur unique, sérialisable vers le front ;
//! - [`document`] : logique pure (décodage UTF-8, fins de ligne), sans E/S, facile à tester ;
//! - [`fs_ops`] : lecture / écriture sur disque (écriture atomique) ;
//! - [`paths`] : chemin d'une image relatif au document (pur, sans E/S) ;
//! - [`recent`] : fichiers récents, persistés dans le dossier de configuration ;
//! - [`registry`] : identifiants de documents -> chemins obtenus par Rust ;
//! - [`launch`] : fichiers reçus du système (arguments, second lancement, macOS) ;
//! - [`commands`] : commandes Tauri appelées par le front via `invoke`.

mod commands;
mod document;
mod drop;
mod error;
mod export;
mod fs_ops;
// G1 (0.4.0) : paquets Linux compatibles glibc 2.34 (voir le module et `build.rs`).
#[cfg(all(target_os = "linux", target_env = "gnu"))]
mod glibc_compat;
mod image;
mod large;
mod launch;
mod menu;
mod migrate;
mod panic_log;
mod paths;
mod pmd_file;
mod pmd_svg;
mod recent;
mod recovery;
mod registry;
// UP2 (0.5.1) : mises à jour au lancement, avec accord (docs/MISES-A-JOUR-ETUDE.md).
mod update;
mod watch;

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
            file_name: Some("celvrite".into()),
        }))
        .target(Target::new(TargetKind::Stdout))
        .level(log::LevelFilter::Info)
        .max_file_size(LOG_MAX_BYTES)
        .rotation_strategy(RotationStrategy::KeepSome(LOG_KEEP))
        .build()
}

/// Garde de navigation (5.6) : refuse toute navigation qui quitterait l'application
/// (voir `drop::navigation_allowed`). Un refus est journalisé (sans le contenu).
fn navigation_guard<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("marklite-navigation")
        .on_navigation(|webview, url| {
            use tauri::Manager;
            let dev_url = webview.app_handle().config().build.dev_url.clone();
            let allowed = drop::navigation_allowed(url, dev_url.as_ref());
            if !allowed {
                log::warn!("navigation refusée : {}", url.scheme());
            }
            allowed
        })
        .build()
}

/// Dépôt de fichiers sur la fenêtre (5.6) : les chemins restent côté Rust, le front
/// reçoit `marklite://drop` avec des identifiants, des noms et des types.
fn on_window_event(window: &tauri::Window, event: &tauri::WindowEvent) {
    use tauri::{DragDropEvent, Emitter, Manager, WindowEvent};
    let WindowEvent::DragDrop(DragDropEvent::Drop { paths, position }) = event else {
        return;
    };
    let registry = window.state::<drop::DropRegistry>();
    let dropped = paths.iter().map(|p| (p.clone(), p.is_dir())).collect();
    let items = registry.register(dropped);
    let scale = window.scale_factor().unwrap_or(1.0);
    let logical = position.to_logical::<f64>(scale);
    log::info!("dépôt : {} élément(s)", items.len());
    let payload = drop::DropPayload {
        items,
        x: logical.x,
        y: logical.y,
    };
    if let Err(err) = window.emit_to(window.label(), "marklite://drop", payload) {
        log::warn!("dépôt : événement non transmis ({err})");
    }
}

/// 6.1 : fichiers reçus du système, mis en file (les chemins restent côté Rust),
/// puis signal au front, qui tire la file (`pending_launch_files`). Le signal peut
/// partir avant que le front écoute : les fichiers attendent dans la file.
fn receive_files<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    paths: Vec<std::path::PathBuf>,
    source: &str,
) {
    use tauri::{Emitter, Manager};
    if paths.is_empty() {
        return;
    }
    let received = paths.len();
    let kept = app.state::<launch::LaunchQueue>().push(paths);
    log::info!("fichiers reçus ({source}) : {kept} sur {received}");
    if let Err(err) = app.emit_to("main", launch::LAUNCH_EVENT, ()) {
        log::warn!("fichiers reçus : signal non transmis ({err})");
    }
}

/// Instance unique (6.2). Un second lancement (double-clic sur un fichier alors que
/// MarkLite est ouvert) ne crée pas de fenêtre : le greffon transmet ses arguments
/// et son dossier courant à l'instance ouverte puis termine le second processus
/// (avant toute fenêtre : celle-ci est créée masquée, et après les greffons).
/// L'instance ouverte met les fichiers en file (même traitement qu'au démarrage)
/// et passe au premier plan.
fn single_instance<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri_plugin_single_instance::init(|app, argv, cwd| {
        use tauri::Manager;
        let files = launch::file_args(argv, std::path::Path::new(&cwd));
        log::info!("second lancement : {} fichier(s)", files.len());
        receive_files(app, files, "second lancement");
        // Restaurée si réduite, puis au premier plan. Encore masquée (l'instance
        // démarre) : on la laisse au front, qui l'affiche après son premier rendu
        // dans le bon thème (filet de 3 s côté Rust). Un échec n'empêche rien : les
        // fichiers sont déjà en file.
        if let Some(window) = app.get_webview_window("main") {
            if window.is_visible().unwrap_or(false) {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }
    })
}

/// Événements de la boucle principale. macOS n'envoie pas les fichiers ouverts
/// depuis le Finder en arguments mais par `RunEvent::Opened` (au démarrage comme
/// ensuite) : même traitement que les arguments.
///
/// 6.8 : `Exit` (fermeture normale, après la confirmation du front) efface les
/// copies de récupération de cette session et son verrou. Après un plantage, cet
/// événement n'a pas lieu : les copies restent pour le démarrage suivant.
fn on_run_event<R: tauri::Runtime>(app: &tauri::AppHandle<R>, event: tauri::RunEvent) {
    use tauri::Manager;
    match event {
        tauri::RunEvent::Exit => {
            if let Some(store) = app.try_state::<recovery::RecoveryStore>() {
                store.end_session();
                log::info!("récupération : session terminée normalement");
            }
        }
        #[cfg(target_os = "macos")]
        tauri::RunEvent::Opened { urls } => {
            receive_files(app, launch::file_urls(&urls), "macOS");
        }
        _ => {}
    }
}

/// Construit et lance l'application Tauri.
pub fn run() {
    tauri::Builder::default()
        // 6.2 : TOUT premier (exigence du greffon : les greffons s'initialisent dans
        // l'ordre ; un second lancement doit être reconnu avant le reste).
        .plugin(single_instance())
        // Ensuite : tout ce qui suit peut journaliser.
        .plugin(log_plugin())
        .plugin(tauri_plugin_dialog::init())
        // UP1 (0.5.1) : mises à jour. Aucune permission front (décision 3) : le module
        // n'est utilisé que par nos commandes (`update.rs`), et rien n'est vérifié tant
        // que le front ne l'a pas demandé, après l'accord de l'utilisateur (U1).
        .plugin(tauri_plugin_updater::Builder::new().build())
        // 5.6 : la page n'est jamais remplacée (fichier ou lien déposé, file:, data:...).
        .plugin(navigation_guard())
        // État partagé entre toutes les commandes (accessible via `State<DocumentRegistry>`).
        .manage(registry::DocumentRegistry::new())
        // 5.6 : chemins déposés sur la fenêtre, gardés sous des identifiants.
        .manage(drop::DropRegistry::new())
        // 6.3 : ouvertures de gros fichiers en attente de confirmation.
        .manage(large::PendingOpens::new())
        // E2 (0.4.0) : chemins de « Enregistrer sous » d'un document PMD en attente.
        .manage(commands::PendingSaveAs::new())
        // 6.1 : fichiers reçus du système, en attente d'ouverture par le front.
        .manage(launch::LaunchQueue::new())
        // UP2 (0.5.1) : vérification de ce lancement et mise à jour prête.
        .manage(update::UpdateState::default())
        .on_window_event(on_window_event)
        // 6.4 : « Quitter » du menu macOS (Cmd+Q) demande la fermeture de la fenêtre.
        .on_menu_event(menu::on_menu_event)
        // Fichiers récents : lus au démarrage dans le dossier de configuration
        // (absent ou illisible : liste vide).
        .setup(|app| {
            use tauri::Manager;
            // P3 : un plantage écrit son message dans le journal (sous Windows,
            // l'application compilée n'a pas de console pour la sortie d'erreur).
            panic_log::install();
            log::info!(
                "démarrage : Celvrite {} ({})",
                env!("CARGO_PKG_VERSION"),
                std::env::consts::OS
            );
            // 7.1, N2 : copie depuis l'ancien identifiant le plus récent (Velin, sinon
            // MarkLite), AVANT toute lecture.
            let config_dir = app.path().app_config_dir().ok();
            let data_dir = app.path().app_data_dir().ok();
            migrate::migrate(
                config_dir.as_deref(),
                data_dir.as_deref(),
                &app.config().identifier,
            );
            let file = app
                .path()
                .app_config_dir()
                .ok()
                .map(|dir| dir.join("recent.json"));
            app.manage(recent::RecentFiles::load(file));
            // 6.8 : copies de récupération (dossier de données de l'application).
            let recovery_dir = app.path().app_data_dir().ok().map(|d| d.join("recovery"));
            app.manage(recovery::RecoveryStore::open(recovery_dir));
            // 6.7 : surveillance des dossiers des documents ouverts.
            watch::start(app.handle().clone(), |app, ids| {
                use tauri::Emitter;
                if let Err(err) = app.emit_to("main", watch::FILE_EVENT, ids) {
                    log::warn!("surveillance : signal non transmis ({err})");
                }
            });
            // 6.1 : fichiers passés en arguments (double-clic sous Windows et Linux).
            // `args_os` : un chemin qui n'est pas de l'Unicode valide reste exact.
            let cwd = std::env::current_dir().unwrap_or_default();
            let files = launch::file_args(std::env::args_os(), &cwd);
            receive_files(app.handle(), files, "arguments");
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
            commands::export_file,
            commands::release_document,
            commands::ask_unsaved_changes,
            commands::ask_confirm,
            commands::choose_image,
            commands::read_image,
            commands::insert_dropped_image,
            commands::open_dropped,
            commands::open_large,
            commands::pending_launch_files,
            commands::open_launched,
            commands::install_app_menu,
            commands::file_status,
            commands::reload_file,
            commands::pmd_preview,
            commands::pmd_page,
            commands::save_pmd,
            commands::pmd_save_as_pick,
            commands::pmd_save_as_write,
            commands::export_pmd_pdf,
            commands::export_markdown_pdf,
            commands::check_markdown_pdf,
            commands::update_check,
            commands::update_install,
            commands::update_open_page,
            commands::pmd_export_info,
            commands::confirm_reload,
            commands::ask_choice,
            commands::recovery_save,
            commands::recovery_clear,
            commands::recovery_pending,
            commands::recovery_restore,
            commands::recovery_discard,
            commands::list_recent,
            commands::open_recent,
        ])
        .build(tauri::generate_context!())
        .expect("erreur au lancement de l'application Tauri")
        .run(on_run_event);
}
