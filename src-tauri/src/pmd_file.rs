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
    // L'en-tête d'abord, sur les octets : un fichier d'un autre format (un document
    // PageMaker est binaire) est « pas du PMD », pas « non UTF-8 ».
    const BOM: &[u8] = b"\xEF\xBB\xBF";
    match bytes.strip_prefix(BOM) {
        Some(rest) if rest.starts_with(MAGIC.as_bytes()) => return Err(Refusal::Bom),
        Some(_) => return Err(Refusal::NotPmd),
        None if !bytes.starts_with(MAGIC.as_bytes()) => return Err(Refusal::NotPmd),
        None => {}
    }
    let src = std::str::from_utf8(bytes).map_err(|_| Refusal::NotUtf8)?;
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

/// E2 (0.4.0) : ce que change l'enregistrement d'un fichier PMD en Markdown (le corps
/// seul), annoncé avant l'écriture. M1 (0.4.1) : `Directives` et `Attributes` ne sont
/// pas perdus, ils restent dans le corps comme texte sans effet (le message les
/// sépare) ; les autres sont perdus.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum MarkdownLoss {
    /// Images intégrées au fichier (`![...](asset:...)`) : leur cible n'existe plus.
    AssetImages,
    /// Directives (`::nom`, `:nom[...]`), dont les champs de formulaire.
    Directives,
    /// Attributs (`{#id .classe clé=valeur}`) des titres et des lignes de tableau.
    Attributes,
    /// Section `style` (mise en page du document).
    Style,
    /// Polices intégrées.
    Fonts,
    /// Valeurs du formulaire (section `form`).
    Form,
    /// Commentaires des lecteurs (section `comments`).
    Comments,
    /// Signature (section `signature`).
    Signature,
}

/// Pertes d'un enregistrement en Markdown du fichier `opened` avec le corps `body`
/// (celui de l'éditeur). Si le fichier assemblé n'est pas lisible par `pmd-parser`,
/// toutes les pertes possibles sont annoncées : rien n'est caché.
pub fn markdown_losses(opened: &Opened, body: &str) -> Vec<MarkdownLoss> {
    let parts = &opened.parts;
    let src = assemble(&parts.head, body, &parts.tail);
    let mut losses = Vec::new();
    let Ok(doc) = pmd_parser::parse(&src) else {
        // Corps illisible (une ligne `%PMD:` par exemple) : on ne sait pas ce qu'il
        // contient ; on annonce tout ce qu'un fichier PMD peut perdre.
        return vec![
            MarkdownLoss::AssetImages,
            MarkdownLoss::Directives,
            MarkdownLoss::Attributes,
            MarkdownLoss::Style,
            MarkdownLoss::Fonts,
            MarkdownLoss::Form,
            MarkdownLoss::Comments,
            MarkdownLoss::Signature,
        ];
    };
    let mut found = BodyFeatures::default();
    found.blocks(&doc.body);
    if found.asset_images {
        losses.push(MarkdownLoss::AssetImages);
    }
    if found.directives {
        losses.push(MarkdownLoss::Directives);
    }
    if found.attributes {
        losses.push(MarkdownLoss::Attributes);
    }
    if doc.style.is_some() {
        losses.push(MarkdownLoss::Style);
    }
    if doc.assets.iter().any(|a| a.media_type.starts_with("font/")) {
        losses.push(MarkdownLoss::Fonts);
    }
    if doc.form.is_some() {
        losses.push(MarkdownLoss::Form);
    }
    if doc.comments.is_some() {
        losses.push(MarkdownLoss::Comments);
    }
    if doc.signature.is_some() {
        losses.push(MarkdownLoss::Signature);
    }
    losses
}

/// Ce que le corps contient de propre au PMD (parcours de l'arbre de `pmd-parser`).
#[derive(Default)]
struct BodyFeatures {
    asset_images: bool,
    directives: bool,
    attributes: bool,
}

impl BodyFeatures {
    fn attrs(&mut self, attrs: &pmd_parser::Attrs) {
        if attrs.id.is_some() || !attrs.classes.is_empty() || !attrs.pairs.is_empty() {
            self.attributes = true;
        }
    }

    fn blocks(&mut self, blocks: &[pmd_parser::Block]) {
        use pmd_parser::BlockKind;
        for block in blocks {
            match &block.kind {
                BlockKind::Heading { attrs, content, .. } => {
                    self.attrs(attrs);
                    self.inlines(content);
                }
                BlockKind::Paragraph(content) => self.inlines(content),
                BlockKind::Quote(children) => self.blocks(children),
                BlockKind::List { items, .. } => {
                    for item in items {
                        self.blocks(item);
                    }
                }
                BlockKind::Table { head, rows, .. } => {
                    for row in head.iter().chain(rows) {
                        self.attrs(&row.attrs);
                        for cell in &row.cells {
                            self.inlines(&cell.content);
                        }
                    }
                }
                BlockKind::Directive { children, .. } => {
                    self.directives = true;
                    self.blocks(children);
                }
                BlockKind::Code { .. } | BlockKind::Rule | BlockKind::Html(_) => {}
            }
        }
    }

    fn inlines(&mut self, inlines: &[pmd_parser::Inline]) {
        use pmd_parser::Inline;
        for inline in inlines {
            match inline {
                Inline::Emph(c) | Inline::Strong(c) | Inline::Strike(c) => self.inlines(c),
                Inline::Link { content, .. } => self.inlines(content),
                Inline::Image { target, .. } => {
                    if target.starts_with("asset:") {
                        self.asset_images = true;
                    }
                }
                Inline::Directive { content, .. } => {
                    self.directives = true;
                    self.inlines(content);
                }
                Inline::Text(_)
                | Inline::Code(_)
                | Inline::Html(_)
                | Inline::SoftBreak
                | Inline::HardBreak => {}
            }
        }
    }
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
    laid_out(bytes, |layout, _, _| {
        Ok((0..layout.pages.len())
            .map(|index| layout.page_svg(index))
            .collect())
    })
}

/// X1 (0.4.0, décision 13) : le PDF du fichier, octet pour octet celui de `pmd pdf`
/// (outil `d2d8b89`) : même vérification et même mise en page que `preview`, puis
/// `Layout::pdf`. Une section `layout` périmée est refusée, comme par `pmd pdf`
/// (`PreviewError::StaleLayout`) : l'appelant la réenregistre d'abord en mémoire
/// (`with_recorded_layout`).
pub fn pdf(bytes: &[u8]) -> Result<Vec<u8>, PreviewError> {
    laid_out(bytes, |layout, doc, parts| {
        layout
            .pdf(doc)
            .map_err(|e| PreviewError::Layout(parts.problem(&e)))
    })
}

/// X1 : le fichier `src` avec sa section `layout` réenregistrée (comme `pmd record`),
/// en mémoire seulement. Fichier sans section : inchangé.
pub fn with_recorded_layout(src: &str) -> Result<String, PreviewError> {
    let parts = split(src).map_err(|p| PreviewError::Refused(Refusal::Envelope(p)))?;
    let doc = pmd_parser::parse(src).map_err(|e| PreviewError::Invalid(vec![parts.problem(&e)]))?;
    if doc.layout.is_none() {
        return Ok(src.to_string());
    }
    let layout = pmd_layout::layout(&doc).map_err(|e| PreviewError::Layout(parts.problem(&e)))?;
    pmd_parser::with_layout(src, Some(&layout.record()))
        .map_err(|e| PreviewError::Layout(parts.problem(&e)))
}

/// X2 (0.4.0) : le `title` des métadonnées du fichier, s'il y en a un (titre de la
/// page HTML exportée ; jamais modifié dans le fichier).
pub fn meta_title(opened: &Opened) -> Option<String> {
    let parts = &opened.parts;
    let src = assemble(&parts.head, &parts.body, &parts.tail);
    let doc = pmd_parser::parse(&src).ok()?;
    doc.meta_value("title")
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .map(str::to_string)
}

/// Vérification et mise en page communes à `preview` et `pdf`, dans l'ordre de
/// `pmd svg` et `pmd pdf` : fichier valide exigé ; avec une section `layout`, celle-ci
/// est confirmée par une mise en page, puis peinte telle qu'enregistrée ; sinon, mise
/// en page.
fn laid_out<T>(
    bytes: &[u8],
    finish: impl FnOnce(
        &pmd_layout::Layout,
        &pmd_parser::Document<'_>,
        &Parts,
    ) -> Result<T, PreviewError>,
) -> Result<T, PreviewError> {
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
    finish(&layout, &doc, &parts)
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
        assert_eq!(open(&[0xff, 0xfe]), Err(Refusal::NotPmd));
        assert_eq!(open(b"%PMD-0.1\n\xe9"), Err(Refusal::NotUtf8));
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

/// C4 (0.4.0) : tests sur les fichiers de référence (`tests/fixtures/pmd/` et
/// `tests/fixtures/pmd-edit/`, voir son README.md). Les tests lisent les fichiers ; le
/// module, lui, n'en lit aucun.
#[cfg(test)]
mod fixture_tests {
    use super::*;
    use std::path::{Path, PathBuf};

    fn fixtures() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures")
    }

    /// M1 (0.4.1) : ce que `report.pmd` annonce pour un enregistrement en Markdown.
    /// Directives et attributs y figurent : ils restent dans le corps comme texte,
    /// c'est le message (côté TS) qui doit les séparer des vraies pertes.
    #[test]
    fn report_pmd_pertes_markdown() {
        let bytes = std::fs::read(fixtures().join("pmd-edit/spec/report.pmd")).unwrap();
        let opened = open(&bytes).unwrap();
        assert_eq!(
            markdown_losses(&opened, &opened.parts.body),
            vec![
                MarkdownLoss::AssetImages,
                MarkdownLoss::Directives,
                MarkdownLoss::Attributes,
                MarkdownLoss::Style,
                MarkdownLoss::Fonts,
                MarkdownLoss::Comments,
            ]
        );
    }

    /// Tous les `.pmd` des deux dossiers, triés.
    fn all_files() -> Vec<PathBuf> {
        fn walk(dir: &Path, out: &mut Vec<PathBuf>) {
            for entry in std::fs::read_dir(dir).unwrap() {
                let path = entry.unwrap().path();
                if path.is_dir() {
                    walk(&path, out);
                } else if path.extension().is_some_and(|e| e == "pmd") {
                    out.push(path);
                }
            }
        }
        let mut out = Vec::new();
        walk(&fixtures().join("pmd"), &mut out);
        walk(&fixtures().join("pmd-edit"), &mut out);
        out.sort();
        out
    }

    fn name(path: &Path) -> String {
        path.strip_prefix(fixtures())
            .unwrap()
            .to_string_lossy()
            .replace('\\', "/")
    }

    fn read(relative: &str) -> Vec<u8> {
        std::fs::read(fixtures().join(relative)).unwrap()
    }

    #[test]
    fn aller_retour_octet_pour_octet_sur_chaque_fichier() {
        let mut cut = 0;
        for path in all_files() {
            let bytes = std::fs::read(&path).unwrap();
            let Ok(src) = std::str::from_utf8(&bytes) else {
                assert!(open(&bytes).is_err(), "{}", name(&path));
                continue;
            };
            match split(src) {
                Ok(parts) => {
                    assert_eq!(
                        assemble(&parts.head, &parts.body, &parts.tail).as_bytes(),
                        bytes,
                        "{}",
                        name(&path)
                    );
                    cut += 1;
                }
                // Ce que la découpe ne sait pas couper est refusé à l'ouverture.
                Err(_) => assert!(open(&bytes).is_err(), "{}", name(&path)),
            }
        }
        assert!(cut >= 60, "{cut} fichiers découpés seulement");
    }

    #[test]
    fn meme_ligne_de_debut_du_corps_que_pmd_parser() {
        let mut compared = 0;
        for path in all_files() {
            let bytes = std::fs::read(&path).unwrap();
            let Ok(src) = std::str::from_utf8(&bytes) else {
                continue;
            };
            if let (Ok(parts), Ok(doc)) = (split(src), pmd_parser::parse(src)) {
                assert_eq!(doc.body_line(1), parts.body_first_line(), "{}", name(&path));
                compared += 1;
            }
        }
        assert!(compared >= 50, "{compared}");
    }

    /// Ce qu'on attend de l'ouverture de chaque fichier.
    fn expected(name: &str) -> &'static str {
        match name {
            "pmd-edit/pieges/bom.pmd" => "refus Bom",
            "pmd-edit/pieges/crlf.pmd" => "refus CarriageReturn",
            "pmd-edit/pieges/cr-isole.pmd" => "refus CarriageReturn",
            "pmd-edit/pieges/non-utf8.pmd" => "refus NotUtf8",
            "pmd-edit/pieges/pagemaker.pmd" => "refus NotPmd",
            "pmd-edit/pieges/version-1.0.pmd" => "refus UnsupportedVersion",
            "pmd-edit/spec/invalid/unsupported-version.pmd" => "refus UnsupportedVersion",
            "pmd-edit/pieges/sans-end.pmd" | "pmd-edit/spec/invalid/missing-end.pmd" => {
                "refus missing-end"
            }
            "pmd-edit/pieges/apres-end.pmd" => "refus trailing-data",
            "pmd-edit/spec/invalid/section-order.pmd" => "refus section-order",
            "pmd-edit/spec/report.pmd" => "lecture seule Comments",
            "pmd-edit/pieges/signature.pmd" => "lecture seule Signature",
            "pmd-edit/spec/invalid/bad-comment.pmd" => "erreurs bad-comment",
            "pmd-edit/spec/minimal.pmd" => "erreurs no-font",
            _ if name.starts_with("pmd-edit/spec/invalid/") => "erreurs (nom du fichier)",
            _ => "valide modifiable",
        }
    }

    #[test]
    fn classement_a_l_ouverture() {
        for path in all_files() {
            let file = name(&path);
            let want = expected(&file);
            let got = open(&std::fs::read(&path).unwrap());
            match (want.split_once(' ').unwrap(), &got) {
                (("refus", kind), Err(refusal)) => {
                    let text = format!("{refusal:?}");
                    assert!(text.contains(kind), "{file} : {text}");
                }
                (("lecture", reason), Ok(opened)) => {
                    let text = format!("{:?}", opened.read_only);
                    assert!(text.contains(&reason["seule ".len()..]), "{file} : {text}");
                }
                (("erreurs", code), Ok(opened)) => {
                    let code = if code.starts_with('(') {
                        file.rsplit('/').next().unwrap().trim_end_matches(".pmd")
                    } else {
                        code
                    };
                    assert!(
                        opened.problems.iter().any(|p| p.code == code),
                        "{file} : {:?}",
                        opened.problems
                    );
                }
                (("valide", _), Ok(opened)) => {
                    assert!(opened.is_valid(), "{file} : {:?}", opened.problems);
                    assert!(opened.is_editable(), "{file}");
                }
                (_, other) => panic!("{file} : attendu « {want} », obtenu {other:?}"),
            }
        }
    }

    #[test]
    fn corps_modifie_seul_le_corps_change_sauf_layout_reenregistree() {
        let mut edited = 0;
        for path in all_files() {
            let file = name(&path);
            let bytes = std::fs::read(&path).unwrap();
            let Ok(opened) = open(&bytes) else { continue };
            if !opened.is_valid() || !opened.is_editable() {
                continue;
            }
            let body = format!("{}\nAdded paragraph.\n", opened.parts.body);
            let prepared =
                prepare_save(&opened, &body).unwrap_or_else(|e| panic!("{file} : {e:?}"));
            let again = split(&prepared.content).unwrap();
            assert_eq!(again.head, opened.parts.head, "{file}");
            assert_eq!(again.body, body, "{file}");
            assert_eq!(prepared.layout_recorded, opened.has_layout, "{file}");
            if opened.has_layout {
                let strip = |src: &str| pmd_parser::with_layout(src, None).unwrap();
                let original = std::str::from_utf8(&bytes).unwrap();
                let before = split(&strip(original)).unwrap().tail;
                assert_eq!(
                    split(&strip(&prepared.content)).unwrap().tail,
                    before,
                    "{file}"
                );
                assert_ne!(again.tail, opened.parts.tail, "{file}");
            } else {
                assert_eq!(again.tail, opened.parts.tail, "{file}");
            }
            // Le fichier écrit est valide, sa section `layout` comprise.
            let reopened = open(prepared.content.as_bytes()).unwrap();
            assert!(reopened.is_valid(), "{file} : {:?}", reopened.problems);
            edited += 1;
        }
        // 18 exports de Celvrite, 6 de `pmd compile`, 1 avec `layout`, 5 pièges valides,
        // 3 exemples de la spécification, les deux fichiers de SVG piégés (C3, V1).
        assert_eq!(edited, 35);
    }

    /// Le fichier `relative` ouvert, puis son corps changé par `edit` et vérifié.
    fn save_edited(relative: &str, edit: impl Fn(&str) -> String) -> Result<Prepared, SaveRefusal> {
        let opened = open(&read(relative)).unwrap();
        let body = edit(&opened.parts.body);
        prepare_save(&opened, &body)
    }

    /// Le corps de `demo.pmd` (toutes les faces de police) avec `text` ajouté.
    fn demo_with(text: &str) -> Result<Prepared, SaveRefusal> {
        save_edited("pmd/demo.pmd", |body| format!("{body}\n{text}\n"))
    }

    fn codes(refusal: &SaveRefusal) -> Vec<&'static str> {
        match refusal {
            SaveRefusal::Invalid(problems) => problems.iter().map(|p| p.code).collect(),
            SaveRefusal::MarkerLine { .. } => vec!["marker-line"],
            SaveRefusal::ReadOnly(_) => vec!["read-only"],
            SaveRefusal::LayoutNotRecorded(p) => vec![p.code],
        }
    }

    /// Section 4 de l'étude : un cas par ligne, avec la réponse décidée.
    #[test]
    fn ce_qu_une_modification_du_corps_peut_casser() {
        let refused = |result: Result<Prepared, SaveRefusal>| codes(&result.unwrap_err());
        // 4.1 ligne `%PMD:` (et `%PMD:style`, accepté sans erreur par l'outil).
        assert_eq!(refused(demo_with("%PMD:note")), ["marker-line"]);
        assert_eq!(refused(demo_with("%PMD:style")), ["marker-line"]);
        // 4.2 caractère absent des polices du fichier : `pmd check` l'accepte.
        assert_eq!(refused(demo_with("Une flèche →.")), ["missing-glyph"]);
        // 4.3 identifiant absent.
        assert_eq!(refused(demo_with("[ici](#nulle)")), ["unknown-id"]);
        assert_eq!(refused(demo_with("Page :page{of=zz}.")), ["unknown-id"]);
        // 4.4 image retirée : l'asset reste, le fichier est valide.
        let removed = save_edited("pmd-edit/svg-pieges.pmd", |body| {
            body.replace("![piège script](asset:svg-script)\n", "")
        });
        assert!(removed.is_ok(), "{removed:?}");
        // 4.5 image ajoutée.
        assert_eq!(refused(demo_with("![x](image.png)")), ["external-image"]);
        assert_eq!(refused(demo_with("![x](asset:nulle)")), ["unknown-asset"]);
        // 4.6 plus de 32 niveaux.
        assert_eq!(
            refused(demo_with(&format!("{}x", "> ".repeat(33)))),
            ["too-deep"]
        );
        // 4.7 emphasis « refusée » par `pmd compile` : du texte pour PMD, accepté.
        assert!(demo_with("a*\"b\"* et entie&#x72;*.*").is_ok());
        // 4.8 section `layout` : réenregistrée.
        let recorded = save_edited("pmd-edit/layout/form-record.pmd", |body| {
            body.replace("Fill in this form", "Please fill in this form")
        })
        .unwrap();
        assert!(recorded.layout_recorded);
        assert!(open(recorded.content.as_bytes()).unwrap().is_valid());
        // 4.9 `comments` et 4.10 `signature` : lecture seule.
        assert_eq!(
            refused(save_edited("pmd-edit/spec/report.pmd", |b| format!(
                "{b}x\n"
            ))),
            ["read-only"]
        );
        assert_eq!(
            refused(save_edited("pmd-edit/pieges/signature.pmd", |b| format!(
                "{b}x\n"
            ))),
            ["read-only"]
        );
        // 4.11 champ de formulaire retiré.
        let no_field = save_edited("pmd-edit/spec/form.pmd", |b| {
            b.replace("| Email | :field{name=email} |\n", "")
        });
        assert_eq!(refused(no_field), ["bad-form"]);
        // 4.12 cellule d'une colonne avec formule, 4.13 cellule typée mal écrite.
        let qty = save_edited("pmd-edit/spec/invoice.pmd", |b| {
            b.replace("| 1200 |", "| 1300 |")
        });
        assert_eq!(refused(qty), ["wrong-value"]);
        let cell = save_edited("pmd-edit/spec/invoice.pmd", |b| b.replace("4.50", "4,50"));
        assert!(refused(cell).contains(&"bad-cell"));
        // 4.14 HTML, 4.15 lien relatif, 4.16 tableau sans barre finale.
        assert_eq!(refused(demo_with("a <br> b")), ["raw-html"]);
        assert_eq!(refused(demo_with("[x](autre.md)")), ["relative-link"]);
        assert_eq!(
            refused(demo_with("| a | b |\n|---|---|\n| 1 | 2")),
            ["bad-table"]
        );
        // 4.17 identifiant en double, définition inutilisée, bloc de code non fermé.
        assert_eq!(refused(demo_with("# Double {#tables}")), ["duplicate-id"]);
        assert_eq!(
            refused(demo_with("[n]: https://example.org")),
            ["unused-definition"]
        );
        assert_eq!(refused(demo_with("```\ncode")), ["unclosed-fence"]);
        // 4.18 formules et notes de bas de page : du texte, acceptés.
        assert!(demo_with("$x^2$ et une note[^1].").is_ok());
        // 4.19 retour chariot : impossible depuis l'éditeur, refusé quand même.
        assert_eq!(refused(demo_with("a\rb")), ["carriage-return"]);
    }

    #[test]
    fn les_erreurs_sont_donnees_en_lignes_du_corps() {
        let opened = open(&read("pmd/demo.pmd")).unwrap();
        let lines = opened.parts.body.matches('\n').count();
        let refusal = demo_with("[ici](#nulle)").unwrap_err();
        let SaveRefusal::Invalid(problems) = refusal else {
            panic!("{refusal:?}")
        };
        // Le corps lu, une ligne vide, puis le lien : ligne `lines + 2` du corps.
        assert_eq!(problems[0].body_line, Some(lines + 2));
        assert_eq!(problems[0].file_line, opened.parts.file_line(lines + 2));
    }

    /// Test aléatoire : corps tirés au hasard. Sans ligne `%PMD:`, l'enveloppe est
    /// gardée et la découpe redonne le corps ; avec, l'enregistrement est refusé.
    #[test]
    fn test_aleatoire_de_l_enveloppe() {
        let opened = open(&read("pmd/06-front-matter.pmd")).unwrap();
        let fragments = [
            "texte",
            "",
            "%PMD:end",
            "%PMD:style",
            "\\%PMD:end",
            " %PMD:end",
            "```",
            "%PMD-0.1",
            "# titre",
            "> citation",
            "- liste",
            "%PMD",
            "%pmd:end",
            "é",
            "\t",
        ];
        let mut state: u64 = 0x2545_f491_4f6c_dd1d;
        let mut next = || {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state
        };
        for _ in 0..2000 {
            let count = (next() % 12) as usize;
            let lines: Vec<&str> = (0..count)
                .map(|_| fragments[(next() % fragments.len() as u64) as usize])
                .collect();
            let body = if lines.is_empty() {
                String::new()
            } else {
                lines.join("\n") + "\n"
            };
            let parts = &opened.parts;
            let assembled = assemble(&parts.head, &body, &parts.tail);
            match marker_line(&body) {
                None => {
                    assert!(envelope_kept(parts, &assembled), "{body:?}");
                    assert_eq!(split(&assembled).unwrap().body, body);
                }
                Some(line) => {
                    assert!(lines[line - 1].starts_with(MARKER));
                    assert_eq!(
                        prepare_save(&opened, &body),
                        Err(SaveRefusal::MarkerLine { body_line: line })
                    );
                }
            }
        }
    }

    /// E4 (0.4.0) : corps modifiés au hasard sur un fichier avec une section `layout` :
    /// chaque enregistrement accepté garde la tête et la queue à l'identique, sauf la
    /// section `layout`, réenregistrée ; le fichier écrit est valide. Les refus (une
    /// face absente des polices, par exemple) n'écrivent rien et sont comptés.
    #[test]
    fn corps_aleatoires_tete_et_queue_inchangees_sauf_layout() {
        let opened = open(&read("pmd-edit/layout/form-record.pmd")).unwrap();
        assert!(opened.has_layout && opened.is_valid());
        let without_layout = |src: &str| {
            let stripped = pmd_parser::with_layout(src, None).unwrap();
            split(&stripped).unwrap()
        };
        let before = without_layout(&assemble(
            &opened.parts.head,
            &opened.parts.body,
            &opened.parts.tail,
        ));
        let fragments = [
            "Un paragraphe.",
            "Une autre ligne de texte, avec des accents : é, à, ç.",
            "",
            "# Titre",
            "## Sous-titre",
            "- élément",
            "1. premier",
            "> citation",
            "---",
            "Texte **gras**.",
            "`code`",
            "%PMD:end",
            "<b>html</b>",
        ];
        let mut state: u64 = 0x5DEE_CE66_D1CE_4E5B;
        let mut next = || {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state
        };
        let (mut accepted, mut refused) = (0, 0);
        for _ in 0..60 {
            let count = 1 + (next() % 8) as usize;
            let lines: Vec<&str> = (0..count)
                .map(|_| fragments[(next() % fragments.len() as u64) as usize])
                .collect();
            let body = format!("{}\n{}\n", opened.parts.body, lines.join("\n"));
            match prepare_save(&opened, &body) {
                Ok(prepared) => {
                    accepted += 1;
                    let parts = split(&prepared.content).unwrap();
                    assert_eq!(parts.head, opened.parts.head);
                    assert_eq!(parts.body, body);
                    let after = without_layout(&prepared.content);
                    assert_eq!(after.head, before.head);
                    assert_eq!(after.tail, before.tail, "seule `layout` change");
                    assert!(prepared.layout_recorded);
                    assert!(open(prepared.content.as_bytes()).unwrap().is_valid());
                }
                Err(SaveRefusal::MarkerLine { .. } | SaveRefusal::Invalid(_)) => refused += 1,
                Err(other) => panic!("refus inattendu : {other:?}"),
            }
        }
        assert!(accepted >= 10, "{accepted} acceptés, {refused} refusés");
        assert!(refused >= 5, "{accepted} acceptés, {refused} refusés");
    }

    /// Outil `pmd` pour les comparaisons : `PMD_BIN`, sinon absent. Avec
    /// `PMD_REQUIRED=1` (job `pmd` de la CI), son absence est une erreur.
    fn pmd_tool() -> Option<PathBuf> {
        let tool = std::env::var_os("PMD_BIN").map(PathBuf::from);
        if tool.is_none() && std::env::var_os("PMD_REQUIRED").is_some_and(|v| v == "1") {
            panic!("PMD_REQUIRED=1 mais PMD_BIN n'est pas défini");
        }
        tool
    }

    /// Fidélité de l'aperçu : pour chaque fichier valide, les pages de [`preview`] sont
    /// identiques octet pour octet à celles de `pmd svg` (outil `d2d8b89`).
    #[test]
    fn apercu_identique_a_pmd_svg() {
        let Some(tool) = pmd_tool() else {
            eprintln!("PMD_BIN absent : comparaison avec `pmd svg` sautée");
            return;
        };
        let out = tempfile::tempdir().unwrap();
        let mut compared = 0;
        for path in all_files() {
            let bytes = std::fs::read(&path).unwrap();
            let Ok(pages) = preview(&bytes) else { continue };
            let dir = out.path().join(compared.to_string());
            let status = std::process::Command::new(&tool)
                .arg("svg")
                .arg(&path)
                .arg(&dir)
                .output()
                .unwrap();
            assert!(status.status.success(), "{} : {:?}", name(&path), status);
            let mut written: Vec<PathBuf> = std::fs::read_dir(&dir)
                .unwrap()
                .map(|e| e.unwrap().path())
                .collect();
            written.sort();
            assert_eq!(written.len(), pages.len(), "{}", name(&path));
            for (file, page) in written.iter().zip(&pages) {
                assert!(
                    std::fs::read(file).unwrap() == page.as_bytes(),
                    "{}",
                    name(&path)
                );
            }
            compared += 1;
        }
        // Les 35 fichiers modifiables, plus `report.pmd` et `signature.pmd` (lecture seule).
        assert_eq!(compared, 37);
    }

    /// Mesures de l'aperçu (non lancées par défaut) :
    /// `cargo test --release --locked pmd_file::fixture_tests::mesure -- --ignored --nocapture`.
    #[test]
    #[ignore = "mesure, lancée à la main"]
    fn mesure_de_l_apercu() {
        let time = |label: &str, bytes: &[u8]| {
            let start = std::time::Instant::now();
            let pages = preview(bytes).unwrap();
            let elapsed = start.elapsed();
            let size: usize = pages.iter().map(String::len).sum();
            eprintln!(
                "{label} : {} octets lus, {} pages, {} octets de SVG, {elapsed:?}",
                bytes.len(),
                pages.len(),
                size
            );
        };
        time("demo.pmd", &read("pmd/demo.pmd"));
        let opened = open(&read("pmd/demo.pmd")).unwrap();
        let paragraph = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do \
            eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim \
            veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo.\n\n";
        let long = paragraph.repeat(1200);
        let parts = &opened.parts;
        let src = assemble(&parts.head, &format!("{}\n{long}", parts.body), &parts.tail);
        time("document long", src.as_bytes());
    }
}
