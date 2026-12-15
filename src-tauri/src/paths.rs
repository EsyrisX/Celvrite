//! Chemin d'une image à insérer dans le Markdown, relatif au dossier du document.
//!
//! Logique pure : aucune E/S (ni lecture de l'image, ni accès au disque). Les
//! chemins reçus sont absolus (fournis par le dialogue natif et le registre).
//!
//! Choix d'écriture : séparateurs `/` (même sous Windows, comme partout en
//! Markdown) et **encodage pourcentage** des caractères qui posent problème
//! dans une destination de lien (`%20` pour l'espace, `%28` / `%29` pour les
//! parenthèses...). Alternative écartée : la forme `<chemin avec espaces>`, valide
//! en CommonMark mais mal gérée par certains lecteurs Markdown ; l'encodage
//! pourcentage marche partout et resservira tel quel pour l'export HTML (phase 6),
//! où un attribut `src` est une URL. Les accents restent tels quels (fichier UTF-8,
//! plus lisible).

use std::path::{Component, Path, Prefix};

/// Chaîne à insérer comme destination d'image.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImageLink {
    /// Chemin relatif au dossier du document (cas normal).
    Relative(String),
    /// Aucun chemin relatif possible (autre lecteur sous Windows) : URI absolue.
    AbsoluteUri(String),
}

impl ImageLink {
    pub fn into_parts(self) -> (String, bool) {
        match self {
            Self::Relative(s) => (s, false),
            Self::AbsoluteUri(s) => (s, true),
        }
    }
}

/// Encode les caractères qui casseraient une destination de lien Markdown ou une URL.
pub fn encode_path_segment(segment: &str) -> String {
    let mut out = String::with_capacity(segment.len());
    for c in segment.chars() {
        match c {
            ' ' => out.push_str("%20"),
            '(' => out.push_str("%28"),
            ')' => out.push_str("%29"),
            '<' => out.push_str("%3C"),
            '>' => out.push_str("%3E"),
            '%' => out.push_str("%25"),
            '#' => out.push_str("%23"),
            '?' => out.push_str("%3F"),
            '"' => out.push_str("%22"),
            c if c.is_control() => {
                let mut buf = [0u8; 4];
                for b in c.encode_utf8(&mut buf).bytes() {
                    out.push_str(&format!("%{b:02X}"));
                }
            }
            c => out.push(c),
        }
    }
    out
}

/// Volume d'un chemin Windows, comparé par genre et non par texte (4.2) :
/// `C:` et `\\?\C:` sont le même lecteur, `\\srv\p` et `\\?\UNC\srv\p` le même
/// partage. Casse ignorée (Windows ne la distingue pas pour ces noms).
#[derive(Debug, PartialEq, Eq)]
enum Volume {
    Disk(u8),
    Share(String, String),
    /// Autres préfixes (`\\.\COM1`, `\\?\autre`) : comparés par texte.
    Other(String),
}

/// Volume du chemin ; `None` sans préfixe (Linux, macOS, chemin sans lecteur).
fn prefix_of(path: &Path) -> Option<Volume> {
    match path.components().next() {
        Some(Component::Prefix(p)) => Some(match p.kind() {
            Prefix::Disk(letter) | Prefix::VerbatimDisk(letter) => {
                Volume::Disk(letter.to_ascii_uppercase())
            }
            Prefix::UNC(server, share) | Prefix::VerbatimUNC(server, share) => Volume::Share(
                server.to_string_lossy().to_lowercase(),
                share.to_string_lossy().to_lowercase(),
            ),
            _ => Volume::Other(p.as_os_str().to_string_lossy().to_uppercase()),
        }),
        _ => None,
    }
}

/// Composants « normaux » (dossiers et fichier), sans racine ni préfixe.
fn normal_parts(path: &Path) -> Vec<String> {
    path.components()
        .filter_map(|c| match c {
            Component::Normal(s) => Some(s.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect()
}

/// Comparaison de deux noms de dossier : insensible à la casse sous Windows.
fn same_name(a: &str, b: &str) -> bool {
    if cfg!(windows) {
        a.to_lowercase() == b.to_lowercase()
    } else {
        a == b
    }
}

/// URI `file:` absolue, avec `/` et encodage pourcentage : `file:///D:/...`
/// pour un lecteur, `file://serveur/partage/...` pour un chemin réseau (UNC).
fn file_uri(image: &Path) -> String {
    let mut head = String::from("file://");
    if let Some(Component::Prefix(p)) = image.components().next() {
        match p.kind() {
            Prefix::Disk(letter) | Prefix::VerbatimDisk(letter) => {
                head.push('/');
                head.push(char::from(letter).to_ascii_uppercase());
                head.push(':');
            }
            Prefix::UNC(server, share) | Prefix::VerbatimUNC(server, share) => {
                head.push_str(&encode_path_segment(&server.to_string_lossy()));
                head.push('/');
                head.push_str(&encode_path_segment(&share.to_string_lossy()));
            }
            _ => {}
        }
    }
    let parts: Vec<String> = normal_parts(image)
        .iter()
        .map(|p| encode_path_segment(p))
        .collect();
    // Sans préfixe (Linux, macOS), le `/` de la racine donne `file:///home/...`.
    format!("{head}/{}", parts.join("/"))
}

/// Lien vers `image` depuis un document situé dans `doc_dir`.
pub fn image_link(doc_dir: &Path, image: &Path) -> ImageLink {
    // Lecteurs différents (Windows) : pas de chemin relatif possible.
    if prefix_of(doc_dir) != prefix_of(image) {
        return ImageLink::AbsoluteUri(file_uri(image));
    }
    let from = normal_parts(doc_dir);
    let to = normal_parts(image);
    let common = from
        .iter()
        .zip(&to)
        .take_while(|(a, b)| same_name(a, b))
        .count();
    let mut parts: Vec<String> = std::iter::repeat("..".to_string())
        .take(from.len() - common)
        .collect();
    parts.extend(to[common..].iter().map(|p| encode_path_segment(p)));
    ImageLink::Relative(parts.join("/"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rel(doc_dir: &str, image: &str) -> ImageLink {
        image_link(Path::new(doc_dir), Path::new(image))
    }

    #[cfg(unix)]
    #[test]
    fn same_folder_and_subfolder() {
        assert_eq!(
            rel("/home/jo/notes", "/home/jo/notes/photo.png"),
            ImageLink::Relative("photo.png".into())
        );
        assert_eq!(
            rel("/home/jo/notes", "/home/jo/notes/images/2026/photo.png"),
            ImageLink::Relative("images/2026/photo.png".into())
        );
    }

    #[cfg(unix)]
    #[test]
    fn parent_folders() {
        assert_eq!(
            rel("/home/jo/notes/cours", "/home/jo/images/photo.png"),
            ImageLink::Relative("../../images/photo.png".into())
        );
        assert_eq!(
            rel("/home/jo/notes", "/photo.png"),
            ImageLink::Relative("../../../photo.png".into())
        );
    }

    #[cfg(unix)]
    #[test]
    fn spaces_parentheses_and_accents() {
        assert_eq!(
            rel("/home/jo/mes notes", "/home/jo/mes notes/photo (1).png"),
            ImageLink::Relative("photo%20%281%29.png".into())
        );
        assert_eq!(
            rel("/home/jo/notes", "/home/jo/Été/café.png"),
            ImageLink::Relative("../Été/café.png".into())
        );
    }

    #[test]
    fn encoding_of_special_characters() {
        assert_eq!(
            encode_path_segment("a b(c)<d>%e#f?g"),
            "a%20b%28c%29%3Cd%3E%25e%23f%3Fg"
        );
        assert_eq!(encode_path_segment("été"), "été");
    }

    #[cfg(windows)]
    #[test]
    fn windows_backslashes_give_forward_slashes() {
        assert_eq!(
            rel(
                r"C:\Users\Jo\Notes",
                r"C:\Users\Jo\Notes\images\photo 1.png"
            ),
            ImageLink::Relative("images/photo%201.png".into())
        );
        assert_eq!(
            rel(r"C:\Users\Jo\Notes\Cours", r"C:\Users\Jo\Images\photo.png"),
            ImageLink::Relative("../../Images/photo.png".into())
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_case_insensitive_folders_and_drives() {
        assert_eq!(
            rel(r"c:\users\jo\notes", r"C:\Users\Jo\Notes\photo.png"),
            ImageLink::Relative("photo.png".into())
        );
    }

    #[cfg(unix)]
    #[test]
    fn unix_file_uri_has_three_slashes() {
        assert_eq!(
            file_uri(Path::new("/home/jo/mon image.png")),
            "file:///home/jo/mon%20image.png"
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_verbatim_drive_is_the_same_drive() {
        assert_eq!(
            rel(r"\\?\C:\Users\Jo\Notes", r"C:\Users\Jo\Notes\img\a.png"),
            ImageLink::Relative("img/a.png".into())
        );
        assert_eq!(
            rel(r"c:\Users\Jo\Notes", r"\\?\C:\Users\Jo\Images\a.png"),
            ImageLink::Relative("../Images/a.png".into())
        );
        assert_eq!(
            rel(r"\\?\C:\Notes", r"D:\a.png"),
            ImageLink::AbsoluteUri("file:///D:/a.png".into())
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_verbatim_unc_is_the_same_share() {
        assert_eq!(
            rel(r"\\?\UNC\Srv\Partage\Notes", r"\\srv\partage\Notes\a.png"),
            ImageLink::Relative("a.png".into())
        );
        assert_eq!(
            rel(r"\\srv\partage\Notes", r"\\srv\autre\a.png"),
            ImageLink::AbsoluteUri("file://srv/autre/a.png".into())
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_network_share_gives_file_uri() {
        assert_eq!(
            rel(r"C:\Notes", r"\\serveur\partage\img\a.png"),
            ImageLink::AbsoluteUri("file://serveur/partage/img/a.png".into())
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_other_drive_gives_file_uri() {
        assert_eq!(
            rel(r"C:\Users\Jo\Notes", r"D:\Photos\mon image.png"),
            ImageLink::AbsoluteUri("file:///D:/Photos/mon%20image.png".into())
        );
    }

    #[test]
    fn into_parts_marks_absolute_uris() {
        assert_eq!(
            ImageLink::Relative("a.png".into()).into_parts(),
            ("a.png".into(), false)
        );
        assert_eq!(
            ImageLink::AbsoluteUri("file:///D:/a.png".into()).into_parts(),
            ("file:///D:/a.png".into(), true)
        );
    }
}
