//! Menu de l'application sous macOS (6.4).
//!
//! Problème : le menu par défaut de Tauri sous macOS contient l'élément prédéfini
//! « Quit » (Cmd+Q). Il appelle directement `[NSApp terminate:]` : la fenêtre ne
//! reçoit PAS `CloseRequested`, la question « Enregistrer les modifications ? » n'est
//! jamais posée et le travail non enregistré est perdu (règle n° 5). `tao` n'offre
//! pas `applicationShouldTerminate`, et `RunEvent::ExitRequested` n'est pas émis sur
//! ce chemin : on ne peut pas intercepter `terminate:` après coup.
//!
//! Correction : on garde le menu par défaut, mais l'élément « Quit » est remplacé par
//! un élément ordinaire (même raccourci Cmd+Q) qui DEMANDE la fermeture de la
//! fenêtre : même chemin que le bouton rouge (`CloseRequested`, question au front,
//! refus possible). Une fois la fenêtre fermée (dernière fenêtre), Tauri termine
//! l'application normalement (`ExitRequested` puis sortie).
//!
//! Le libellé vient du front (`src/i18n/fr.ts`), comme les textes des dialogues :
//! le front appelle `install_app_menu` au démarrage. Avant cet appel, la fenêtre est
//! masquée et aucun document n'est ouvert : rien à perdre.
//!
//! Sous Windows et Linux, il n'y a pas de menu d'application : rien à faire.

/// Identifiant de l'élément « Quitter » remplacé.
pub const QUIT_ID: &str = "marklite-quit";

/// Raccourci de l'élément « Quitter » (le même que l'élément prédéfini de macOS).
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub const QUIT_ACCELERATOR: &str = "CmdOrCtrl+Q";

/// Installe le menu (macOS) : menu par défaut de Tauri, « Quit » remplacé.
#[cfg(target_os = "macos")]
pub fn install<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    quit_label: &str,
) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, MenuItemKind};
    let menu = Menu::default(app)?;
    // Premier sous-menu = menu de l'application ; son dernier élément est « Quit »
    // (voir `Menu::default` de Tauri 2).
    if let Some(MenuItemKind::Submenu(app_menu)) = menu.items()?.into_iter().next() {
        if let Some(last) = app_menu.items()?.pop() {
            app_menu.remove(&last)?;
        }
        let quit = MenuItem::with_id(app, QUIT_ID, quit_label, true, Some(QUIT_ACCELERATOR))?;
        app_menu.append(&quit)?;
    }
    app.set_menu(menu)?;
    Ok(())
}

/// Windows, Linux : pas de menu d'application.
#[cfg(not(target_os = "macos"))]
pub fn install<R: tauri::Runtime>(
    _app: &tauri::AppHandle<R>,
    _quit_label: &str,
) -> tauri::Result<()> {
    Ok(())
}

/// Élément de menu « Quitter » ?
pub fn is_quit(id: &str) -> bool {
    id == QUIT_ID
}

/// Choix d'un élément de menu : « Quitter » demande la fermeture de la fenêtre
/// (question au front si un document est modifié), il ne termine rien lui-même.
pub fn on_menu_event<R: tauri::Runtime>(app: &tauri::AppHandle<R>, event: tauri::menu::MenuEvent) {
    use tauri::Manager;
    if !is_quit(event.id().as_ref()) {
        return;
    }
    log::info!("menu : Quitter (fermeture de la fenêtre demandée)");
    if let Some(window) = app.get_webview_window("main") {
        if let Err(err) = window.close() {
            log::warn!("menu : fermeture non demandée ({err})");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_our_quit_item_requests_the_close() {
        assert!(is_quit("marklite-quit"));
        assert!(!is_quit("quit"));
        assert!(!is_quit(""));
        assert_eq!(QUIT_ACCELERATOR, "CmdOrCtrl+Q");
    }
}
