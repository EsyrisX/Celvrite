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

use std::path::{Component, Path, PathBuf, Prefix};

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

/// URI `file:` absolue d'une image (5.6 : image déposée dans un document jamais
/// enregistré, sans dossier de référence).
pub fn image_uri(image: &Path) -> String {
    file_uri(image)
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
    let mut parts: Vec<String> =
        std::iter::repeat_n("..".to_string(), from.len() - common).collect();
    parts.extend(to[common..].iter().map(|p| encode_path_segment(p)));
    ImageLink::Relative(parts.join("/"))
}

// --- 5.5 : cible d'une image écrite dans le Markdown -------------------------------

/// Cible d'une image, telle qu'écrite dans le Markdown, classée (sans E/S).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImageTarget {
    /// Fichier local (chemin absolu, ou relatif résolu depuis le dossier du document).
    Local(PathBuf),
    /// Chemin relatif, mais document jamais enregistré : aucun dossier de référence.
    NeedsDocument,
    /// Chemin réseau ou de périphérique (UNC `\\serveur\...`, `\\?\UNC\...`, `\\.\...`,
    /// `//serveur/...`, `file://serveur/...`) : refusé sans aucun accès. Sous Windows,
    /// lire un chemin réseau peut envoyer l'identité de l'utilisateur au serveur
    /// (empreinte NTLM) ; une image d'un document ne doit pas le déclencher.
    Network,
    /// Pas un fichier local (`http:`, `data:`, autre schéma), ou cible illisible.
    NotLocal,
}

/// Vrai pour un chemin réseau ou de périphérique, d'après son préfixe Windows :
/// UNC (`\\srv\p`), UNC verbatim (`\\?\UNC\srv\p`), périphérique (`\\.\COM1`),
/// verbatim autre qu'un lecteur (`\\?\Volume{...}`). Un lecteur, même verbatim
/// (`\\?\C:\`, forme renvoyée par `canonicalize`), n'en est pas un.
pub fn is_network_path(path: &Path) -> bool {
    match path.components().next() {
        Some(Component::Prefix(p)) => {
            !matches!(p.kind(), Prefix::Disk(_) | Prefix::VerbatimDisk(_))
        }
        _ => false,
    }
}

/// Décode l'encodage pourcentage (`%20` → espace). `None` si une séquence est
/// invalide ou si le résultat n'est pas de l'UTF-8.
pub fn percent_decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = text.get(i + 1..i + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// `C:/...`, `C:\...` ou `C:` seul : lettre de lecteur Windows.
fn is_drive_path(text: &str) -> bool {
    let b = text.as_bytes();
    b.len() >= 2
        && b[0].is_ascii_alphabetic()
        && b[1] == b':'
        && (b.len() == 2 || b[2] == b'/' || b[2] == b'\\')
}

/// Commence par deux séparateurs (UNC, périphérique, `//serveur`), ou par le
/// préfixe NT `\??\` (espace de noms du noyau Windows, recette 5.32).
fn starts_like_network(text: &str) -> bool {
    let b = text.as_bytes();
    let sep = |c: u8| c == b'/' || c == b'\\';
    (b.len() >= 2 && sep(b[0]) && sep(b[1]))
        || (b.len() >= 4 && sep(b[0]) && b[1] == b'?' && b[2] == b'?' && sep(b[3]))
}

/// 6.5 : chemin à refuser AVANT tout accès disque (réseau, périphérique ou
/// préfixe NT), d'après son préfixe Windows ET sa forme écrite. `fs_ops` l'appelle
/// en premier : `canonicalize` ouvrirait le fichier, donc contacterait le serveur.
pub fn is_refused_path(path: &Path) -> bool {
    is_network_path(path) || starts_like_network(&path.to_string_lossy())
}

/// Schéma d'URL (`http:`, `data:`...) ; une lettre de lecteur n'en est pas un.
fn has_scheme(text: &str) -> bool {
    let Some(colon) = text.find(':') else {
        return false;
    };
    let scheme = &text[..colon];
    !is_drive_path(text)
        && scheme.len() >= 2
        && scheme.starts_with(|c: char| c.is_ascii_alphabetic())
        && scheme
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.'))
}

/// Classe la cible `target` d'une image ; `doc_dir` est le dossier du document
/// (`None` s'il n'a jamais été enregistré). La requête et le fragment (`?`, `#`)
/// sont ignorés, l'encodage pourcentage décodé (`%20`, `%28`...).
pub fn resolve_image_target(doc_dir: Option<&Path>, target: &str) -> ImageTarget {
    let target = target.trim();
    if target.is_empty() {
        return ImageTarget::NotLocal;
    }
    if starts_like_network(target) {
        return ImageTarget::Network;
    }
    let path_text = if target.len() >= 5 && target[..5].eq_ignore_ascii_case("file:") {
        let rest = &target[5..];
        if let Some(after) = rest.strip_prefix("//") {
            // `file://hôte/chemin` : seul un hôte vide ou `localhost` est local.
            let host_end = after.find('/').unwrap_or(after.len());
            let host = &after[..host_end];
            if !host.is_empty() && !host.eq_ignore_ascii_case("localhost") {
                return ImageTarget::Network;
            }
            &after[host_end..]
        } else {
            rest
        }
    } else if has_scheme(target) {
        return ImageTarget::NotLocal;
    } else {
        target
    };
    let without_suffix = path_text.split(['?', '#']).next().unwrap_or_default();
    let Some(decoded) = percent_decode(without_suffix) else {
        return ImageTarget::NotLocal;
    };
    // `file:///C:/x` : le `/` qui précède la lettre de lecteur n'en fait pas partie.
    let decoded = match decoded.strip_prefix('/') {
        Some(after) if is_drive_path(after) => after.to_string(),
        _ => decoded,
    };
    if decoded.is_empty() {
        return ImageTarget::NotLocal;
    }
    if starts_like_network(&decoded) {
        return ImageTarget::Network;
    }
    let path = PathBuf::from(&decoded);
    let absolute = path.is_absolute() || is_drive_path(&decoded) || decoded.starts_with('/');
    let resolved = if absolute {
        path
    } else {
        match doc_dir {
            Some(dir) => dir.join(path),
            None => return ImageTarget::NeedsDocument,
        }
    };
    if is_network_path(&resolved) {
        return ImageTarget::Network;
    }
    ImageTarget::Local(resolved)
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
            rel("/home/user/notes", "/home/user/notes/photo.png"),
            ImageLink::Relative("photo.png".into())
        );
        assert_eq!(
            rel("/home/user/notes", "/home/user/notes/images/2026/photo.png"),
            ImageLink::Relative("images/2026/photo.png".into())
        );
    }

    #[cfg(unix)]
    #[test]
    fn parent_folders() {
        assert_eq!(
            rel("/home/user/notes/cours", "/home/user/images/photo.png"),
            ImageLink::Relative("../../images/photo.png".into())
        );
        assert_eq!(
            rel("/home/user/notes", "/photo.png"),
            ImageLink::Relative("../../../photo.png".into())
        );
    }

    #[cfg(unix)]
    #[test]
    fn spaces_parentheses_and_accents() {
        assert_eq!(
            rel("/home/user/mes notes", "/home/user/mes notes/photo (1).png"),
            ImageLink::Relative("photo%20%281%29.png".into())
        );
        assert_eq!(
            rel("/home/user/notes", "/home/user/Été/café.png"),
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
                r"C:\Users\User\Notes",
                r"C:\Users\User\Notes\images\photo 1.png"
            ),
            ImageLink::Relative("images/photo%201.png".into())
        );
        assert_eq!(
            rel(
                r"C:\Users\User\Notes\Cours",
                r"C:\Users\User\Images\photo.png"
            ),
            ImageLink::Relative("../../Images/photo.png".into())
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_case_insensitive_folders_and_drives() {
        assert_eq!(
            rel(r"c:\users\user\notes", r"C:\Users\User\Notes\photo.png"),
            ImageLink::Relative("photo.png".into())
        );
    }

    #[cfg(unix)]
    #[test]
    fn unix_file_uri_has_three_slashes() {
        assert_eq!(
            file_uri(Path::new("/home/user/mon image.png")),
            "file:///home/user/mon%20image.png"
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_verbatim_drive_is_the_same_drive() {
        assert_eq!(
            rel(r"\\?\C:\Users\User\Notes", r"C:\Users\User\Notes\img\a.png"),
            ImageLink::Relative("img/a.png".into())
        );
        assert_eq!(
            rel(r"c:\Users\User\Notes", r"\\?\C:\Users\User\Images\a.png"),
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
            rel(r"C:\Users\User\Notes", r"D:\Photos\mon image.png"),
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

    // --- 5.5 : cible d'une image -----------------------------------------------------

    fn target(doc_dir: Option<&str>, t: &str) -> ImageTarget {
        resolve_image_target(doc_dir.map(Path::new), t)
    }

    #[test]
    fn network_and_device_targets_are_refused_everywhere() {
        for t in [
            r"\\serveur\partage\a.png",
            r"\\?\UNC\serveur\partage\a.png",
            r"\\.\COM1",
            r"\\.\PhysicalDrive0",
            r"\\?\C:\images\a.png",
            r"\\?\Volume{0a1b}\a.png",
            "//serveur/partage/a.png",
            r"/\serveur\a.png",
            "file://serveur/partage/a.png",
            "FILE://Serveur/a.png",
            "file:////serveur/partage/a.png",
            "file:///%5C%5Cserveur/partage/a.png",
            "%5C%5Cserveur%5Cpartage%5Ca.png",
            // 6.5, recette 5.32 : préfixe NT, écrit ou encodé.
            r"\??\C:\images\a.png",
            "/??/C:/images/a.png",
            "%5C%3F%3F%5CC:%5Cimages%5Ca.png",
            "file:///%5C%3F%3F%5CC:/a.png",
        ] {
            assert_eq!(target(Some("/docs"), t), ImageTarget::Network, "{t}");
            assert_eq!(target(None, t), ImageTarget::Network, "{t}");
        }
    }

    #[test]
    fn remote_and_other_schemes_are_not_local() {
        for t in [
            "https://exemple.org/a.png",
            "http://exemple.org/a.png",
            "data:image/png;base64,AAAA",
            "javascript:alert(1)",
            "mailto:a@b.c",
            "ftp://x/a.png",
            "",
            "   ",
            "a%zz.png",
            "a%FF.png",
        ] {
            assert_eq!(target(Some("/docs"), t), ImageTarget::NotLocal, "{t:?}");
        }
    }

    #[test]
    fn relative_target_needs_a_saved_document() {
        assert_eq!(target(None, "img/a.png"), ImageTarget::NeedsDocument);
        assert_eq!(target(None, "../a.png"), ImageTarget::NeedsDocument);
    }

    #[cfg(unix)]
    #[test]
    fn unix_relative_absolute_and_file_uri() {
        let local = |p: &str| ImageTarget::Local(PathBuf::from(p));
        assert_eq!(target(Some("/docs"), "img/a.png"), local("/docs/img/a.png"));
        assert_eq!(
            target(Some("/docs/sub"), "../a.png"),
            local("/docs/sub/../a.png")
        );
        assert_eq!(
            target(Some("/docs"), "mes%20images/%C3%A9t%C3%A9%20%281%29.png"),
            local("/docs/mes images/été (1).png")
        );
        assert_eq!(target(Some("/docs"), "a.png?raw=1#x"), local("/docs/a.png"));
        assert_eq!(target(Some("/docs"), "a%23b.png"), local("/docs/a#b.png"));
        assert_eq!(target(None, "/home/moi/a.png"), local("/home/moi/a.png"));
        assert_eq!(
            target(None, "file:///home/moi/a%20b.png"),
            local("/home/moi/a b.png")
        );
        assert_eq!(
            target(None, "file://localhost/home/a.png"),
            local("/home/a.png")
        );
        assert_eq!(target(None, "file:/home/a.png"), local("/home/a.png"));
    }

    #[cfg(windows)]
    #[test]
    fn windows_relative_absolute_and_file_uri() {
        let local = |p: &str| ImageTarget::Local(PathBuf::from(p));
        assert_eq!(
            target(Some(r"C:\docs"), "img/a.png"),
            local(r"C:\docs\img/a.png")
        );
        assert_eq!(
            target(Some(r"C:\docs"), r"img\a.png"),
            local(r"C:\docs\img\a.png")
        );
        assert_eq!(target(None, "D:/images/a.png"), local("D:/images/a.png"));
        assert_eq!(target(None, r"D:\images\a.png"), local(r"D:\images\a.png"));
        assert_eq!(
            target(None, "file:///D:/mes%20images/a.png"),
            local("D:/mes images/a.png")
        );
        assert_eq!(target(None, "file:///d:/a.png"), local("d:/a.png"));
        // Document sur un partage réseau : même une cible relative est refusée.
        assert_eq!(target(Some(r"\\srv\p\docs"), "a.png"), ImageTarget::Network);
        assert_eq!(
            target(Some(r"\\?\UNC\srv\p"), "a.png"),
            ImageTarget::Network
        );
    }

    #[test]
    fn network_prefixes_by_kind() {
        assert!(!is_network_path(Path::new("/home/a.png")));
        assert!(!is_network_path(Path::new("relatif/a.png")));
        #[cfg(windows)]
        {
            assert!(!is_network_path(Path::new(r"C:\a.png")));
            assert!(!is_network_path(Path::new(r"\\?\C:\a.png")));
            assert!(is_network_path(Path::new(r"\\srv\p\a.png")));
            assert!(is_network_path(Path::new(r"\\?\UNC\srv\p\a.png")));
            assert!(is_network_path(Path::new(r"\\.\COM1")));
            assert!(is_network_path(Path::new(r"\\?\Volume{0a1b}\a.png")));
        }
    }

    #[test]
    fn percent_decoding() {
        assert_eq!(percent_decode("a%20b").as_deref(), Some("a b"));
        assert_eq!(percent_decode("%C3%A9").as_deref(), Some("é"));
        assert_eq!(percent_decode("100%"), None);
        assert_eq!(percent_decode("%g0"), None);
        assert_eq!(percent_decode("%FF"), None);
    }
}
