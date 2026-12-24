//! Glisser-déposer (5.6).
//!
//! Rust reçoit les chemins déposés sur la fenêtre (`WindowEvent::DragDrop`), les
//! garde sous des identifiants **à usage unique**, et n'envoie au front que des
//! identifiants, des noms et des types : le front ne voit ni ne renvoie aucun chemin
//! (comme `docId` et les fichiers récents). Seul le dernier dépôt est gardé.
//!
//! Garde-fou (même famille que R1) : déposer quoi que ce soit ne doit jamais
//! remplacer ni recharger la page. `navigation_allowed` refuse toute navigation qui
//! quitte l'application (fichier déposé ouvert par la WebView, lien d'un navigateur,
//! `file:`, `data:`...) ; le front annule en plus tout dépôt qu'il ne traite pas.

use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::Url;

/// Nature d'un élément déposé.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum DroppedKind {
    /// Image (extension d'image) : insérée dans le document.
    Image,
    /// Fichier Markdown (`.md`, `.markdown`) : ouvert dans un onglet.
    Markdown,
    /// Dossier : ignoré.
    Folder,
    /// Autre fichier : ignoré.
    Other,
}

/// Élément déposé, tel que le front le voit.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DroppedItem {
    /// Identifiant à usage unique (0 pour un élément ignoré : rien à demander).
    pub id: u64,
    /// Nom du fichier ou du dossier, pour les messages seulement.
    pub name: String,
    pub kind: DroppedKind,
}

/// Événement envoyé au front (`marklite://drop`).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DropPayload {
    pub items: Vec<DroppedItem>,
    /// Point de dépôt, en pixels CSS de la fenêtre (position logique).
    pub x: f64,
    pub y: f64,
}

/// Classe un chemin déposé (sans E/S, sauf « est-ce un dossier ? »).
pub fn classify(path: &Path, is_dir: bool) -> DroppedKind {
    if is_dir {
        return DroppedKind::Folder;
    }
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase);
    match ext.as_deref() {
        // 0.4.0 : un `.pmd` déposé s'ouvre comme un document (`open_path` l'aiguille).
        Some("md" | "markdown" | "pmd") => DroppedKind::Markdown,
        _ if crate::image::has_image_extension(path) => DroppedKind::Image,
        _ => DroppedKind::Other,
    }
}

#[derive(Debug, Default)]
struct Inner {
    next_id: u64,
    entries: HashMap<u64, (PathBuf, DroppedKind)>,
}

/// Chemins du dernier dépôt, par identifiant à usage unique.
#[derive(Debug, Default)]
pub struct DropRegistry(Mutex<Inner>);

impl DropRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    /// Enregistre un dépôt (le précédent est oublié) et renvoie ce que le front voit.
    pub fn register(&self, dropped: Vec<(PathBuf, bool)>) -> Vec<DroppedItem> {
        let mut inner = self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        inner.entries.clear();
        dropped
            .into_iter()
            .map(|(path, is_dir)| {
                let kind = classify(&path, is_dir);
                let name = path
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_default();
                let id = match kind {
                    DroppedKind::Image | DroppedKind::Markdown => {
                        inner.next_id += 1;
                        let id = inner.next_id;
                        inner.entries.insert(id, (path, kind));
                        id
                    }
                    DroppedKind::Folder | DroppedKind::Other => 0,
                };
                DroppedItem { id, name, kind }
            })
            .collect()
    }

    /// Reprend (une seule fois) le chemin d'un élément du type attendu.
    pub fn take(&self, id: u64, kind: DroppedKind) -> Option<PathBuf> {
        let mut inner = self
            .0
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        match inner.entries.get(&id) {
            Some((_, k)) if *k == kind => inner.entries.remove(&id).map(|(path, _)| path),
            _ => None,
        }
    }
}

/// Navigation permise : la page de l'application elle-même seulement, c'est-à-dire
/// le chargement initial (`tauri://localhost/` sous Linux et macOS,
/// `http(s)://tauri.localhost/` sous Windows, chemin `/` ou `/index.html`, sans
/// requête ni fragment), et en développement l'adresse du serveur Vite (`dev_url`).
/// Tout le reste est refusé, MÊME à l'intérieur de l'application
/// (`tauri://localhost/autre`) : une navigation remplacerait la page et perdrait le
/// travail non enregistré (fichier ou lien déposé, `file:`, `data:`, lien relatif...).
pub fn navigation_allowed(url: &Url, dev_url: Option<&Url>) -> bool {
    let app_origin = url.scheme() == "tauri" && url.host_str() == Some("localhost")
        || matches!(url.scheme(), "http" | "https") && url.host_str() == Some("tauri.localhost");
    if app_origin {
        // Chemin vide : `tauri://localhost` sans barre finale (schéma non spécial).
        return matches!(url.path(), "" | "/" | "/index.html")
            && url.query().is_none()
            && url.fragment().is_none();
    }
    dev_url.is_some_and(|dev| {
        dev.scheme() == url.scheme()
            && dev.host_str() == url.host_str()
            && dev.port_or_known_default() == url.port_or_known_default()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classification_by_extension_and_folder() {
        assert_eq!(classify(Path::new("/a/n.md"), false), DroppedKind::Markdown);
        assert_eq!(
            classify(Path::new("/a/N.MARKDOWN"), false),
            DroppedKind::Markdown
        );
        assert_eq!(classify(Path::new("/a/p.PNG"), false), DroppedKind::Image);
        assert_eq!(classify(Path::new("/a/s.svg"), false), DroppedKind::Image);
        assert_eq!(classify(Path::new("/a/doc.pdf"), false), DroppedKind::Other);
        assert_eq!(
            classify(Path::new("/a/sans-extension"), false),
            DroppedKind::Other
        );
        assert_eq!(
            classify(Path::new("/a/dossier.md"), true),
            DroppedKind::Folder
        );
    }

    #[test]
    fn ids_are_single_use_typed_and_only_for_the_last_drop() {
        let registry = DropRegistry::new();
        let items = registry.register(vec![
            (PathBuf::from("/d/a.png"), false),
            (PathBuf::from("/d/b.md"), false),
            (PathBuf::from("/d/c.pdf"), false),
            (PathBuf::from("/d/dossier"), true),
        ]);
        let names: Vec<_> = items.iter().map(|i| (i.name.as_str(), i.kind)).collect();
        assert_eq!(
            names,
            [
                ("a.png", DroppedKind::Image),
                ("b.md", DroppedKind::Markdown),
                ("c.pdf", DroppedKind::Other),
                ("dossier", DroppedKind::Folder),
            ]
        );
        assert_eq!(items[2].id, 0);
        assert_eq!(items[3].id, 0);
        let (image, markdown) = (items[0].id, items[1].id);
        // Mauvais type : refusé, et l'élément reste disponible.
        assert_eq!(registry.take(image, DroppedKind::Markdown), None);
        assert_eq!(
            registry.take(image, DroppedKind::Image),
            Some(PathBuf::from("/d/a.png"))
        );
        assert_eq!(registry.take(image, DroppedKind::Image), None); // usage unique
        assert_eq!(registry.take(0, DroppedKind::Other), None);
        // Nouveau dépôt : l'ancien est oublié.
        registry.register(vec![(PathBuf::from("/d/x.png"), false)]);
        assert_eq!(registry.take(markdown, DroppedKind::Markdown), None);
    }

    #[test]
    fn payload_shape_for_the_front() {
        let payload = DropPayload {
            items: vec![DroppedItem {
                id: 3,
                name: "a.png".into(),
                kind: DroppedKind::Image,
            }],
            x: 10.5,
            y: 20.0,
        };
        let json = serde_json::to_value(&payload).unwrap();
        assert_eq!(
            json,
            serde_json::json!({"items":[{"id":3,"name":"a.png","kind":"image"}],"x":10.5,"y":20.0})
        );
    }

    #[test]
    fn navigation_only_inside_the_application() {
        let url = |s: &str| Url::parse(s).unwrap();
        let dev = url("http://localhost:1420/");
        for ok in [
            "tauri://localhost",
            "tauri://localhost/",
            "tauri://localhost/index.html",
            "http://tauri.localhost/",
            "https://tauri.localhost/index.html",
        ] {
            assert!(navigation_allowed(&url(ok), None), "{ok}");
        }
        assert!(navigation_allowed(
            &url("http://localhost:1420/x"),
            Some(&dev)
        ));
        for refused in [
            "file:///home/moi/note.md",
            "file:///C:/Users/moi/image.png",
            "https://exemple.org/",
            "http://localhost:1420/",
            "data:text/html,<script>alert(1)</script>",
            "javascript:alert(1)",
            "about:blank",
            "http://tauri.localhost.evil.org/",
            // À l'intérieur de l'application : remplacerait aussi la page.
            "tauri://localhost/f",
            "tauri://localhost/notes.md",
            "tauri://localhost/?x=1",
            "tauri://localhost/#ancre",
            "http://tauri.localhost/autre.html",
            "tauri://autrehote/",
        ] {
            assert!(!navigation_allowed(&url(refused), None), "{refused}");
        }
        assert!(!navigation_allowed(
            &url("http://localhost:1421/"),
            Some(&dev)
        ));
        assert!(!navigation_allowed(
            &url("https://exemple.org/"),
            Some(&dev)
        ));
    }
}
