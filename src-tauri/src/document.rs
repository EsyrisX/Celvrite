//! Conversion octets <-> texte, sans aucune E/S.
//!
//! Choix : l'éditeur travaille toujours avec des fins de ligne `\n` (c'est ce que
//! CodeMirror produit). On mémorise donc à l'ouverture le style d'origine (LF ou
//! CRLF) et la présence éventuelle d'un BOM UTF-8, puis on les restitue à
//! l'enregistrement : un fichier rouvert et réenregistré sans modification reste
//! identique octet pour octet (sauf fichier aux fins de ligne mélangées, voir
//! [`detect_line_ending`]).

use serde::{Deserialize, Serialize};

/// Marque d'ordre des octets UTF-8 (ajoutée par certains éditeurs Windows).
const UTF8_BOM: &[u8] = &[0xEF, 0xBB, 0xBF];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LineEnding {
    Lf,
    Crlf,
}

impl LineEnding {
    fn as_str(self) -> &'static str {
        match self {
            Self::Lf => "\n",
            Self::Crlf => "\r\n",
        }
    }
}

/// Texte décodé, prêt pour l'éditeur.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DecodedText {
    /// Contenu avec des fins de ligne normalisées en `\n`.
    pub content: String,
    pub line_ending: LineEnding,
    pub has_bom: bool,
    /// Le fichier mélangeait LF et CRLF (4.8) : il sera uniformisé au style
    /// majoritaire au prochain enregistrement.
    pub mixed_line_endings: bool,
    /// Le fichier contenait des `\r` isolés (ancien format Mac) : convertis en LF
    /// au prochain enregistrement (4.8, signalé dans la barre d'état).
    pub lone_cr: bool,
}

/// Fins de ligne présentes dans le texte (un seul parcours).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct LineEndingStats {
    pub crlf: usize,
    pub bare_lf: usize,
    pub lone_cr: usize,
}

pub fn line_ending_stats(text: &str) -> LineEndingStats {
    let mut stats = LineEndingStats::default();
    let mut bytes = text.as_bytes().iter().peekable();
    while let Some(&b) = bytes.next() {
        match b {
            b'\r' if bytes.peek() == Some(&&b'\n') => {
                bytes.next();
                stats.crlf += 1;
            }
            b'\r' => stats.lone_cr += 1,
            b'\n' => stats.bare_lf += 1,
            _ => {}
        }
    }
    stats
}

/// Erreur de décodage : le fichier n'est pas de l'UTF-8 valide.
#[derive(Debug, PartialEq, Eq)]
pub struct NotUtf8;

/// Détecte le style de fin de ligne dominant.
///
/// Un fichier peut mélanger les deux styles ; on choisit le majoritaire, ce qui
/// uniformise le fichier au prochain enregistrement. En cas d'égalité ou en
/// l'absence de saut de ligne, on choisit LF (convention la plus courante en Markdown).
pub fn detect_line_ending(text: &str) -> LineEnding {
    let crlf = text.matches("\r\n").count();
    let lf_total = text.matches('\n').count();
    let bare_lf = lf_total - crlf;
    if crlf > bare_lf {
        LineEnding::Crlf
    } else {
        LineEnding::Lf
    }
}

/// Remplace `\r\n` et les `\r` isolés (ancien format Mac) par `\n`.
///
/// Limite assumée : un fichier qui utilise des `\r` isolés comme fins de ligne (Mac OS
/// classique, avant 2001) n'est pas restitué tel quel. [`detect_line_ending`] ne
/// connaît que LF et CRLF : ces `\r` deviennent donc des LF au **premier
/// enregistrement**. Le contenu textuel est intact ; seules les fins de ligne changent.
pub fn normalize_newlines(text: &str) -> String {
    if !text.contains('\r') {
        // Cas le plus fréquent : aucune allocation de travail supplémentaire.
        return text.to_owned();
    }
    text.replace("\r\n", "\n").replace('\r', "\n")
}

/// Décode le contenu brut d'un fichier.
pub fn decode(bytes: &[u8]) -> Result<DecodedText, NotUtf8> {
    let (has_bom, body) = match bytes.strip_prefix(UTF8_BOM) {
        Some(rest) => (true, rest),
        None => (false, bytes),
    };
    let text = std::str::from_utf8(body).map_err(|_| NotUtf8)?;
    let stats = line_ending_stats(text);
    Ok(DecodedText {
        line_ending: detect_line_ending(text),
        content: normalize_newlines(text),
        has_bom,
        mixed_line_endings: stats.crlf > 0 && stats.bare_lf > 0,
        lone_cr: stats.lone_cr > 0,
    })
}

/// Encode le texte de l'éditeur pour l'écriture sur disque.
pub fn encode(content: &str, line_ending: LineEnding, has_bom: bool) -> Vec<u8> {
    // Par sécurité, on renormalise : le front est censé envoyer du `\n` uniquement.
    let normalized = normalize_newlines(content);
    let text = match line_ending {
        LineEnding::Lf => normalized,
        LineEnding::Crlf => normalized.replace('\n', line_ending.as_str()),
    };
    let mut out = Vec::with_capacity(text.len() + if has_bom { 3 } else { 0 });
    if has_bom {
        out.extend_from_slice(UTF8_BOM);
    }
    out.extend_from_slice(text.as_bytes());
    out
}

/// Empreinte du contenu exact d'un fichier (6.7, 6.8) : SHA-256 des octets.
///
/// Sert à reconnaître « le fichier est-il encore celui que MarkLite a lu ou écrit ? »
/// sans se fier à la date de modification (imprécise, et changée par une simple
/// copie). SHA-256 plutôt qu'un hachage rapide de la bibliothèque standard : il est
/// stable d'une version de Rust à l'autre, ce qui compte pour les copies de
/// récupération (6.8), relues après un redémarrage.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Fingerprint([u8; 32]);

impl Fingerprint {
    /// Empreinte d'un contenu complet.
    pub fn of(bytes: &[u8]) -> Self {
        use sha2::{Digest, Sha256};
        Self(Sha256::digest(bytes).into())
    }

    /// Forme texte (64 chiffres hexadécimaux), transmise au front et écrite dans
    /// les copies de récupération. Ne révèle rien du contenu.
    pub fn to_hex(self) -> String {
        use std::fmt::Write;
        self.0.iter().fold(String::with_capacity(64), |mut out, b| {
            let _ = write!(out, "{b:02x}");
            out
        })
    }

    /// Relit la forme texte ; `None` si elle est invalide.
    pub fn from_hex(text: &str) -> Option<Self> {
        if text.len() != 64 || !text.is_ascii() {
            return None;
        }
        let mut bytes = [0u8; 32];
        for (i, byte) in bytes.iter_mut().enumerate() {
            *byte = u8::from_str_radix(&text[i * 2..i * 2 + 2], 16).ok()?;
        }
        Some(Self(bytes))
    }
}

/// Calcul d'empreinte au fil de la lecture (fichiers volumineux : pas de copie
/// complète en mémoire pour une simple comparaison).
#[derive(Default)]
pub struct FingerprintBuilder(sha2::Sha256);

impl FingerprintBuilder {
    pub fn update(&mut self, chunk: &[u8]) {
        use sha2::Digest;
        self.0.update(chunk);
    }

    pub fn finish(self) -> Fingerprint {
        use sha2::Digest;
        Fingerprint(self.0.finalize().into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fingerprint_depends_on_every_byte_and_round_trips_as_hex() {
        let a = Fingerprint::of(b"# Titre\n");
        assert_eq!(a, Fingerprint::of(b"# Titre\n"));
        assert_ne!(a, Fingerprint::of(b"# Titre\r\n"));
        assert_ne!(a, Fingerprint::of(b"\xEF\xBB\xBF# Titre\n"));
        let mut builder = FingerprintBuilder::default();
        builder.update(b"# Ti");
        builder.update(b"tre\n");
        assert_eq!(builder.finish(), a);
        // Valeur de référence SHA-256 (stable d'une version à l'autre).
        assert_eq!(
            Fingerprint::of(b"").to_hex(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(Fingerprint::from_hex(&a.to_hex()), Some(a));
        assert_eq!(Fingerprint::from_hex("zz"), None);
        assert_eq!(Fingerprint::from_hex(&"é".repeat(32)), None);
    }

    #[test]
    fn detects_lf_and_crlf() {
        assert_eq!(detect_line_ending("a\nb\n"), LineEnding::Lf);
        assert_eq!(detect_line_ending("a\r\nb\r\n"), LineEnding::Crlf);
        assert_eq!(detect_line_ending("sans saut"), LineEnding::Lf);
        // Majoritaire : 2 CRLF contre 1 LF.
        assert_eq!(detect_line_ending("a\r\nb\r\nc\n"), LineEnding::Crlf);
    }

    #[test]
    fn normalizes_all_newline_styles() {
        assert_eq!(normalize_newlines("a\r\nb\rc\nd"), "a\nb\nc\nd");
    }

    #[test]
    fn mixed_line_endings_and_lone_cr_are_reported() {
        let d = decode(b"a\r\nb\nc\r\n").unwrap();
        assert!(d.mixed_line_endings);
        assert!(!d.lone_cr);
        assert_eq!(d.line_ending, LineEnding::Crlf);

        let d = decode(b"a\rb\rc\n").unwrap();
        assert!(d.lone_cr);
        assert!(!d.mixed_line_endings);

        for clean in [&b"a\nb\n"[..], b"a\r\nb\r\n", b"", b"sans fin"] {
            let d = decode(clean).unwrap();
            assert!(!d.mixed_line_endings && !d.lone_cr, "{clean:?}");
        }
        assert_eq!(
            line_ending_stats("x\r\n\r\r\n\n"),
            LineEndingStats {
                crlf: 2,
                bare_lf: 1,
                lone_cr: 1
            }
        );
    }

    #[test]
    fn lone_cr_file_becomes_lf_on_save() {
        // Comportement documenté (voir `normalize_newlines`) : CR isolés -> LF.
        let d = decode(b"a\rb\r").unwrap();
        assert_eq!(d.content, "a\nb\n");
        assert_eq!(d.line_ending, LineEnding::Lf);
        assert_eq!(encode(&d.content, d.line_ending, d.has_bom), b"a\nb\n");
    }

    #[test]
    fn crlf_file_over_limit_on_disk_is_shorter_once_decoded() {
        // H2 : le seuil du mode formaté (TS) porte sur le texte décodé. Un fichier
        // CRLF de plus de 102 400 octets peut donner moins de 102 400 caractères.
        let line = "Une ligne de texte pour remplir le fichier de test.\r\n";
        let bytes = line.repeat(1937).into_bytes();
        assert!(bytes.len() > 102_400);
        let decoded = decode(&bytes).expect("UTF-8");
        assert!(decoded.content.chars().count() <= 102_400);
        assert!(!decoded.content.contains('\r'));
    }

    #[test]
    fn decodes_bom_and_crlf() {
        let bytes = b"\xEF\xBB\xBF# Titre\r\n\r\nTexte\r\n";
        let decoded = decode(bytes).unwrap();
        assert!(decoded.has_bom);
        assert_eq!(decoded.line_ending, LineEnding::Crlf);
        assert_eq!(decoded.content, "# Titre\n\nTexte\n");
    }

    #[test]
    fn rejects_invalid_utf8() {
        // 0xE9 seul = "é" en Latin-1, invalide en UTF-8.
        assert_eq!(decode(b"caf\xE9"), Err(NotUtf8));
    }

    #[test]
    fn round_trip_is_byte_identical() {
        let samples: [&[u8]; 4] = [
            b"# Titre\n\n- a\n- b\n",
            b"# Titre\r\n\r\n- a\r\n",
            b"\xEF\xBB\xBFaccents : \xC3\xA9\xC3\xA0\r\n",
            b"",
        ];
        for original in samples {
            let d = decode(original).unwrap();
            assert_eq!(encode(&d.content, d.line_ending, d.has_bom), original);
        }
    }

    #[test]
    fn encode_converts_to_crlf() {
        assert_eq!(encode("a\nb", LineEnding::Crlf, false), b"a\r\nb");
    }
}
