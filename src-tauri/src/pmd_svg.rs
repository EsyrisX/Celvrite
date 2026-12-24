//! 0.4.0 (V1) : défense en profondeur de l'aperçu PMD. Logique pure, sans E/S.
//!
//! `pmd-layout` recopie chaque image SVG d'un fichier telle quelle, en base64 dans
//! `<image href="data:image/svg+xml;base64,…">` (ARCHITECTURE.md, « Sécurité de
//! l'aperçu PMD »). L'affichage en `<img>` suffit dans Chromium (vérifié), mais pas
//! vérifié sous WebKit. Avant d'envoyer une page au front, chaque SVG imbriqué est
//! donc **réécrit** ici à partir d'une liste blanche : la sécurité ne repose plus sur
//! le seul mode « image » des navigateurs.
//!
//! Choix (justifié dans ARCHITECTURE.md) : nettoyage par un analyseur XML
//! (`roxmltree`, +67 Ko, sans dépendance) plutôt que conversion en PNG (`resvg` :
//! +1,2 Mo et une quarantaine de crates, sans le rendu du texte). Le SVG est relu
//! comme un arbre, puis réécrit en ne gardant que :
//! - des éléments SVG de dessin (liste [`ALLOWED_ELEMENTS`]) ; un lien `<a>` est
//!   remplacé par son contenu ; tout autre élément (`script`, `style`,
//!   `foreignObject`, animations, `feImage`...) disparaît avec son contenu ;
//! - des attributs de présentation (liste [`ALLOWED_ATTRIBUTES`]), sans espace de
//!   noms sauf `xlink:href` ; aucun attribut `on…` ;
//! - des adresses internes seulement : `href` vers `#…` ou une image PNG ou JPEG en
//!   `data:` ; `url(#…)` seulement dans les valeurs (pas d'`url(` externe, pas
//!   d'`@import`, pas de `javascript:`).
//!
//! Un SVG que l'analyseur refuse (DTD, entités, XML mal formé) est remplacé par un
//! SVG vide de même taille : l'image ne s'affiche pas, rien d'actif ne passe.
//!
//! Conséquence voulue : une page envoyée au front peut différer de celle de
//! `pmd svg` pour un fichier qui contient des images SVG (styles CSS `<style>`
//! retirés, par exemple). Les pages sans image SVG sont identiques.

use roxmltree::{Document, Node, NodeType, ParsingOptions};
use std::fmt::Write;

const SVG_NS: &str = "http://www.w3.org/2000/svg";
const XLINK_NS: &str = "http://www.w3.org/1999/xlink";
const DATA_SVG: &str = "data:image/svg+xml;base64,";

/// Éléments gardés (dans l'espace de noms SVG).
const ALLOWED_ELEMENTS: &[&str] = &[
    "svg",
    "g",
    "defs",
    "symbol",
    "use",
    "path",
    "rect",
    "circle",
    "ellipse",
    "line",
    "polyline",
    "polygon",
    "text",
    "tspan",
    "textPath",
    "title",
    "desc",
    "linearGradient",
    "radialGradient",
    "stop",
    "clipPath",
    "mask",
    "pattern",
    "marker",
    "image",
    "filter",
    "feBlend",
    "feColorMatrix",
    "feComponentTransfer",
    "feComposite",
    "feConvolveMatrix",
    "feDiffuseLighting",
    "feDisplacementMap",
    "feDistantLight",
    "feDropShadow",
    "feFlood",
    "feFuncA",
    "feFuncB",
    "feFuncG",
    "feFuncR",
    "feGaussianBlur",
    "feMerge",
    "feMergeNode",
    "feMorphology",
    "feOffset",
    "fePointLight",
    "feSpecularLighting",
    "feSpotLight",
    "feTile",
    "feTurbulence",
];

/// Éléments remplacés par leur contenu.
const UNWRAPPED_ELEMENTS: &[&str] = &["a", "switch"];

/// Attributs gardés (sans espace de noms ; `href` aussi sous `xlink:`).
const ALLOWED_ATTRIBUTES: &[&str] = &[
    "id",
    "class",
    "style",
    "x",
    "y",
    "x1",
    "y1",
    "x2",
    "y2",
    "cx",
    "cy",
    "r",
    "rx",
    "ry",
    "fx",
    "fy",
    "dx",
    "dy",
    "d",
    "points",
    "width",
    "height",
    "viewBox",
    "preserveAspectRatio",
    "transform",
    "href",
    "fill",
    "fill-opacity",
    "fill-rule",
    "stroke",
    "stroke-width",
    "stroke-opacity",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-miterlimit",
    "stroke-dasharray",
    "stroke-dashoffset",
    "opacity",
    "color",
    "display",
    "visibility",
    "clip-path",
    "clip-rule",
    "clipPathUnits",
    "mask",
    "maskUnits",
    "maskContentUnits",
    "filter",
    "filterUnits",
    "primitiveUnits",
    "offset",
    "stop-color",
    "stop-opacity",
    "gradientUnits",
    "gradientTransform",
    "spreadMethod",
    "patternUnits",
    "patternContentUnits",
    "patternTransform",
    "markerWidth",
    "markerHeight",
    "markerUnits",
    "refX",
    "refY",
    "orient",
    "marker-start",
    "marker-mid",
    "marker-end",
    "font-family",
    "font-size",
    "font-style",
    "font-weight",
    "font-variant",
    "letter-spacing",
    "word-spacing",
    "text-anchor",
    "dominant-baseline",
    "alignment-baseline",
    "baseline-shift",
    "text-decoration",
    "textLength",
    "lengthAdjust",
    "startOffset",
    "rotate",
    "in",
    "in2",
    "result",
    "mode",
    "operator",
    "k1",
    "k2",
    "k3",
    "k4",
    "type",
    "values",
    "tableValues",
    "slope",
    "intercept",
    "amplitude",
    "exponent",
    "stdDeviation",
    "flood-color",
    "flood-opacity",
    "lighting-color",
    "radius",
    "scale",
    "xChannelSelector",
    "yChannelSelector",
    "baseFrequency",
    "numOctaves",
    "seed",
    "stitchTiles",
    "order",
    "kernelMatrix",
    "divisor",
    "bias",
    "targetX",
    "targetY",
    "edgeMode",
    "surfaceScale",
    "diffuseConstant",
    "specularConstant",
    "specularExponent",
    "azimuth",
    "elevation",
    "z",
    "pointsAtX",
    "pointsAtY",
    "pointsAtZ",
    "limitingConeAngle",
    "version",
];

// --- base64 -----------------------------------------------------------------------

const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

pub fn base64_encode(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let group = chunk
            .iter()
            .enumerate()
            .fold(0u32, |g, (i, &b)| g | u32::from(b) << (16 - 8 * i));
        for place in 0..4 {
            if place <= chunk.len() {
                out.push(char::from(
                    ALPHABET[(group >> (18 - 6 * place) & 63) as usize],
                ));
            } else {
                out.push('=');
            }
        }
    }
    out
}

/// Base64 standard, avec ou sans `=` ; `None` si un caractère n'en est pas.
pub fn base64_decode(text: &str) -> Option<Vec<u8>> {
    let value = |c: u8| -> Option<u32> {
        Some(u32::from(match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return None,
        }))
    };
    let digits: Vec<u32> = text
        .trim_end_matches('=')
        .bytes()
        .map(value)
        .collect::<Option<_>>()?;
    let mut out = Vec::with_capacity(digits.len() * 3 / 4);
    for chunk in digits.chunks(4) {
        if chunk.len() == 1 {
            return None;
        }
        let group = chunk
            .iter()
            .enumerate()
            .fold(0u32, |g, (i, &d)| g | d << (18 - 6 * i));
        for i in 0..chunk.len() - 1 {
            out.push((group >> (16 - 8 * i)) as u8);
        }
    }
    Some(out)
}

// --- nettoyage --------------------------------------------------------------------

/// Valeur sans adresse ni code : `url(` seulement vers `#…`, ni `@import`, ni
/// `javascript:`, ni `expression(`, ni barre oblique inverse (échappements CSS).
fn safe_value(value: &str) -> bool {
    let lower = value.to_ascii_lowercase();
    if [
        "javascript:",
        "vbscript:",
        "@import",
        "expression(",
        "\\",
        "data:",
    ]
    .iter()
    .any(|bad| lower.contains(bad))
    {
        return false;
    }
    let mut rest = lower.as_str();
    while let Some(at) = rest.find("url(") {
        let after = rest[at + 4..].trim_start_matches([' ', '"', '\'']);
        if !after.starts_with('#') {
            return false;
        }
        rest = &rest[at + 4..];
    }
    true
}

/// Adresse permise pour `href` : interne (`#…`), ou image PNG ou JPEG en `data:`.
fn safe_href(value: &str) -> bool {
    let value = value.trim();
    value.starts_with('#')
        || ["data:image/png;base64,", "data:image/jpeg;base64,"]
            .iter()
            .any(|p| {
                value.starts_with(p)
                    && value[p.len()..]
                        .bytes()
                        .all(|b| ALPHABET.contains(&b) || b == b'=')
            })
}

fn escape(text: &str, out: &mut String) {
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            _ => out.push(c),
        }
    }
}

fn write_node(node: Node<'_, '_>, out: &mut String) {
    match node.node_type() {
        NodeType::Text => escape(node.text().unwrap_or_default(), out),
        NodeType::Element => {
            let name = node.tag_name();
            if name.namespace() != Some(SVG_NS) {
                return;
            }
            let local = name.name();
            if UNWRAPPED_ELEMENTS.contains(&local) {
                node.children().for_each(|child| write_node(child, out));
                return;
            }
            if !ALLOWED_ELEMENTS.contains(&local) {
                return;
            }
            out.push('<');
            out.push_str(local);
            if local == "svg" && node.parent_element().is_none() {
                let _ = write!(out, " xmlns=\"{SVG_NS}\"");
            }
            for attr in node.attributes() {
                let key = attr.name();
                let allowed = match attr.namespace() {
                    None => ALLOWED_ATTRIBUTES.contains(&key),
                    Some(XLINK_NS) => key == "href",
                    Some(_) => false,
                };
                if !allowed {
                    continue;
                }
                let value = attr.value();
                let ok = if key == "href" {
                    safe_href(value)
                } else {
                    safe_value(value)
                };
                if ok {
                    out.push(' ');
                    out.push_str(key);
                    out.push_str("=\"");
                    escape(value, out);
                    out.push('"');
                }
            }
            out.push('>');
            node.children().for_each(|child| write_node(child, out));
            out.push_str("</");
            out.push_str(local);
            out.push('>');
        }
        // Commentaires, instructions de traitement, racine : rien.
        _ => {}
    }
}

/// SVG réécrit selon la liste blanche, ou `None` si l'analyseur le refuse ou si la
/// racine n'est pas un `<svg>` SVG.
pub fn sanitize_svg(text: &str) -> Option<String> {
    let options = ParsingOptions {
        allow_dtd: false,
        ..ParsingOptions::default()
    };
    let doc = Document::parse_with_options(text, options).ok()?;
    let root = doc.root_element();
    if root.tag_name().namespace() != Some(SVG_NS) || root.tag_name().name() != "svg" {
        return None;
    }
    let mut out = String::with_capacity(text.len());
    write_node(root, &mut out);
    Some(out)
}

/// SVG vide qui remplace un SVG refusé par l'analyseur.
const EMPTY_SVG: &str = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"1\" height=\"1\"></svg>";

/// La page `page` (produite par `pmd-layout`, `svg.rs`), avec chaque image SVG
/// imbriquée (`href="data:image/svg+xml;base64,…"`) remplacée par sa version
/// nettoyée. Les images PNG et JPEG, inertes, ne changent pas.
pub fn sanitize_page(page: &str) -> String {
    let marker = format!("href=\"{DATA_SVG}");
    let mut out = String::with_capacity(page.len());
    let mut rest = page;
    while let Some(at) = rest.find(&marker) {
        let start = at + marker.len();
        let Some(len) = rest[start..].find('"') else {
            break;
        };
        out.push_str(&rest[..start]);
        let cleaned = base64_decode(&rest[start..start + len])
            .and_then(|bytes| String::from_utf8(bytes).ok())
            .and_then(|svg| sanitize_svg(&svg))
            .unwrap_or_else(|| EMPTY_SVG.to_string());
        out.push_str(&base64_encode(cleaned.as_bytes()));
        rest = &rest[start + len..];
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_aller_retour() {
        for bytes in [&b""[..], b"a", b"ab", b"abc", b"abcd", &[0, 255, 128, 7]] {
            assert_eq!(base64_decode(&base64_encode(bytes)).unwrap(), bytes);
        }
        assert_eq!(base64_encode(b"Ma"), "TWE=");
        assert_eq!(base64_decode("TWE"), Some(b"Ma".to_vec()));
        assert_eq!(base64_decode("T!=="), None);
    }

    #[test]
    fn un_dessin_ordinaire_est_garde() {
        let svg = r##"<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20"><defs><linearGradient id="g"><stop offset="0" stop-color="#c00"/></linearGradient></defs><rect width="40" height="20" fill="url(#g)"/><text x="2" y="15" font-size="10">A &amp; B</text></svg>"##;
        let out = sanitize_svg(svg).unwrap();
        assert!(
            out.contains(r#"<rect width="40" height="20" fill="url(#g)">"#),
            "{out}"
        );
        assert!(out.contains("A &amp; B"), "{out}");
        assert!(out.contains(r#"viewBox="0 0 40 20""#));
    }

    #[test]
    fn le_contenu_actif_disparait() {
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="4" height="4" onload="x()"><script>alert(1)</script><style>@import url(http://h/s.css);</style><foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" src="http://h/i"/></foreignObject><a xlink:href="javascript:x()"><rect width="4" height="4" onclick="x()" style="fill:url(http://h/f)"/></a><image href="http://h/i.png"/><image href="file:///etc/passwd"/><use href="http://h/u.svg#a"/><set attributeName="href" to="javascript:x()"/><animate attributeName="x"/></svg>"#;
        let out = sanitize_svg(svg).unwrap().to_ascii_lowercase();
        for bad in [
            "script",
            "onload",
            "onclick",
            "@import",
            "foreignobject",
            "iframe",
            "javascript",
            "http://h",
            "file:",
            "<set",
            "<animate",
            "<a ",
            "style=",
        ] {
            assert!(!out.contains(bad), "{bad} reste : {out}");
        }
        // Le dessin dans le lien reste, sans le lien.
        assert!(out.contains("<rect width=\"4\" height=\"4\">"), "{out}");
    }

    #[test]
    fn dtd_et_entites_refusees() {
        let svg = r#"<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;">]><svg xmlns="http://www.w3.org/2000/svg">&b;</svg>"#;
        assert_eq!(sanitize_svg(svg), None);
        assert_eq!(sanitize_svg("<svg>pas d'espace de noms</svg>"), None);
        assert_eq!(
            sanitize_svg("<html xmlns=\"http://www.w3.org/2000/svg\"/>"),
            None
        );
        assert_eq!(sanitize_svg("<svg"), None);
    }

    #[test]
    fn page_les_svg_imbriques_sont_reecrits_les_autres_images_gardees() {
        let trap = r#"<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><script>x()</script><rect width="4" height="4"/></svg>"#;
        let page = format!(
            "<svg>\n<image href=\"{DATA_SVG}{}\"/>\n<image href=\"data:image/png;base64,iVBORw0K\"/>\n<image href=\"{DATA_SVG}!!\"/>\n</svg>\n",
            base64_encode(trap.as_bytes())
        );
        let out = sanitize_page(&page);
        assert!(out.contains("<image href=\"data:image/png;base64,iVBORw0K\"/>"));
        let svgs: Vec<String> = out
            .split(&format!("href=\"{DATA_SVG}"))
            .skip(1)
            .map(|s| String::from_utf8(base64_decode(&s[..s.find('"').unwrap()]).unwrap()).unwrap())
            .collect();
        assert_eq!(svgs.len(), 2);
        assert!(!svgs[0].contains("script") && svgs[0].contains("<rect"));
        assert_eq!(svgs[1], EMPTY_SVG);
    }
}
