//! Images locales affichées en mode formaté (5.5) : logique pure, sans E/S.
//!
//! - Extensions acceptées : celles que les trois WebView affichent dans une balise
//!   `<img>` (WebView2 sous Windows, WebKit sous macOS et Linux) : PNG, JPEG, GIF,
//!   WebP, BMP, SVG, ICO, AVIF. AVIF dépend de la version de WebKit (macOS 13 et
//!   plus, WebKitGTK compilé avec libavif) : ailleurs, l'image est refusée par le
//!   navigateur et le front affiche un cadre d'erreur.
//! - La **signature du contenu** est vérifiée : l'extension seule ne suffit pas. Le
//!   type renvoyé au front est celui de la signature, jamais celui de l'extension.
//! - Taille maximale : 20 Mo (20 × 1 024 × 1 024 octets), vérifiée avant la lecture.

use std::path::Path;

/// 20 Mo (décision d'EsyrisX du 17/12/2026).
pub const MAX_IMAGE_BYTES: u64 = 20 * 1024 * 1024;

/// Extensions d'image lues par `read_image` (minuscules, sans point).
pub const READABLE_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "ico", "avif",
];

/// Vrai si l'extension du chemin (casse ignorée) est une extension d'image acceptée.
pub fn has_image_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase)
        .is_some_and(|e| READABLE_EXTENSIONS.contains(&e.as_str()))
}

/// Type MIME d'après la signature du contenu ; `None` si ce n'est pas une image
/// acceptée.
pub fn sniff(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some("image/png");
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("image/jpeg");
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Some("image/gif");
    }
    if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    // BMP : « BM » puis la taille du fichier, et un en-tête DIB de taille connue.
    if bytes.len() >= 18 && bytes.starts_with(b"BM") {
        let dib = u32::from_le_bytes([bytes[14], bytes[15], bytes[16], bytes[17]]);
        if matches!(dib, 12 | 40 | 52 | 56 | 64 | 108 | 124) {
            return Some("image/bmp");
        }
    }
    // ICO : réservé 0, type 1 (icône), au moins une image.
    if bytes.len() >= 6 && bytes.starts_with(&[0, 0, 1, 0]) && (bytes[4] != 0 || bytes[5] != 0) {
        return Some("image/x-icon");
    }
    if is_avif(bytes) {
        return Some("image/avif");
    }
    if is_svg(bytes) {
        return Some("image/svg+xml");
    }
    None
}

/// AVIF : boîte `ftyp` en tête, de marque principale ou compatible `avif` / `avis`.
fn is_avif(bytes: &[u8]) -> bool {
    if bytes.len() < 16 || &bytes[4..8] != b"ftyp" {
        return false;
    }
    let size = u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize;
    let end = size.clamp(16, bytes.len().min(256));
    // Marque principale (8..12), puis marques compatibles à partir de 16, par groupes
    // entiers de 4 octets (`as_chunks` : un reste de moins de 4 octets est ignoré,
    // comme avec `chunks_exact`).
    let (compatible, _rest) = bytes[16..end].as_chunks::<4>();
    std::iter::once(&bytes[8..12])
        .chain(compatible.iter().map(|brand| brand.as_slice()))
        .any(|brand| brand == b"avif" || brand == b"avis")
}

/// SVG : texte dont le premier élément est `<svg`, après un éventuel BOM, une
/// déclaration XML, des commentaires, un `DOCTYPE` et des blancs.
fn is_svg(bytes: &[u8]) -> bool {
    let head = &bytes[..bytes.len().min(4096)];
    let head = head.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(head);
    let Ok(text) = std::str::from_utf8(head).or_else(|e| {
        // Coupé au milieu d'un caractère : on garde la partie valide.
        std::str::from_utf8(&head[..e.valid_up_to()])
    }) else {
        return false;
    };
    let mut rest = text.trim_start();
    loop {
        if let Some(after) = rest.strip_prefix("<?") {
            let Some(end) = after.find("?>") else {
                return false;
            };
            rest = after[end + 2..].trim_start();
        } else if let Some(after) = rest.strip_prefix("<!--") {
            let Some(end) = after.find("-->") else {
                return false;
            };
            rest = after[end + 3..].trim_start();
        } else if rest.len() >= 9 && rest[..9].eq_ignore_ascii_case("<!doctype") {
            let Some(end) = rest.find('>') else {
                return false;
            };
            rest = rest[end + 1..].trim_start();
        } else {
            break;
        }
    }
    rest.starts_with("<svg") && rest[4..].starts_with(|c: char| c.is_whitespace() || c == '>')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signatures_of_every_accepted_format() {
        assert_eq!(sniff(b"\x89PNG\r\n\x1a\n...."), Some("image/png"));
        assert_eq!(sniff(&[0xFF, 0xD8, 0xFF, 0xE0, 0, 0]), Some("image/jpeg"));
        assert_eq!(sniff(b"GIF89a.."), Some("image/gif"));
        assert_eq!(sniff(b"GIF87a.."), Some("image/gif"));
        assert_eq!(sniff(b"RIFF\x10\0\0\0WEBPVP8 "), Some("image/webp"));
        let mut bmp = b"BM".to_vec();
        bmp.extend_from_slice(&[0; 12]);
        bmp.extend_from_slice(&40u32.to_le_bytes());
        assert_eq!(sniff(&bmp), Some("image/bmp"));
        assert_eq!(sniff(&[0, 0, 1, 0, 1, 0, 16, 16]), Some("image/x-icon"));
        let mut avif = 24u32.to_be_bytes().to_vec();
        avif.extend_from_slice(b"ftypmif1\0\0\0\0avifmif1");
        assert_eq!(sniff(&avif), Some("image/avif"));
        assert_eq!(
            sniff(b"<svg xmlns=\"http://www.w3.org/2000/svg\"/>"),
            Some("image/svg+xml")
        );
        assert_eq!(
            sniff(
                b"\xEF\xBB\xBF<?xml version=\"1.0\"?>\n<!-- x -->\n<!DOCTYPE svg>\n<svg>\n</svg>"
            ),
            Some("image/svg+xml")
        );
    }

    #[test]
    fn non_images_are_refused() {
        assert_eq!(sniff(b""), None);
        assert_eq!(sniff(b"# Titre\n"), None);
        assert_eq!(sniff(b"<html><svg></svg></html>"), None);
        assert_eq!(sniff(b"<svgfoo>"), None);
        assert_eq!(sniff(b"MZ\x90\0"), None); // exécutable
        assert_eq!(sniff(b"%PDF-1.7"), None);
        assert_eq!(sniff(b"BM"), None); // trop court
        assert_eq!(sniff(&[0, 0, 1, 0, 0, 0]), None); // ICO sans image
        let mut mp4 = 24u32.to_be_bytes().to_vec();
        mp4.extend_from_slice(b"ftypisom\0\0\0\0isomiso2");
        assert_eq!(sniff(&mp4), None);
    }

    #[test]
    fn extensions_case_insensitive() {
        assert!(has_image_extension(Path::new("a/B.PNG")));
        assert!(has_image_extension(Path::new("photo.JpEg")));
        assert!(has_image_extension(Path::new("x.avif")));
        assert!(!has_image_extension(Path::new("x.md")));
        assert!(!has_image_extension(Path::new("png")));
        assert!(!has_image_extension(Path::new("x.png.exe")));
    }

    /// K1 : marques compatibles AVIF lues par groupes de 4 octets alignés à partir de
    /// l'octet 16, jusqu'à la taille de la boîte `ftyp` ; un reste de moins de 4 octets
    /// est ignoré. Fixe le comportement avant le passage à `as_chunks`.
    #[test]
    fn avif_compatible_brands_are_aligned_whole_groups_within_the_box() {
        let ftyp = |size: u32, tail: &[u8]| {
            let mut b = size.to_be_bytes().to_vec();
            b.extend_from_slice(b"ftypmif1\0\0\0\0");
            b.extend_from_slice(tail);
            b
        };
        // Deuxième marque compatible, dans la boîte.
        assert!(is_avif(&ftyp(28, b"mif1miafavif")));
        // `avis` reconnu aussi.
        assert!(is_avif(&ftyp(24, b"mif1avis")));
        // Marque décalée d'un octet (non alignée) : pas une marque.
        assert!(!is_avif(&ftyp(29, b"mif1xavif")));
        // Marque après la fin de la boîte `ftyp` : ignorée.
        assert!(!is_avif(&ftyp(20, b"mif1avif")));
        // Reste incomplet en fin de boîte (« avi ») : ignoré.
        assert!(!is_avif(&ftyp(23, b"mif1avi")));
        // Marque principale `avif`, aucune compatible.
        let mut main = 16u32.to_be_bytes().to_vec();
        main.extend_from_slice(b"ftypavif\0\0\0\0");
        assert!(is_avif(&main));
        // Trop court ou pas de `ftyp`.
        assert!(!is_avif(b"\0\0\0\x18ftypavif"));
        assert!(!is_avif(&ftyp(24, b"mif1avif")[..15]));
    }
}
