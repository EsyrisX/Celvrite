//! 0.4.0 (C2) : fichiers PMD ouverts pour être lus et modifiés. Logique pure, sans
//! aucune E/S (comme `document.rs`) : les commandes de l'étape 3 lisent les octets,
//! appellent ces fonctions, puis écrivent par `fs_ops::write_atomic`.
//!
//! Décisions d'EsyrisX du 24/12/2026 (ROADMAP, « 0.4.0 ») et étude
//! `docs/PMD-EDITION-ETUDE.md` :
//!
//! - **Découpe D3** : on coupe nous-mêmes le fichier en trois suites d'octets (tête,
//!   corps, queue), et `pmd-parser` vérifie. Le lecteur donne des contenus de
//!   sections, pas leurs octets (`%PMD:body\n%PMD:end\n` et `%PMD:body\n\n%PMD:end\n`
//!   ont le même contenu vide) : reconstruire le fichier à partir de lui ne redonnerait
//!   pas toujours les mêmes octets.
//! - **Seul le corps change** ; une section `layout` est réenregistrée par
//!   `pmd-layout` quand le corps change (sinon le fichier serait périmé,
//!   `stale-layout`, LAYOUT.md 10.3).
//! - **Lecture seule** pour un fichier avec `comments` (leurs `at` sont des numéros de
//!   ligne du corps) ou `signature` (une modification la rendrait fausse).
//! - **Refus** : pas du PMD, BOM, retour chariot, autre version, enveloppe illisible,
//!   non UTF-8. Un fichier découpable mais non valide s'ouvre avec ses erreurs ; il ne
//!   s'enregistre en PMD qu'une fois valide.
//! - **Aperçu** : pages en SVG, exactement comme `pmd svg` (mêmes fonctions de
//!   `pmd-layout`, même ordre de vérifications).
//!
//! Numéros de ligne : `pmd-parser` compte les lignes du fichier ; l'éditeur ne montre
//! que le corps. Chaque problème porte les deux (`file_line`, `body_line`), le second
//! absent quand le problème est hors du corps (métadonnées, assets, commentaires...).

// Branché aux commandes à l'étape 3 de la 0.4.0 ; d'ici là, seuls les tests l'appellent.
#![cfg_attr(not(test), allow(dead_code))]

use pmd_parser::Document;

const MAGIC: &str = "%PMD-";
const MARKER: &str = "%PMD:";

/// Seule version lue (celle de `pmd-parser` à `d2d8b89`).
const SUPPORTED_VERSION: &str = "0.1";

/// Codes de `pmd-parser` qui disent que l'enveloppe elle-même ne se lit pas : le
/// fichier est refusé (décision 6). Les autres erreurs de lecture (corps, métadonnées,
/// assets...) laissent le fichier découpable : il s'ouvre avec ses erreurs.
const ENVELOPE_CODES: &[&str] = &[
    "bad-header",
    "unsupported-version",
    "carriage-return",
    "section-order",
    "unknown-section",
    "bad-marker",
    "missing-end",
    "bad-end",
    "trailing-data",
];

/// Un problème du fichier : erreur de `pmd-parser` ou de `pmd-layout`, ou de la
/// découpe. `code` est celui de l'outil de référence (`unknown-id`, `missing-glyph`...)
/// ou, pour ce module, `marker-line`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Problem {
    pub code: &'static str,
    /// Message de l'outil, en anglais ; le front construit le texte affiché (comme
    /// pour `AppError`), avec ce message en détail.
    pub message: String,
    /// Ligne dans le fichier (1 = première), 0 si l'outil n'en donne pas.
    pub file_line: usize,
    /// Ligne dans le corps, celle que montre l'éditeur (1 = première ligne du corps).
    pub body_line: Option<usize>,
}

/// Les trois parties d'un fichier, en octets bruts (UTF-8 vérifié).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Parts {
    /// Du début jusqu'à la ligne `%PMD:body` comprise (finit par `\n`).
    pub head: String,
    /// De la ligne suivante jusqu'au début du marqueur suivant : vide, ou fini par `\n`.
    pub body: String,
    /// Du marqueur qui suit le corps jusqu'à la fin (finit par `%PMD:end\n`).
    pub tail: String,
}

impl Parts {
    /// Ligne du fichier où commence le corps (comme `Document::body_line(1)`).
    pub fn body_first_line(&self) -> usize {
        self.head.matches('\n').count() + 1
    }

    /// Nombre de lignes du corps.
    fn body_line_count(&self) -> usize {
        self.body.matches('\n').count()
            + usize::from(!self.body.is_empty() && !self.body.ends_with('\n'))
    }

    /// Ligne du corps qui correspond à une ligne du fichier, si elle est dans le corps.
    pub fn body_line(&self, file_line: usize) -> Option<usize> {
        let first = self.body_first_line();
        let line = file_line.checked_sub(first)? + 1;
        (line <= self.body_line_count()).then_some(line)
    }

    /// Ligne du fichier qui correspond à une ligne du corps.
    pub fn file_line(&self, body_line: usize) -> usize {
        self.body_first_line() + body_line - 1
    }

    fn problem(&self, error: &pmd_parser::Error) -> Problem {
        Problem {
            code: error.code,
            message: error.message.clone(),
            file_line: error.line,
            body_line: self.body_line(error.line),
        }
    }
}

/// Début de la ligne de marqueur suivante à partir de `from` (qui est un début de
/// ligne), comme `Sections::next` de `pmd-parser` (`container.rs`).
fn next_marker(src: &str, from: usize) -> Option<usize> {
    if src[from..].starts_with(MARKER) {
        return Some(from);
    }
    src[from..].find("\n%PMD:").map(|i| from + i + 1)
}

/// Fin de la ligne qui commence à `from` (position après son `\n`), s'il y en a un.
fn line_end(src: &str, from: usize) -> Option<usize> {
    src[from..].find('\n').map(|i| from + i + 1)
}

fn envelope_problem(code: &'static str, message: &str, file_line: usize) -> Problem {
    Problem {
        code,
        message: message.to_string(),
        file_line,
        body_line: None,
    }
}

/// Découpe D1 : tête, corps, queue. Ne regarde que l'en-tête et les deux premiers
/// marqueurs (`%PMD:meta`, `%PMD:body`), puis le marqueur qui suit le corps ; le reste
/// est vérifié par `pmd-parser`.
pub fn split(src: &str) -> Result<Parts, Problem> {
    let header_end = line_end(src, 0)
        .filter(|_| src.starts_with(MAGIC))
        .ok_or_else(|| envelope_problem("bad-header", "no `%PMD-<major>.<minor>` line", 1))?;
    // Ligne 2 : `%PMD:meta`, sans argument.
    let meta_end = line_end(src, header_end)
        .filter(|&end| &src[header_end..end] == "%PMD:meta\n")
        .ok_or_else(|| {
            envelope_problem("section-order", "expected `%PMD:meta` after the header", 2)
        })?;
    let body_marker = next_marker(src, meta_end)
        .ok_or_else(|| envelope_problem("missing-end", "no `%PMD:body` line", 2))?;
    let body_start = line_end(src, body_marker)
        .filter(|&end| &src[body_marker..end] == "%PMD:body\n")
        .ok_or_else(|| {
            let line = src[..body_marker].matches('\n').count() + 1;
            envelope_problem("section-order", "expected `%PMD:body` after the meta", line)
        })?;
    let tail_start = next_marker(src, body_start).ok_or_else(|| {
        let line = src.matches('\n').count().max(1);
        envelope_problem("missing-end", "no marker after the body", line)
    })?;
    Ok(Parts {
        head: src[..body_start].to_string(),
        body: src[body_start..tail_start].to_string(),
        tail: src[tail_start..].to_string(),
    })
}

/// Corps tel qu'il sera écrit : un `\n` final est ajouté à un corps non vide qui n'en a
/// pas (sinon le marqueur suivant se collerait à sa dernière ligne). Un corps lu par
/// [`split`] n'est jamais changé.
fn written_body(body: &str) -> String {
    if body.is_empty() || body.ends_with('\n') {
        body.to_string()
    } else {
        format!("{body}\n")
    }
}

/// Fichier assemblé : tête, corps (avec son `\n` final), queue.
pub fn assemble(head: &str, body: &str, tail: &str) -> String {
    let body = written_body(body);
    let mut out = String::with_capacity(head.len() + body.len() + tail.len());
    out.push_str(head);
    out.push_str(&body);
    out.push_str(tail);
    out
}

/// Première ligne du corps qui commence par `%PMD:` (elle deviendrait un marqueur de
/// section, SPEC.md 2), en numéro de ligne du corps.
pub fn marker_line(body: &str) -> Option<usize> {
    body.split('\n')
        .position(|line| line.starts_with(MARKER))
        .map(|i| i + 1)
}

/// Invariant d'enveloppe : redécouper le fichier assemblé redonne exactement la même
/// tête et la même queue.
pub fn envelope_kept(parts: &Parts, assembled: &str) -> bool {
    split(assembled).is_ok_and(|again| again.head == parts.head && again.tail == parts.tail)
}

/// Pourquoi un fichier s'ouvre en lecture seule (décision 4).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReadOnly {
    /// Section `comments` : ses `at` désignent des lignes du corps.
    Comments,
    /// Section `signature` : elle couvre les octets du fichier.
    Signature,
}

/// Refus à l'ouverture (décision 6).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Refusal {
    NotUtf8,
    /// Ne commence pas par `%PMD-` (par exemple un document PageMaker, SPEC.md 6).
    NotPmd,
    /// Marque d'ordre des octets UTF-8 au début (SPEC.md 1).
    Bom,
    /// Retour chariot (SPEC.md 1), à cette ligne du fichier.
    CarriageReturn {
        file_line: usize,
    },
    /// Version autre que 0.1 (`0.2`, `1.0`...).
    UnsupportedVersion {
        version: String,
    },
    /// Enveloppe illisible : erreur de structure (section absente, désordonnée,
    /// inconnue, `%PMD:end` manquant ou suivi de données...).
    Envelope(Problem),
}

/// Fichier ouvert : ses parties, et ce qu'on sait de lui.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Opened {
    pub parts: Parts,
    /// Vide : modifiable. Sinon, raisons de la lecture seule.
    pub read_only: Vec<ReadOnly>,
    /// Erreurs de `pmd-parser` et de `pmd-layout` (vide : fichier valide).
    pub problems: Vec<Problem>,
    /// Avertissements de `pmd-layout` (une ligne plus large que son bloc...).
    pub warnings: Vec<Problem>,
    /// Le fichier a une section `layout`.
    pub has_layout: bool,
}

impl Opened {
    pub fn is_valid(&self) -> bool {
        self.problems.is_empty()
    }

    pub fn is_editable(&self) -> bool {
        self.read_only.is_empty()
    }
}

/// Ce que donne l'examen d'un texte déjà découpé.
struct Examined {
    read_only: Vec<ReadOnly>,
    problems: Vec<Problem>,
    warnings: Vec<Problem>,
    has_layout: bool,
}

/// Examine un fichier découpé : lecture, validité (`check`), puis mise en page
/// (caractères absents des polices, `missing-glyph`, et section `layout` périmée,
/// `stale-layout`), dans l'ordre de `pmd check`. Une erreur de structure de
/// l'enveloppe est un refus.
fn examine(src: &str, parts: &Parts) -> Result<Examined, Refusal> {
    let doc = match pmd_parser::parse(src) {
        Ok(doc) => doc,
        Err(error) if ENVELOPE_CODES.contains(&error.code) => {
            return Err(Refusal::Envelope(parts.problem(&error)));
        }
        Err(error) => {
            return Ok(Examined {
                read_only: Vec::new(),
                problems: vec![parts.problem(&error)],
                warnings: Vec::new(),
                has_layout: false,
            });
        }
    };
    let mut examined = Examined {
        read_only: read_only_reasons(&doc),
        problems: pmd_parser::check(&doc)
            .iter()
            .map(|e| parts.problem(e))
            .collect(),
        warnings: Vec::new(),
        has_layout: doc.layout.is_some(),
    };
    // Comme `pmd check` : la mise en page n'est faite que pour un fichier valide.
    if examined.problems.is_empty() {
        match pmd_layout::layout(&doc) {
            Ok(layout) => {
                examined.warnings = layout.warnings.iter().map(|e| parts.problem(e)).collect();
                if let Some(Err(error)) = doc.layout.as_ref().map(|s| layout.confirm(s)) {
                    examined.problems.push(parts.problem(&error));
                }
            }
            Err(error) => examined.problems.push(parts.problem(&error)),
        }
    }
    Ok(examined)
}

fn read_only_reasons(doc: &Document<'_>) -> Vec<ReadOnly> {
    let mut reasons = Vec::new();
    if doc.comments.is_some() {
        reasons.push(ReadOnly::Comments);
    }
    if doc.signature.is_some() {
        reasons.push(ReadOnly::Signature);
    }
    reasons
}

/// Version de la première ligne (`0.1` pour `%PMD-0.1`), si elle a la forme
/// `<chiffres>.<chiffres>`.
fn header_version(src: &str) -> Option<&str> {
    let line = src.strip_prefix(MAGIC)?.split('\n').next()?;
    let (major, minor) = line.split_once('.')?;
    let digits = |p: &str| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit());
    (digits(major) && digits(minor)).then_some(line)
}

/// Classement à l'ouverture (décisions 4 et 6) : refus, ou fichier ouvert (modifiable
/// ou en lecture seule, valide ou avec ses erreurs).
pub fn open(bytes: &[u8]) -> Result<Opened, Refusal> {
    let src = std::str::from_utf8(bytes).map_err(|_| Refusal::NotUtf8)?;
    if let Some(rest) = src.strip_prefix('\u{feff}') {
        return Err(if rest.starts_with(MAGIC) {
            Refusal::Bom
        } else {
            Refusal::NotPmd
        });
    }
    if !src.starts_with(MAGIC) {
        return Err(Refusal::NotPmd);
    }
    // Version avant le retour chariot : `%PMD-0.1\r\n` est un fichier 0.1 en CRLF.
    let header = src.split('\n').next().unwrap_or_default();
    match header_version(header.trim_end_matches('\r')) {
        Some(SUPPORTED_VERSION) => {}
        Some(version) => {
            return Err(Refusal::UnsupportedVersion {
                version: version.to_string(),
            });
        }
        None => {
            return Err(Refusal::Envelope(envelope_problem(
                "bad-header",
                "the first line is not `%PMD-<major>.<minor>`",
                1,
            )));
        }
    }
    if let Some(i) = src.find('\r') {
        return Err(Refusal::CarriageReturn {
            file_line: src[..i].matches('\n').count() + 1,
        });
    }
    let parts = split(src).map_err(Refusal::Envelope)?;
    let examined = examine(src, &parts)?;
    Ok(Opened {
        parts,
        read_only: examined.read_only,
        problems: examined.problems,
        warnings: examined.warnings,
        has_layout: examined.has_layout,
    })
}

/// Refus à l'enregistrement en PMD : rien n'est écrit, et le document reste modifié
/// (règles 1 et 5).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SaveRefusal {
    /// Fichier en lecture seule (décision 4).
    ReadOnly(Vec<ReadOnly>),
    /// Une ligne du corps commence par `%PMD:` (décision 7) : à écrire `\%PMD:`.
    MarkerLine { body_line: usize },
    /// Le fichier assemblé ne serait pas valide, ou pas mis en page (décision 6).
    Invalid(Vec<Problem>),
    /// La section `layout` n'a pas pu être réenregistrée (décision 3).
    LayoutNotRecorded(Problem),
}

/// Ce qu'il faut écrire.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Prepared {
    pub content: String,
    /// La section `layout` a été réenregistrée.
    pub layout_recorded: bool,
}

/// Vérification avant l'écriture : le fichier `opened` avec `body` pour corps.
///
/// Sans modification d'un fichier valide, ce sont les octets lus (règle 3). Sinon :
/// ligne `%PMD:`, invariant d'enveloppe, `parse`, `check`, mise en page, puis
/// réenregistrement de `layout` s'il y en a une, vérifié à son tour.
pub fn prepare_save(opened: &Opened, body: &str) -> Result<Prepared, SaveRefusal> {
    if !opened.is_editable() {
        return Err(SaveRefusal::ReadOnly(opened.read_only.clone()));
    }
    let parts = &opened.parts;
    let body = written_body(body);
    let assembled = assemble(&parts.head, &body, &parts.tail);
    if body == parts.body && opened.is_valid() {
        return Ok(Prepared {
            content: assembled,
            layout_recorded: false,
        });
    }
    if let Some(body_line) = marker_line(&body) {
        return Err(SaveRefusal::MarkerLine { body_line });
    }
    // Garde-fou : sans ligne `%PMD:` dans le corps, l'enveloppe est toujours gardée.
    let new_parts = Parts {
        head: parts.head.clone(),
        body: body.clone(),
        tail: parts.tail.clone(),
    };
    if !envelope_kept(parts, &assembled) {
        return Err(SaveRefusal::Invalid(vec![envelope_problem(
            "marker-line",
            "the body changes the sections of the file",
            0,
        )]));
    }
    let doc = pmd_parser::parse(&assembled)
        .map_err(|e| SaveRefusal::Invalid(vec![new_parts.problem(&e)]))?;
    let problems: Vec<Problem> = pmd_parser::check(&doc)
        .iter()
        .map(|e| new_parts.problem(e))
        .collect();
    if !problems.is_empty() {
        return Err(SaveRefusal::Invalid(problems));
    }
    let layout =
        pmd_layout::layout(&doc).map_err(|e| SaveRefusal::Invalid(vec![new_parts.problem(&e)]))?;
    if doc.layout.is_none() {
        return Ok(Prepared {
            content: assembled,
            layout_recorded: false,
        });
    }
    let recorded = record_layout(&assembled, &layout.record(), &new_parts)?;
    Ok(Prepared {
        content: recorded,
        layout_recorded: true,
    })
}

/// Réenregistre la section `layout` (comme `pmd record`) et vérifie le résultat :
/// même tête, même corps, fichier valide, section confirmée par une nouvelle mise en
/// page.
fn record_layout(assembled: &str, record: &str, parts: &Parts) -> Result<String, SaveRefusal> {
    let not_recorded = |problem: Problem| SaveRefusal::LayoutNotRecorded(problem);
    let recorded = pmd_parser::with_layout(assembled, Some(record))
        .map_err(|e| not_recorded(parts.problem(&e)))?;
    let again = split(&recorded).map_err(not_recorded)?;
    if again.head != parts.head || again.body != parts.body {
        return Err(not_recorded(envelope_problem(
            "stale-layout",
            "recording the layout changed the head or the body",
            0,
        )));
    }
    let doc = pmd_parser::parse(&recorded).map_err(|e| not_recorded(again.problem(&e)))?;
    if let Some(error) = pmd_parser::check(&doc).first() {
        return Err(not_recorded(again.problem(error)));
    }
    let section = doc.layout.as_ref().ok_or_else(|| {
        not_recorded(envelope_problem(
            "stale-layout",
            "no layout section after recording",
            0,
        ))
    })?;
    pmd_layout::layout(&doc)
        .and_then(|layout| layout.confirm(section))
        .map_err(|e| not_recorded(again.problem(&e)))?;
    Ok(recorded)
}

/// Pourquoi l'aperçu ne peut pas être fait.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PreviewError {
    Refused(Refusal),
    /// Fichier non valide : `pmd svg` n'écrit rien non plus.
    Invalid(Vec<Problem>),
    /// Mise en page impossible (`missing-glyph`, `bad-font`...).
    Layout(Problem),
    /// Section `layout` qui n'est pas la mise en page du document (`stale-layout`).
    StaleLayout(Problem),
}

/// Aperçu : les pages en SVG, avec le même résultat que `pmd svg` (outil `d2d8b89`,
/// `pmd-cli/src/main.rs`) : fichier valide exigé ; avec une section `layout`, celle-ci
/// est d'abord confirmée par une mise en page, puis peinte telle qu'enregistrée
/// (`pmd_layout::paint`) ; sans elle, mise en page (`pmd_layout::layout`).
pub fn preview(bytes: &[u8]) -> Result<Vec<String>, PreviewError> {
    let src = std::str::from_utf8(bytes).map_err(|_| PreviewError::Refused(Refusal::NotUtf8))?;
    let parts = split(src).map_err(|p| PreviewError::Refused(Refusal::Envelope(p)))?;
    let doc = pmd_parser::parse(src).map_err(|e| {
        if ENVELOPE_CODES.contains(&e.code) {
            PreviewError::Refused(Refusal::Envelope(parts.problem(&e)))
        } else {
            PreviewError::Invalid(vec![parts.problem(&e)])
        }
    })?;
    let problems: Vec<Problem> = pmd_parser::check(&doc)
        .iter()
        .map(|e| parts.problem(e))
        .collect();
    if !problems.is_empty() {
        return Err(PreviewError::Invalid(problems));
    }
    let layout = match &doc.layout {
        Some(section) => {
            pmd_layout::layout(&doc)
                .map_err(|e| PreviewError::Layout(parts.problem(&e)))?
                .confirm(section)
                .map_err(|e| PreviewError::StaleLayout(parts.problem(&e)))?;
            pmd_layout::paint(&doc)
        }
        None => pmd_layout::layout(&doc),
    }
    .map_err(|e| PreviewError::Layout(parts.problem(&e)))?;
    Ok((0..layout.pages.len())
        .map(|index| layout.page_svg(index))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    const MINIMAL: &str = "%PMD-0.1\n%PMD:meta\ntitle: T\n%PMD:body\n# T\n\nTexte.\n%PMD:end\n";
    /// Fichier exporté par Celvrite 0.3.0 : polices intégrées, mise en page possible
    /// (MINIMAL n'a pas de police : `no-font` à la mise en page).
    const EXPORTED: &str = include_str!("../../tests/fixtures/pmd/06-front-matter.pmd");

    #[test]
    fn decoupe_et_assemblage_redonnent_les_memes_octets() {
        let parts = split(MINIMAL).unwrap();
        assert_eq!(parts.head, "%PMD-0.1\n%PMD:meta\ntitle: T\n%PMD:body\n");
        assert_eq!(parts.body, "# T\n\nTexte.\n");
        assert_eq!(parts.tail, "%PMD:end\n");
        assert_eq!(assemble(&parts.head, &parts.body, &parts.tail), MINIMAL);
    }

    #[test]
    fn corps_vide_et_corps_d_une_ligne_vide_restent_distincts() {
        // Le lecteur leur donne le même contenu (vide) ; les octets diffèrent.
        for src in [
            "%PMD-0.1\n%PMD:meta\n%PMD:body\n%PMD:end\n",
            "%PMD-0.1\n%PMD:meta\n%PMD:body\n\n%PMD:end\n",
        ] {
            let parts = split(src).unwrap();
            assert_eq!(assemble(&parts.head, &parts.body, &parts.tail), src);
        }
    }

    #[test]
    fn un_saut_de_ligne_final_est_ajoute_a_un_corps_modifie_qui_n_en_a_pas() {
        let parts = split(MINIMAL).unwrap();
        let out = assemble(&parts.head, "Fin sans saut", &parts.tail);
        assert!(out.ends_with("Fin sans saut\n%PMD:end\n"));
    }

    #[test]
    fn numeros_de_ligne_du_fichier_et_du_corps() {
        let parts = split(MINIMAL).unwrap();
        assert_eq!(parts.body_first_line(), 5);
        assert_eq!(parts.body_line(4), None);
        assert_eq!(parts.body_line(5), Some(1));
        assert_eq!(parts.body_line(7), Some(3));
        assert_eq!(parts.body_line(8), None);
        assert_eq!(parts.file_line(3), 7);
        let doc = pmd_parser::parse(MINIMAL).unwrap();
        assert_eq!(doc.body_line(1), parts.body_first_line());
    }

    #[test]
    fn une_ligne_pmd_dans_le_corps_est_refusee() {
        let opened = open(EXPORTED.as_bytes()).unwrap();
        assert!(opened.is_valid(), "{:?}", opened.problems);
        let refused = prepare_save(&opened, "Texte.\n%PMD:style\np {}\n").unwrap_err();
        assert_eq!(refused, SaveRefusal::MarkerLine { body_line: 2 });
        // Échappée, elle est du texte.
        assert!(prepare_save(&opened, "Texte.\n\n\\%PMD:style\n").is_ok());
    }

    #[test]
    fn sans_modification_les_octets_lus_sont_rendus() {
        let opened = open(EXPORTED.as_bytes()).unwrap();
        let prepared = prepare_save(&opened, &opened.parts.body).unwrap();
        assert_eq!(prepared.content, EXPORTED);
        assert!(!prepared.layout_recorded);
    }

    #[test]
    fn refus_a_l_ouverture() {
        assert_eq!(open(&[0xff, 0xfe]), Err(Refusal::NotUtf8));
        assert_eq!(open(b"# Markdown\n"), Err(Refusal::NotPmd));
        let bom = format!("\u{feff}{MINIMAL}");
        assert_eq!(open(bom.as_bytes()), Err(Refusal::Bom));
        let crlf = MINIMAL.replace('\n', "\r\n");
        assert_eq!(
            open(crlf.as_bytes()),
            Err(Refusal::CarriageReturn { file_line: 1 })
        );
        let v = MINIMAL.replace("%PMD-0.1", "%PMD-1.0");
        assert_eq!(
            open(v.as_bytes()),
            Err(Refusal::UnsupportedVersion {
                version: "1.0".to_string()
            })
        );
        let unknown = MINIMAL.replace("%PMD:end", "%PMD:fonts\n%PMD:end");
        assert!(matches!(
            open(unknown.as_bytes()),
            Err(Refusal::Envelope(Problem {
                code: "unknown-section",
                ..
            }))
        ));
    }

    #[test]
    fn un_fichier_sans_police_est_valide_mais_sans_mise_en_page() {
        // SPEC.md 4 : valide ; LAYOUT.md 3.5 : aucune face, donc pas de mise en page.
        let opened = open(MINIMAL.as_bytes()).unwrap();
        assert_eq!(opened.problems.len(), 1);
        assert_eq!(opened.problems[0].code, "no-font");
        assert!(matches!(
            preview(MINIMAL.as_bytes()),
            Err(PreviewError::Layout(Problem {
                code: "no-font",
                ..
            }))
        ));
    }

    /// Décode le base64 standard (avec `=`), pour lire ce que portent les adresses
    /// `data:` des pages.
    fn base64_decode(text: &str) -> Vec<u8> {
        let value = |c: u8| match c {
            b'A'..=b'Z' => c - b'A',
            b'a'..=b'z' => c - b'a' + 26,
            b'0'..=b'9' => c - b'0' + 52,
            b'+' => 62,
            _ => 63,
        };
        let digits: Vec<u8> = text.bytes().filter(|&c| c != b'=').map(value).collect();
        let mut out = Vec::new();
        for chunk in digits.chunks(4) {
            let group = chunk
                .iter()
                .enumerate()
                .fold(0u32, |g, (i, &d)| g | u32::from(d) << (18 - 6 * i));
            for i in 0..chunk.len().saturating_sub(1) {
                out.push((group >> (16 - 8 * i)) as u8);
            }
        }
        out
    }

    /// C3 (0.4.0) : sécurité de l'aperçu. `svg-pieges.pmd` porte quatre images SVG
    /// malveillantes (`<script>`, `onload`, `<foreignObject>` avec `<iframe>`, `href`
    /// vers `http`, `https` et `file`, `@import` CSS).
    ///
    /// Constat : `pmd-layout` (`svg.rs`) recopie chaque image **telle quelle**, encodée
    /// en base64 dans `<image href="data:image/svg+xml;base64,…">`. Le balisage de la
    /// page elle-même ne contient ni script, ni attribut `on…`, ni adresse externe ;
    /// le contenu actif reste dans les adresses `data:`. L'étape 3 affiche les pages
    /// **uniquement en `<img>`** (`blob:` ou `data:`, déjà permis par la CSP) : une
    /// image SVG n'y exécute aucun script et ne charge rien (vérifié dans Chrome 158,
    /// moteur de WebView2 : ARCHITECTURE.md, « Sécurité de l'aperçu PMD »).
    #[test]
    fn apercu_des_svg_pieges_balisage_sans_contenu_actif() {
        let src = include_str!("../../tests/fixtures/pmd-edit/svg-pieges.pmd");
        let pages = preview(src.as_bytes()).unwrap();
        assert_eq!(pages.len(), 1);
        let page = &pages[0];

        // Adresses `data:` mises à part : seul le balisage de la page reste.
        let mut markup = String::new();
        let mut payloads = Vec::new();
        let mut rest = page.as_str();
        while let Some(at) = rest.find("href=\"data:") {
            let (before, after) = rest.split_at(at);
            markup.push_str(before);
            let end = after[6..].find('"').unwrap() + 6;
            let address = &after[6..end];
            assert!(
                address.starts_with("data:image/svg+xml;base64,")
                    || address.starts_with("data:image/png;base64,")
                    || address.starts_with("data:image/jpeg;base64,"),
                "{address:.40}"
            );
            payloads.push(base64_decode(address.split_once(',').unwrap().1));
            rest = &after[end..];
        }
        markup.push_str(rest);
        assert_eq!(payloads.len(), 4);

        // Balisage : éléments et adresses permis, rien d'actif.
        for tag in markup.split('<').skip(1) {
            let name: String = tag
                .trim_start_matches('/')
                .chars()
                .take_while(char::is_ascii_alphanumeric)
                .collect();
            assert!(
                ["svg", "rect", "defs", "path", "g", "use", "image"].contains(&name.as_str()),
                "élément inattendu : {name}"
            );
        }
        let lower = markup.to_ascii_lowercase();
        assert!(!lower.contains("<script"));
        assert!(!lower.contains("foreignobject"));
        assert!(!lower.contains("https:") && !lower.contains("file:"));
        // Seule adresse `http` : l'espace de noms SVG, qui ne se charge pas.
        assert_eq!(
            lower
                .replace("xmlns=\"http://www.w3.org/2000/svg\"", "")
                .find("http:"),
            None
        );
        for word in lower.split(|c: char| c.is_whitespace() || c == '<') {
            assert!(!word.starts_with("on"), "attribut d'événement : {word}");
        }
        for href in lower.split("href=\"").skip(1) {
            assert!(href.starts_with('#'), "adresse inattendue : {href:.30}");
        }

        // Ce qui reste, documenté : les images piégées sont recopiées octet pour octet.
        let carried: Vec<String> = payloads
            .iter()
            .map(|p| String::from_utf8(p.clone()).unwrap())
            .collect();
        for needle in [
            "<script>",
            "onload=",
            "<foreignObject",
            "http://127.0.0.1:47811/image.png",
            "file:///etc/passwd",
            "@import",
        ] {
            assert!(
                carried.iter().any(|svg| svg.contains(needle)),
                "{needle} n'est plus recopié : relire ARCHITECTURE.md"
            );
        }
    }

    #[test]
    fn un_fichier_non_valide_s_ouvre_avec_ses_erreurs_en_lignes_du_corps() {
        let src = MINIMAL.replace("Texte.", "Voir [ici](#nulle).");
        let opened = open(src.as_bytes()).unwrap();
        assert!(opened.is_editable() && !opened.is_valid());
        assert_eq!(opened.problems[0].code, "unknown-id");
        assert_eq!(opened.problems[0].body_line, Some(3));
        assert_eq!(opened.problems[0].file_line, 7);
    }
}
