//! Commandes Tauri exposées au front.
//!
//! Choix de sécurité : le front n'a pas accès au plugin `fs` ni au plugin `dialog`
//! (voir `capabilities/default.json`). Il ne peut que demander « ouvre un fichier »
//! ou « enregistre ce texte » ; c'est Rust qui affiche le dialogue natif et choisit
//! le chemin. Le front ne reçoit ensuite qu'un identifiant de document ([`DocId`]) :
//! `save_file` n'accepte aucun chemin, il retrouve celui que Rust a lui-même obtenu
//! (voir `registry.rs`). Même si du JavaScript malveillant s'exécutait dans la
//! WebView (ex. via un document piégé), il ne pourrait pas lire ou écrire un
//! fichier arbitraire en silence : il pourrait au pire réécrire un document que
//! l'utilisateur a lui-même ouvert ou enregistré.
//!
//! Les commandes sont `async` : Tauri les exécute alors hors du thread principal,
//! ce qui permet d'utiliser les variantes `blocking_*` des dialogues sans figer l'interface.

use crate::document::LineEnding;
use crate::drop::{DropRegistry, DroppedKind};
use crate::error::{AppError, AppResult};
use crate::fs_ops;
use crate::large::{self, PendingOpens};
use crate::launch::{LaunchItem, LaunchQueue};
use crate::paths;
use crate::pmd_file::{
    MarkdownLoss, Opened, PreviewError, Problem, ReadOnly, Refusal, SaveRefusal,
};
use crate::recent::{RecentEntry, RecentFiles};
use crate::recovery::{CopyRequest, Recovered, RecoveryItem, RecoveryStore};
use crate::registry::{DocId, DocumentRegistry, DraftError, PmdDoc};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, State, WebviewWindow};
use tauri_plugin_dialog::{
    DialogExt, FilePath, MessageDialogButtons, MessageDialogKind, MessageDialogResult,
};

const MARKDOWN_EXTENSIONS: &[&str] = &["md", "markdown"];
/// 0.4.0 : fichiers Portable Markdown (lus par `pmd_file.rs`).
const PMD_EXTENSIONS: &[&str] = &["pmd"];
/// 0.4.0 : premier filtre du dialogue « Ouvrir » : tous les documents lisibles.
const DOCUMENT_EXTENSIONS: &[&str] = &["md", "markdown", "pmd"];

/// 0.4.0 : `path` est un fichier PMD (extension `.pmd`, sans tenir compte de la casse).
pub(crate) fn is_pmd_path(path: &std::path::Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("pmd"))
}

/// 0.4.0 (V1) : état d'un document PMD, pour le front (badge, bandeau).
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PmdInfo {
    pub state: PmdState,
    /// Raisons de la lecture seule (`comments`, `signature`), vide sinon.
    pub read_only: Vec<PmdReadOnly>,
    /// Erreurs de `pmd-parser` et de `pmd-layout` (vide : fichier valide).
    pub problems: Vec<PmdProblem>,
    pub has_layout: bool,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PmdState {
    Valid,
    /// Découpable mais non valide (décision 6).
    Errors,
    /// `comments` ou `signature` (décision 4) ; peut aussi avoir des erreurs.
    ReadOnly,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum PmdReadOnly {
    Comments,
    Signature,
}

/// Une erreur du fichier : code de l'outil de référence, message (anglais, affiché
/// en détail), ligne du corps (celle de l'éditeur) si elle est dans le corps.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PmdProblem {
    pub code: String,
    pub message: String,
    pub body_line: Option<usize>,
    pub file_line: usize,
}

impl From<&Problem> for PmdProblem {
    fn from(p: &Problem) -> Self {
        Self {
            code: p.code.to_string(),
            message: p.message.clone(),
            body_line: p.body_line,
            file_line: p.file_line,
        }
    }
}

pub(crate) fn pmd_info(opened: &Opened) -> PmdInfo {
    let read_only: Vec<PmdReadOnly> = opened
        .read_only
        .iter()
        .map(|r| match r {
            ReadOnly::Comments => PmdReadOnly::Comments,
            ReadOnly::Signature => PmdReadOnly::Signature,
        })
        .collect();
    let state = if !read_only.is_empty() {
        PmdState::ReadOnly
    } else if opened.problems.is_empty() {
        PmdState::Valid
    } else {
        PmdState::Errors
    };
    PmdInfo {
        state,
        read_only,
        problems: opened.problems.iter().map(PmdProblem::from).collect(),
        has_layout: opened.has_layout,
    }
}

/// Refus à l'ouverture d'un `.pmd` (décisions 6 et 10) : erreur typée pour le front.
pub(crate) fn pmd_refusal(path: &std::path::Path, refusal: Refusal) -> AppError {
    let path = path.display().to_string();
    match refusal {
        Refusal::NotUtf8 => AppError::InvalidEncoding { path },
        Refusal::NotPmd => AppError::PmdNotPmd { path },
        Refusal::Bom => AppError::PmdUnreadable {
            path,
            detail: "bom".into(),
        },
        Refusal::CarriageReturn { file_line } => AppError::PmdUnreadable {
            path,
            detail: format!("carriage-return:{file_line}"),
        },
        Refusal::UnsupportedVersion { version } => AppError::PmdUnsupportedVersion {
            path,
            detail: version,
        },
        Refusal::Envelope(problem) => AppError::PmdUnreadable {
            path,
            detail: format!("{}:{}", problem.code, problem.file_line),
        },
    }
}
const IMAGE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "svg"];

/// Document chargé, renvoyé au front.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    pub doc_id: DocId,
    /// Chemin pour l'affichage uniquement (titre, futurs onglets) : le front ne
    /// peut pas s'en servir pour écrire.
    pub path: String,
    pub content: String,
    pub line_ending: LineEnding,
    pub has_bom: bool,
    /// Fichier à fins de ligne mélangées (affiché « mixte » dans la barre d'état).
    pub mixed_line_endings: bool,
    /// `\r` isolés convertis en LF au prochain enregistrement (signalé).
    pub lone_cr: bool,
    /// 0.4.0 : document PMD (`content` est alors son corps seul) ; absent pour un
    /// fichier Markdown.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pmd: Option<PmdInfo>,
}

/// Résultat de « Ouvrir » (4.4) : le fichier lu, ou l'onglet qui l'affiche déjà.
#[derive(Debug, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum OpenOutcome {
    Opened(OpenedFile),
    /// Fichier déjà ouvert : seulement son identifiant, sans relecture ; le front
    /// active l'onglet correspondant.
    AlreadyOpen {
        doc_id: DocId,
    },
    /// 6.3 : fichier de plus de 20 Mo, NON lu : le front demande confirmation puis
    /// rappelle `open_large(token)`. Nom et taille pour la question, jamais le chemin.
    TooLarge {
        token: u64,
        name: String,
        size: u64,
    },
}

/// Ouvre `path` : identifiant existant si le même fichier est déjà ouvert,
/// sinon lecture puis inscription au registre (seulement après une lecture réussie).
/// 6.3 : avec `pending`, la taille est lue d'abord ; au-delà du seuil, le fichier
/// n'est pas lu (`TooLarge`). `None` : ouverture déjà confirmée (`open_large`).
pub(crate) fn open_path(
    registry: &DocumentRegistry,
    pending: Option<&PendingOpens>,
    path: PathBuf,
) -> AppResult<OpenOutcome> {
    if let Some(doc_id) = registry.find_same_file(&path, None) {
        return Ok(OpenOutcome::AlreadyOpen { doc_id });
    }
    if is_pmd_path(&path) {
        return open_pmd_path(registry, pending, path);
    }
    if let Some(pending) = pending {
        let size = std::fs::metadata(&path)
            .map_err(|e| AppError::from_io(&path, &e))?
            .len();
        if large::needs_confirmation(size) {
            let name = path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default();
            return Ok(OpenOutcome::TooLarge {
                token: pending.add(&path),
                name,
                size,
            });
        }
    }
    let (doc, known) = fs_ops::read_document_known(&path)?;
    let display = path.display().to_string();
    Ok(OpenOutcome::Opened(OpenedFile {
        doc_id: registry.register_known(path, Some(known)),
        path: display,
        content: doc.content,
        line_ending: doc.line_ending,
        has_bom: doc.has_bom,
        mixed_line_endings: doc.mixed_line_endings,
        lone_cr: doc.lone_cr,
        pmd: None,
    }))
}

/// Taille du corps d'un fichier PMD, par la seule découpe ; 0 si le fichier ne se
/// découpe pas (il sera refusé ensuite par `pmd_file::open`).
fn pmd_body_size(bytes: &[u8]) -> u64 {
    std::str::from_utf8(bytes)
        .ok()
        .and_then(|src| crate::pmd_file::split(src).ok())
        .map_or(0, |parts| parts.body.len() as u64)
}

/// 0.4.0 (V1) : ouvre un fichier `.pmd` (même suite que `open_path`). Les octets sont
/// lus tels quels, puis classés par `pmd_file::open` : refus, ou document inscrit au
/// registre avec sa tête et sa queue (gardées ici), le front ne recevant que le
/// corps. 6.3 : la garde de taille porte sur le corps, seul texte envoyé à l'éditeur
/// (le reste du fichier, polices et images, n'y entre jamais).
fn open_pmd_path(
    registry: &DocumentRegistry,
    pending: Option<&PendingOpens>,
    path: PathBuf,
) -> AppResult<OpenOutcome> {
    let (bytes, known) = fs_ops::read_bytes_known(&path)?;
    // La taille du corps est connue par la seule découpe (rapide) : un gros corps est
    // signalé AVANT toute vérification et toute mise en page.
    if let Some(pending) = pending {
        let size = pmd_body_size(&bytes);
        if large::needs_confirmation(size) {
            let name = path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default();
            return Ok(OpenOutcome::TooLarge {
                token: pending.add(&path),
                name,
                size,
            });
        }
    }
    let opened = crate::pmd_file::open(&bytes).map_err(|r| pmd_refusal(&path, r))?;
    let info = pmd_info(&opened);
    let content = opened.parts.body.clone();
    let display = path.display().to_string();
    Ok(OpenOutcome::Opened(OpenedFile {
        doc_id: registry.register_pmd(path, known, PmdDoc::new(opened)),
        path: display,
        content,
        line_ending: LineEnding::Lf,
        has_bom: false,
        mixed_line_endings: false,
        lone_cr: false,
        pmd: Some(info),
    }))
}

/// Textes des dialogues, fournis par le front (traductions centralisées côté TS).
// `deny_unknown_fields` : une clé inattendue est une erreur plutôt qu'une donnée
// ignorée en silence (le test de contrat IPC s'appuie dessus).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FileDialogText {
    pub title: String,
    pub filter_name: String,
    /// 0.4.0 : dialogue « Ouvrir » seulement : nom du filtre de tous les documents
    /// (Markdown et PMD), proposé en premier, et du filtre PMD.
    #[serde(default)]
    pub documents_filter_name: Option<String>,
    #[serde(default)]
    pub pmd_filter_name: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct UnsavedDialogText {
    pub title: String,
    pub message: String,
    pub save: String,
    pub discard: String,
    pub cancel: String,
}

/// Résultat de « Enregistrer sous ».
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedAs {
    pub doc_id: DocId,
    pub path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ConfirmDialogText {
    pub title: String,
    pub message: String,
    pub confirm: String,
    pub cancel: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum UnsavedChoice {
    Save,
    Discard,
    Cancel,
}

fn file_path_to_buf(fp: FilePath) -> AppResult<PathBuf> {
    let display = fp.to_string();
    fp.into_path()
        .map_err(|_| AppError::InvalidPath { path: display })
}

/// Affiche le dialogue « Ouvrir » puis lit le fichier choisi (ou signale qu'il
/// est déjà ouvert). Renvoie `None` si l'utilisateur annule.
#[tauri::command]
pub async fn open_file_dialog(
    window: WebviewWindow,
    registry: State<'_, DocumentRegistry>,
    recent: State<'_, RecentFiles>,
    pending: State<'_, PendingOpens>,
    text: FileDialogText,
) -> AppResult<Option<OpenOutcome>> {
    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title);
    if let Some(name) = text.documents_filter_name {
        dialog = dialog.add_filter(name, DOCUMENT_EXTENSIONS);
    }
    dialog = dialog.add_filter(text.filter_name, MARKDOWN_EXTENSIONS);
    if let Some(name) = text.pmd_filter_name {
        dialog = dialog.add_filter(name, PMD_EXTENSIONS);
    }
    let picked = dialog.blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = file_path_to_buf(fp)?;
    let outcome = open_path(&registry, Some(&pending), path.clone())?;
    touch_if_opened(&recent, &path, &outcome);
    Ok(Some(outcome))
}

/// Liste des fichiers récents (nom et dossier pour l'affichage, identifiant).
#[tauri::command]
pub fn list_recent(recent: State<'_, RecentFiles>) -> Vec<RecentEntry> {
    recent.list()
}

/// Ouvre l'entrée `id` de la liste des fichiers récents. Le front n'envoie que
/// l'identifiant : le chemin est celui que Rust a mémorisé. Fichier disparu :
/// entrée retirée et erreur `recentMissing`.
#[tauri::command]
pub async fn open_recent(
    registry: State<'_, DocumentRegistry>,
    recent: State<'_, RecentFiles>,
    pending: State<'_, PendingOpens>,
    id: u64,
) -> AppResult<OpenOutcome> {
    open_recent_entry(&registry, &recent, &pending, id)
}

pub(crate) fn open_recent_entry(
    registry: &DocumentRegistry,
    recent: &RecentFiles,
    pending: &PendingOpens,
    id: u64,
) -> AppResult<OpenOutcome> {
    let Some(path) = recent.path_of(id) else {
        return Err(AppError::RecentMissing {
            path: String::new(),
        });
    };
    match open_path(registry, Some(pending), path.clone()) {
        Ok(outcome) => {
            touch_if_opened(recent, &path, &outcome);
            Ok(outcome)
        }
        Err(AppError::NotFound { path }) => {
            recent.remove(id);
            Err(AppError::RecentMissing { path })
        }
        Err(err) => Err(err),
    }
}

/// Enregistre un document déjà associé à un fichier (ouvert ou « enregistré sous »).
#[tauri::command]
pub async fn save_file(
    registry: State<'_, DocumentRegistry>,
    doc_id: DocId,
    content: String,
    line_ending: LineEnding,
    has_bom: bool,
) -> AppResult<()> {
    save_entry(&registry, doc_id, &content, line_ending, has_bom)
}

/// Corps de `save_file` (testable). 6.7 : l'empreinte de ce qui est écrit devient
/// la référence du document, pour que notre propre écriture ne soit jamais prise
/// pour une modification par un autre programme.
pub(crate) fn save_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    content: &str,
    line_ending: LineEnding,
    has_bom: bool,
) -> AppResult<()> {
    let path = path_for(registry, doc_id)?;
    // 0.4.0 : un document PMD ne s'écrit jamais ici : `content` est son corps seul,
    // qui remplacerait le fichier entier (tête, polices, images...).
    if registry.pmd(doc_id).is_some() {
        return Err(AppError::PmdNotSavable {
            path: path.display().to_string(),
        });
    }
    let bytes = crate::document::encode(content, line_ending, has_bom);
    let known = crate::document::Fingerprint::of(&bytes);
    registry.write_known(doc_id, known, || fs_ops::write_atomic(&path, &bytes))
}

/// E1 (0.4.0) : pourquoi un document PMD n'a pas été enregistré. Rien n'est écrit, et
/// le document reste « modifié » (règles 1 et 5).
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PmdRefusal {
    /// `readOnly` (décision 4), `markerLine` (ligne `%PMD:` dans le corps, décision 7),
    /// `invalid` (fichier non valide ou non mis en page, décisions 5 et 6),
    /// `layoutNotRecorded` (décision 3), `diskNotPmd` (le fichier a été remplacé sur
    /// le disque par un fichier qu'on ne sait pas découper, E3).
    pub reason: &'static str,
    pub problems: Vec<PmdProblem>,
}

/// E1 (0.4.0) : résultat de `save_pmd`.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum PmdSaveOutcome {
    /// Écrit : nouvel état du fichier (badge, bandeau), et si `layout` a été
    /// réenregistrée.
    Saved {
        info: PmdInfo,
        layout_recorded: bool,
    },
    Refused {
        refusal: PmdRefusal,
    },
}

/// Refus de `prepare_save`, pour le front ; les lignes sont celles du corps.
fn pmd_save_refusal(opened: &Opened, refusal: &SaveRefusal) -> PmdRefusal {
    match refusal {
        SaveRefusal::ReadOnly(_) => PmdRefusal {
            reason: "readOnly",
            problems: Vec::new(),
        },
        SaveRefusal::MarkerLine { body_line } => PmdRefusal {
            reason: "markerLine",
            problems: vec![PmdProblem {
                code: "marker-line".into(),
                message: String::new(),
                body_line: Some(*body_line),
                file_line: opened.parts.file_line(*body_line),
            }],
        },
        SaveRefusal::Invalid(problems) => PmdRefusal {
            reason: "invalid",
            problems: problems.iter().map(PmdProblem::from).collect(),
        },
        SaveRefusal::LayoutNotRecorded(problem) => PmdRefusal {
            reason: "layoutNotRecorded",
            problems: vec![PmdProblem::from(problem)],
        },
    }
}

/// Fichier de disque remplacé par un fichier non découpable (E3) : refus.
fn disk_not_pmd(path: &std::path::Path, refusal: Refusal) -> PmdRefusal {
    let detail = match pmd_refusal(path, refusal) {
        AppError::PmdUnreadable { detail, .. } | AppError::PmdUnsupportedVersion { detail, .. } => {
            detail
        }
        AppError::PmdNotPmd { .. } => "not-pmd".into(),
        AppError::InvalidEncoding { .. } => "not-utf8".into(),
        other => format!("{other:?}"),
    };
    PmdRefusal {
        reason: "diskNotPmd",
        problems: vec![PmdProblem {
            code: "disk-not-pmd".into(),
            message: detail,
            body_line: None,
            file_line: 0,
        }],
    }
}

/// E1 (0.4.0) : enregistre le corps `body` d'un document PMD dans son fichier.
#[tauri::command]
pub async fn save_pmd(
    registry: State<'_, DocumentRegistry>,
    doc_id: DocId,
    body: String,
) -> AppResult<PmdSaveOutcome> {
    save_pmd_entry(&registry, doc_id, &body)
}

/// Corps de `save_pmd` (testable).
///
/// 1. Base : le fichier tel que Celvrite l'a lu ou écrit. E3 : si le disque a changé
///    depuis (modifié par un autre programme, « Garder ma version »), la tête et la
///    queue sont celles de la version **actuelle** du disque, pourvu qu'elle se
///    découpe : l'autre programme a pu changer les métadonnées, le style ou les
///    images, qu'il n'y a pas lieu d'effacer ; seul le corps est celui de
///    l'utilisateur. Non découpable : refus (`diskNotPmd`), « Enregistrer sous »
///    reste possible. Fichier disparu : il est recréé avec la tête et la queue lues.
/// 2. Vérification complète (`pmd_file::prepare_save`) : enveloppe, `parse`, `check`,
///    mise en page (`missing-glyph`...), `layout` réenregistrée. Sans modification
///    d'un fichier valide : les octets lus (règle 3).
/// 3. Écriture atomique (règle 2) ; la nouvelle version devient la référence du
///    document et de son aperçu seulement après la réussite (règle 1).
pub(crate) fn save_pmd_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    body: &str,
) -> AppResult<PmdSaveOutcome> {
    let path = path_for(registry, doc_id)?;
    let doc = registry
        .pmd(doc_id)
        .ok_or_else(|| AppError::UnknownDocument {
            path: path.display().to_string(),
            detail: serde_json::to_string(&doc_id).unwrap_or_default(),
        })?;
    let disk = match std::fs::metadata(&path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        _ => Some(fs_ops::read_bytes_known(&path)?),
    };
    let current;
    let base = match disk {
        Some((bytes, fingerprint)) if registry.known(doc_id) != Some(fingerprint) => {
            match crate::pmd_file::open(&bytes) {
                Ok(opened) => {
                    current = opened;
                    &current
                }
                Err(refusal) => {
                    return Ok(PmdSaveOutcome::Refused {
                        refusal: disk_not_pmd(&path, refusal),
                    })
                }
            }
        }
        _ => &doc.opened,
    };
    let prepared = match crate::pmd_file::prepare_save(base, body) {
        Ok(prepared) => prepared,
        Err(refusal) => {
            return Ok(PmdSaveOutcome::Refused {
                refusal: pmd_save_refusal(base, &refusal),
            })
        }
    };
    // Relu comme à l'ouverture : nouvelles parties (la queue change si `layout` a été
    // réenregistrée) et nouvel état. Un échec ici n'arrive pas (le fichier vient d'être
    // vérifié) ; s'il arrivait, rien ne serait écrit.
    let opened =
        crate::pmd_file::open(prepared.content.as_bytes()).map_err(|r| pmd_refusal(&path, r))?;
    let bytes = prepared.content.into_bytes();
    let known = crate::document::Fingerprint::of(&bytes);
    registry.write_known(doc_id, known, || fs_ops::write_atomic(&path, &bytes))?;
    let info = pmd_info(&opened);
    registry.set_pmd(doc_id, PmdDoc::new(opened));
    Ok(PmdSaveOutcome::Saved {
        info,
        layout_recorded: prepared.layout_recorded,
    })
}

/// Chemin enregistré pour `doc_id`, ou erreur `UnknownDocument`.
fn path_for(registry: &DocumentRegistry, doc_id: DocId) -> AppResult<PathBuf> {
    registry
        .path_of(doc_id)
        .ok_or_else(|| AppError::UnknownDocument {
            path: String::new(),
            detail: serde_json::to_string(&doc_id).unwrap_or_default(),
        })
}

/// Affiche « Enregistrer sous » puis écrit le fichier.
/// `doc_id` vaut `None` pour un document jamais enregistré. Renvoie le nouvel
/// identifiant et le chemin choisi, ou `None` si l'utilisateur annule.
#[tauri::command]
#[allow(clippy::too_many_arguments)] // signature imposée par l'IPC : un argument = une clé JSON
pub async fn save_file_as(
    window: WebviewWindow,
    registry: State<'_, DocumentRegistry>,
    recent: State<'_, RecentFiles>,
    text: FileDialogText,
    doc_id: Option<DocId>,
    suggested_name: String,
    content: String,
    line_ending: LineEnding,
    has_bom: bool,
) -> AppResult<Option<SavedAs>> {
    // 0.4.0 : un document PMD passe par `pmd_save_as_pick` et `pmd_save_as_write`
    // (E2) : ici, son corps seul serait écrit sans question des pertes.
    if let Some(path) = doc_id
        .filter(|id| registry.pmd(*id).is_some())
        .and_then(|id| registry.path_of(id))
    {
        return Err(AppError::PmdNotSavable {
            path: path.display().to_string(),
        });
    }
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .set_file_name(suggested_name)
        .add_filter(text.filter_name, MARKDOWN_EXTENSIONS)
        .blocking_save_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = fs_ops::markdown_save_as_target(file_path_to_buf(fp)?)?;
    // Fichier déjà ouvert dans un autre onglet : deux onglets l'écriraient.
    if registry.find_same_file(&path, doc_id).is_some() {
        return Err(AppError::OpenInAnotherTab {
            path: path.display().to_string(),
        });
    }
    let bytes = crate::document::encode(&content, line_ending, has_bom);
    fs_ops::write_atomic(&path, &bytes)?;
    // Le chemin n'est associé au document qu'après une écriture réussie.
    let display = path.display().to_string();
    recent.touch(&path);
    let known = crate::document::Fingerprint::of(&bytes);
    let doc_id = registry.rebind_known(doc_id, path, Some(known));
    Ok(Some(SavedAs {
        doc_id,
        path: display,
    }))
}

/// E2 (0.4.0) : textes du dialogue « Enregistrer sous » d'un document PMD.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PmdSaveAsText {
    pub title: String,
    pub pmd_filter_name: String,
    pub markdown_filter_name: String,
}

/// E2, X5 (0.4.0) : format d'un « Enregistrer sous » de document PMD, d'après le nom
/// choisi : `.md` et `.markdown` seulement → Markdown (le corps seul, comme
/// `save_file_as`) ; `.pmd` → PMD ; tout autre nom (sans extension, `.txt`,
/// « rapport.v2 ») → PMD, `.pmd` ajouté au nom entier (le format du document, sans
/// perte). Un nom complété qui existe déjà est refusé, jamais remplacé sans question.
fn pmd_save_as_target(chosen: PathBuf) -> AppResult<(PathBuf, &'static str)> {
    let is = |e: &str| {
        chosen
            .extension()
            .and_then(|x| x.to_str())
            .is_some_and(|x| x.eq_ignore_ascii_case(e))
    };
    if is("md") || is("markdown") {
        return Ok((chosen, "markdown"));
    }
    if is("pmd") {
        return Ok((chosen, "pmd"));
    }
    let mut name = chosen
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    name.push(".pmd");
    let target = chosen.with_file_name(name);
    fs_ops::refuse_completed_name_if_taken(&chosen, &target)?;
    Ok((target, "pmd"))
}

/// E2 (0.4.0) : chemin choisi, en attente de la réponse à la question des pertes.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PmdSaveAsPick {
    pub token: u64,
    /// `pmd` ou `markdown`.
    pub format: &'static str,
    /// Nom du fichier choisi (affichage).
    pub name: String,
    /// Pertes d'un enregistrement en Markdown (vide en PMD) : `assetImages`,
    /// `directives`, `attributes`, `style`, `fonts`, `form`, `comments`, `signature`.
    pub losses: Vec<&'static str>,
}

/// E2 (0.4.0) : chemins choisis dans « Enregistrer sous » d'un document PMD, par
/// jeton à usage unique (comme les ouvertures en attente, 6.3).
#[derive(Debug, Default)]
pub struct PendingSaveAs(PendingOpens);

impl PendingSaveAs {
    pub fn new() -> Self {
        Self::default()
    }
}

fn loss_name(loss: MarkdownLoss) -> &'static str {
    match loss {
        MarkdownLoss::AssetImages => "assetImages",
        MarkdownLoss::Directives => "directives",
        MarkdownLoss::Attributes => "attributes",
        MarkdownLoss::Style => "style",
        MarkdownLoss::Fonts => "fonts",
        MarkdownLoss::Form => "form",
        MarkdownLoss::Comments => "comments",
        MarkdownLoss::Signature => "signature",
    }
}

/// E2 (0.4.0) : « Enregistrer sous » d'un document PMD, premier temps : le dialogue
/// (filtres PMD et Markdown), sans rien écrire. Le front pose la question des pertes
/// (Markdown), puis appelle `pmd_save_as_write`. `None` : annulé.
#[tauri::command]
pub async fn pmd_save_as_pick(
    window: WebviewWindow,
    registry: State<'_, DocumentRegistry>,
    pending: State<'_, PendingSaveAs>,
    text: PmdSaveAsText,
    doc_id: DocId,
    suggested_name: String,
    body: String,
) -> AppResult<Option<PmdSaveAsPick>> {
    let doc = registry
        .pmd(doc_id)
        .ok_or_else(|| AppError::UnknownDocument {
            path: String::new(),
            detail: serde_json::to_string(&doc_id).unwrap_or_default(),
        })?;
    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .set_file_name(suggested_name)
        .add_filter(text.pmd_filter_name, PMD_EXTENSIONS)
        .add_filter(text.markdown_filter_name, MARKDOWN_EXTENSIONS)
        .blocking_save_file();
    let Some(fp) = picked else {
        return Ok(None);
    };
    pmd_save_as_pick_entry(
        &registry,
        &pending,
        &doc,
        doc_id,
        file_path_to_buf(fp)?,
        &body,
    )
    .map(Some)
}

/// Suite de `pmd_save_as_pick` après le dialogue (testable).
pub(crate) fn pmd_save_as_pick_entry(
    registry: &DocumentRegistry,
    pending: &PendingSaveAs,
    doc: &PmdDoc,
    doc_id: DocId,
    path: PathBuf,
    body: &str,
) -> AppResult<PmdSaveAsPick> {
    let (path, format) = pmd_save_as_target(path)?;
    if registry.find_same_file(&path, Some(doc_id)).is_some() {
        return Err(AppError::OpenInAnotherTab {
            path: path.display().to_string(),
        });
    }
    let losses = if format == "markdown" {
        crate::pmd_file::markdown_losses(&doc.opened, body)
            .into_iter()
            .map(loss_name)
            .collect()
    } else {
        Vec::new()
    };
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(PmdSaveAsPick {
        token: pending.0.add(&path),
        format,
        name,
        losses,
    })
}

/// E2 (0.4.0) : résultat de `pmd_save_as_write`.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum PmdSaveAsOutcome {
    /// Écrit. `pmd` absent : le document est désormais un document Markdown (corps
    /// seul) ; présent : toujours un document PMD, à son nouveau chemin.
    Saved {
        doc_id: DocId,
        path: String,
        pmd: Option<PmdInfo>,
    },
    Refused {
        refusal: PmdRefusal,
    },
}

/// E2 (0.4.0) : « Enregistrer sous » d'un document PMD, second temps : écriture au
/// chemin du jeton.
#[tauri::command]
pub async fn pmd_save_as_write(
    registry: State<'_, DocumentRegistry>,
    recent: State<'_, RecentFiles>,
    pending: State<'_, PendingSaveAs>,
    doc_id: DocId,
    token: u64,
    body: String,
) -> AppResult<PmdSaveAsOutcome> {
    let path = pending.0.take(token).ok_or(AppError::UnknownPendingOpen {
        path: String::new(),
    })?;
    let outcome = pmd_save_as_write_entry(&registry, doc_id, path.clone(), &body)?;
    if matches!(outcome, PmdSaveAsOutcome::Saved { .. }) {
        recent.touch(&path);
    }
    Ok(outcome)
}

/// Corps de `pmd_save_as_write` (testable). En PMD : même tête et même queue que le
/// fichier ouvert, même vérification que `save_pmd`. En Markdown : le corps seul, en
/// UTF-8, LF, sans BOM ; le document devient un document Markdown. Le chemin n'est
/// associé au document qu'après une écriture réussie (règle 1).
pub(crate) fn pmd_save_as_write_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    path: PathBuf,
    body: &str,
) -> AppResult<PmdSaveAsOutcome> {
    let doc = registry
        .pmd(doc_id)
        .ok_or_else(|| AppError::UnknownDocument {
            path: path.display().to_string(),
            detail: serde_json::to_string(&doc_id).unwrap_or_default(),
        })?;
    // X5 : nom complété d'abord (il peut avoir été créé depuis la question des
    // pertes), puis l'onglet qui l'aurait déjà ouvert.
    let (path, format) = pmd_save_as_target(path)?;
    if registry.find_same_file(&path, Some(doc_id)).is_some() {
        return Err(AppError::OpenInAnotherTab {
            path: path.display().to_string(),
        });
    }
    let display = path.display().to_string();
    if format == "markdown" {
        let bytes = crate::document::encode(body, LineEnding::Lf, false);
        fs_ops::write_atomic(&path, &bytes)?;
        let known = crate::document::Fingerprint::of(&bytes);
        let doc_id = registry.rebind_known(Some(doc_id), path, Some(known));
        return Ok(PmdSaveAsOutcome::Saved {
            doc_id,
            path: display,
            pmd: None,
        });
    }
    let prepared = match crate::pmd_file::prepare_save(&doc.opened, body) {
        Ok(prepared) => prepared,
        Err(refusal) => {
            return Ok(PmdSaveAsOutcome::Refused {
                refusal: pmd_save_refusal(&doc.opened, &refusal),
            })
        }
    };
    let opened =
        crate::pmd_file::open(prepared.content.as_bytes()).map_err(|r| pmd_refusal(&path, r))?;
    let bytes = prepared.content.into_bytes();
    fs_ops::write_atomic(&path, &bytes)?;
    let known = crate::document::Fingerprint::of(&bytes);
    let info = pmd_info(&opened);
    registry.rebind_pmd(doc_id, path, known, PmdDoc::new(opened));
    Ok(PmdSaveAsOutcome::Saved {
        doc_id,
        path: display,
        pmd: Some(info),
    })
}

/// 6.11 : « Exporter sous » puis écriture de l'export (contenu produit par le
/// front). Le chemin est choisi ici ; l'extension du format est ajoutée si besoin ;
/// l'écriture est atomique ; le document (registre, référence, récents) n'est
/// jamais modifié. Renvoie le chemin écrit (affichage), ou `None` si l'utilisateur
/// annule.
#[tauri::command]
pub async fn export_file(
    window: WebviewWindow,
    registry: State<'_, DocumentRegistry>,
    text: FileDialogText,
    doc_id: Option<DocId>,
    format: crate::export::ExportFormat,
    suggested_name: String,
    content: String,
) -> AppResult<Option<String>> {
    // R1 : un contenu qui n'a pas la forme du format est refusé avant le dialogue
    // (vérifié de nouveau par `write_export`, juste avant l'écriture).
    format.check_content("", &content)?;
    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .set_file_name(crate::export::suggested_name(&suggested_name, format))
        .add_filter(text.filter_name, format.accepted());
    if let Some(dir) = crate::export::start_dir(&registry, doc_id) {
        dialog = dialog.set_directory(dir);
    }
    let Some(fp) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = crate::export::export_target(file_path_to_buf(fp)?, format)?;
    crate::export::write_export(&registry, &path, format, &content)?;
    log::info!("export : écrit ({})", format.extension());
    Ok(Some(path.display().to_string()))
}

/// X1 (0.4.0) : résultat de `export_pmd_pdf`.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum PmdPdfOutcome {
    Written {
        path: String,
    },
    /// Le corps ne passerait pas la vérification de l'enregistrement : mêmes raisons
    /// et mêmes lignes ; aucun dialogue, rien d'écrit.
    Refused {
        refusal: PmdRefusal,
    },
    Cancelled,
}

/// X1 (0.4.0, décision 13) : export PDF fidèle d'un document PMD ouvert, avec le corps
/// ACTUEL de l'éditeur (modifié ou non, enregistré ou non). Le PDF est produit avant
/// le dialogue (un refus n'en ouvre aucun), puis écrit atomiquement ; le document, sa
/// référence, son état « modifié » et les récents ne changent pas.
#[tauri::command]
pub async fn export_pmd_pdf(
    window: WebviewWindow,
    registry: State<'_, DocumentRegistry>,
    text: FileDialogText,
    doc_id: DocId,
    body: String,
    suggested_name: String,
) -> AppResult<PmdPdfOutcome> {
    let pdf = match pmd_pdf_entry(&registry, doc_id, &body)? {
        Ok(pdf) => pdf,
        Err(refusal) => return Ok(PmdPdfOutcome::Refused { refusal }),
    };
    let format = crate::export::ExportFormat::Pdf;
    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .set_file_name(crate::export::suggested_name(&suggested_name, format))
        .add_filter(text.filter_name, format.accepted());
    if let Some(dir) = crate::export::start_dir(&registry, Some(doc_id)) {
        dialog = dialog.set_directory(dir);
    }
    let Some(fp) = dialog.blocking_save_file() else {
        return Ok(PmdPdfOutcome::Cancelled);
    };
    let path = crate::export::export_target(file_path_to_buf(fp)?, format)?;
    crate::export::write_pdf(&registry, &path, &pdf)?;
    log::info!("export : écrit (pdf fidèle d'un PMD)");
    Ok(PmdPdfOutcome::Written {
        path: path.display().to_string(),
    })
}

/// Production du PDF (testable, sans dialogue ni écriture).
///
/// - Fichier en lecture seule (commentaires, signature) : son corps ne change pas ;
///   le PDF est celui du fichier tel qu'il est (`prepare_save` refuserait).
/// - Sinon : même vérification que `save_pmd` (`prepare_save` : enveloppe, `parse`,
///   `check`, mise en page, `layout` réenregistrée si le corps a changé ou si elle est
///   périmée) ; un refus a les mêmes raisons et les mêmes lignes.
/// - Section `layout` : peinte si elle est à jour (comme `pmd pdf`), réenregistrée en
///   mémoire sinon ; jamais écrite dans le `.pmd`.
pub(crate) fn pmd_pdf_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    body: &str,
) -> AppResult<Result<Vec<u8>, PmdRefusal>> {
    let doc = registry
        .pmd(doc_id)
        .ok_or_else(|| AppError::UnknownDocument {
            path: String::new(),
            detail: serde_json::to_string(&doc_id).unwrap_or_default(),
        })?;
    let opened = &doc.opened;
    let parts = &opened.parts;
    let src = if opened.is_editable() {
        match crate::pmd_file::prepare_save(opened, body) {
            Ok(prepared) => prepared.content,
            Err(refusal) => return Ok(Err(pmd_save_refusal(opened, &refusal))),
        }
    } else {
        crate::pmd_file::assemble(&parts.head, &parts.body, &parts.tail)
    };
    let produced = match crate::pmd_file::pdf(src.as_bytes()) {
        Err(PreviewError::StaleLayout(_)) => crate::pmd_file::with_recorded_layout(&src)
            .and_then(|recorded| crate::pmd_file::pdf(recorded.as_bytes())),
        other => other,
    };
    Ok(produced.map_err(pdf_refusal))
}

/// Refus d'un PDF que `pmd-layout` ne produit pas : `invalid`, avec les problèmes.
fn pdf_refusal(error: PreviewError) -> PmdRefusal {
    let problems = match error {
        PreviewError::Refused(_) => Vec::new(),
        PreviewError::Invalid(problems) => problems.iter().map(PmdProblem::from).collect(),
        PreviewError::Layout(problem) | PreviewError::StaleLayout(problem) => {
            vec![PmdProblem::from(&problem)]
        }
    };
    PmdRefusal {
        reason: "invalid",
        problems,
    }
}

/// P5 (0.5.0, décision D1) : nouvel export PDF d'un document Markdown, par
/// `pmd-layout`, sur les trois systèmes. Le front produit le document PMD en mémoire
/// (`producePmd`, page du PDF : `PDF_PAGE`), après la question des pertes et ses
/// propres refus (caractère sans glyphe, imbrication) ; Rust le vérifie et le met en
/// page AVANT le dialogue (un refus n'en ouvre aucun), puis écrit le PDF atomiquement.
/// Le document PMD n'est jamais écrit ; le document de l'onglet n'est ni lu ni
/// modifié (`doc_id` ne sert qu'au dossier du dialogue) : registre, référence, état
/// « modifié » et récents inchangés.
#[tauri::command]
pub async fn export_markdown_pdf(
    window: WebviewWindow,
    registry: State<'_, DocumentRegistry>,
    text: FileDialogText,
    doc_id: Option<DocId>,
    pmd: String,
    suggested_name: String,
) -> AppResult<PmdPdfOutcome> {
    let pdf = match markdown_pdf_entry(&pmd) {
        Ok(pdf) => pdf,
        Err(refusal) => {
            log::info!(
                "export : PDF refusé ({} problème(s))",
                refusal.problems.len()
            );
            return Ok(PmdPdfOutcome::Refused { refusal });
        }
    };
    let format = crate::export::ExportFormat::Pdf;
    let mut dialog = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .set_file_name(crate::export::suggested_name(&suggested_name, format))
        .add_filter(text.filter_name, format.accepted());
    if let Some(dir) = crate::export::start_dir(&registry, doc_id) {
        dialog = dialog.set_directory(dir);
    }
    let Some(fp) = dialog.blocking_save_file() else {
        return Ok(PmdPdfOutcome::Cancelled);
    };
    let path = crate::export::export_target(file_path_to_buf(fp)?, format)?;
    crate::export::write_pdf(&registry, &path, &pdf)?;
    log::info!("export : écrit (pdf d'un document Markdown)");
    Ok(PmdPdfOutcome::Written {
        path: path.display().to_string(),
    })
}

/// UP2 (0.5.1) : vérifie s'il existe une version plus récente, avec le choix de
/// l'utilisateur (U1 : le front ne l'appelle qu'après son accord). Une seule
/// vérification par lancement ; une erreur donne `Failed`, sans détail (U2).
#[tauri::command]
pub async fn update_check(
    app: AppHandle,
    state: State<'_, crate::update::UpdateState>,
    mode: crate::update::UpdateMode,
) -> AppResult<crate::update::UpdateStatus> {
    let kind = crate::update::current_install_kind();
    Ok(crate::update::check_once(&app, &state, mode, kind, crate::update::CHECK_TIMEOUT).await)
}

/// UP2 (0.5.1) : installe la mise à jour prête et redémarre Celvrite. Le front ne
/// l'appelle qu'après le clic « Mettre à jour et redémarrer » et les questions de
/// fermeture (décision 13, règle 5).
#[tauri::command]
pub async fn update_install(
    app: AppHandle,
    state: State<'_, crate::update::UpdateState>,
) -> AppResult<crate::update::UpdateInstallOutcome> {
    Ok(crate::update::install(&app, &state).await)
}

/// UF1 (0.5.1) : ouvre dans le navigateur la page de la release annoncée à ce lancement
/// (bandeaux, échec d'installation, décision 11). Aucun argument : le front ne peut
/// faire ouvrir aucune autre adresse. `false` : rien d'annoncé, ou navigateur non lancé.
#[tauri::command]
pub async fn update_open_page(state: State<'_, crate::update::UpdateState>) -> AppResult<bool> {
    Ok(match crate::update::announced_page(&state).await {
        Some(page) => crate::update::open_in_browser(&page),
        None => {
            log::warn!("mise à jour : page demandée sans version annoncée");
            false
        }
    })
}

/// I2 (0.5.0) : résultat de `check_markdown_pdf`.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum MarkdownPdfCheck {
    /// Le document se met en page : le PDF sera produit à l'écriture.
    Ok,
    /// Refus de `pmd-layout` (caractère, écriture, image...) : rien ne sera écrit.
    Refused { refusal: PmdRefusal },
}

/// I2 (0.5.0, décision D2) : vérifie que le document PMD du nouvel export se met en
/// page, sans dialogue ni écriture. Le front l'appelle AVANT la question des pertes :
/// l'ordre est refus, puis question, puis « Exporter sous », puis écriture. Le PDF
/// n'est pas gardé : `export_markdown_pdf` le refait à partir du même texte (même
/// entrée, même résultat ; environ 60 ms pour 66 pages), ce qui évite de garder un
/// PDF en mémoire entre deux commandes. Un refus à ce second passage reste traité.
#[tauri::command]
pub async fn check_markdown_pdf(pmd: String) -> AppResult<MarkdownPdfCheck> {
    Ok(check_markdown_pdf_entry(&pmd))
}

pub(crate) fn check_markdown_pdf_entry(pmd: &str) -> MarkdownPdfCheck {
    match markdown_pdf_entry(pmd) {
        Ok(_) => MarkdownPdfCheck::Ok,
        Err(refusal) => {
            log::info!(
                "export : PDF refusé à la vérification ({} problème(s))",
                refusal.problems.len()
            );
            MarkdownPdfCheck::Refused { refusal }
        }
    }
}

/// Production du PDF du nouvel export (testable, sans dialogue ni écriture) : mêmes
/// fonctions et même ordre que `pmd pdf` (`pmd_file::pdf`), donc le même PDF octet
/// pour octet. Fichier refusé, non valide ou non mis en page (caractère sans glyphe,
/// image SVG non dessinée...) : refus `invalid`, rien n'est produit.
pub(crate) fn markdown_pdf_entry(pmd: &str) -> Result<Vec<u8>, PmdRefusal> {
    crate::pmd_file::pdf(pmd.as_bytes()).map_err(pdf_refusal)
}

/// X2 (0.4.0) : ce que l'export HTML du corps perd d'un PMD (annoncé dans la question
/// des pertes de l'export), et le `title` de ses métadonnées (titre de la page).
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PmdExportInfo {
    pub losses: Vec<&'static str>,
    pub title: Option<String>,
}

#[tauri::command]
pub async fn pmd_export_info(
    registry: State<'_, DocumentRegistry>,
    doc_id: DocId,
    body: String,
) -> AppResult<PmdExportInfo> {
    pmd_export_info_entry(&registry, doc_id, &body)
}

pub(crate) fn pmd_export_info_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    body: &str,
) -> AppResult<PmdExportInfo> {
    let doc = registry
        .pmd(doc_id)
        .ok_or_else(|| AppError::UnknownDocument {
            path: String::new(),
            detail: serde_json::to_string(&doc_id).unwrap_or_default(),
        })?;
    Ok(PmdExportInfo {
        losses: crate::pmd_file::markdown_losses(&doc.opened, body)
            .into_iter()
            .map(loss_name)
            .collect(),
        title: crate::pmd_file::meta_title(&doc.opened),
    })
}

/// Le front n'a plus besoin de ce document (onglet fermé, ou autre fichier ouvert
/// dans l'onglet). Sans effet si l'identifiant est inconnu.
/// Commande synchrone : une simple suppression dans une table, rien de bloquant.
#[tauri::command]
pub fn release_document(registry: State<'_, DocumentRegistry>, doc_id: DocId) {
    registry.release(doc_id);
}

/// Dialogue « Enregistrer les modifications ? » à trois boutons.
#[tauri::command]
pub async fn ask_unsaved_changes(window: WebviewWindow, text: UnsavedDialogText) -> UnsavedChoice {
    let result = window
        .dialog()
        .message(text.message)
        .title(text.title)
        .kind(MessageDialogKind::Warning)
        .parent(&window)
        .buttons(MessageDialogButtons::YesNoCancelCustom(
            text.save.clone(),
            text.discard.clone(),
            text.cancel,
        ))
        .blocking_show_with_result();
    map_unsaved_result(&result, &text.save, &text.discard)
}

/// Image choisie : la chaîne à insérer dans le Markdown, et si c'est une URI
/// absolue (`file:///`, autre lecteur sous Windows) plutôt qu'un chemin relatif.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChosenImage {
    pub markdown_path: String,
    pub absolute: bool,
}

/// Dialogue « Choisir une image » ouvert par Rust, dans le dossier du document.
///
/// Rust ne lit PAS l'image et n'écrit rien : il renvoie seulement la chaîne à
/// insérer (chemin relatif au dossier du document, voir `paths.rs`). Le document
/// doit avoir un chemin connu du registre (sinon `documentNotSaved`). Dialogue
/// annulé : `None`, sans erreur.
#[tauri::command]
pub async fn choose_image(
    window: WebviewWindow,
    registry: State<'_, DocumentRegistry>,
    text: FileDialogText,
    doc_id: Option<DocId>,
) -> AppResult<Option<ChosenImage>> {
    let doc_path =
        doc_id
            .and_then(|id| registry.path_of(id))
            .ok_or(AppError::DocumentNotSaved {
                path: String::new(),
            })?;
    let doc_dir = doc_path
        .parent()
        .map(std::path::Path::to_path_buf)
        .ok_or_else(|| AppError::InvalidPath {
            path: doc_path.display().to_string(),
        })?;

    let picked = window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title(text.title)
        .set_directory(&doc_dir)
        .add_filter(text.filter_name, IMAGE_EXTENSIONS)
        .blocking_pick_file();

    let Some(fp) = picked else {
        return Ok(None);
    };
    let image = file_path_to_buf(fp)?;
    let (markdown_path, absolute) = paths::image_link(&doc_dir, &image).into_parts();
    Ok(Some(ChosenImage {
        markdown_path,
        absolute,
    }))
}

/// Corps binaire de la réponse de `read_image` : `[longueur du type : 1 octet]`,
/// `[type MIME en ASCII]`, puis les octets de l'image. Un tableau JSON de nombres
/// serait plusieurs fois plus lourd (jusqu'à 20 Mo d'image).
fn image_response_body(image: &fs_ops::ImageData) -> Vec<u8> {
    let mime = image.mime.as_bytes();
    let mut body = Vec::with_capacity(1 + mime.len() + image.bytes.len());
    // Les types de `image::sniff` font moins de 256 octets.
    body.push(u8::try_from(mime.len()).unwrap_or(u8::MAX));
    body.extend_from_slice(mime);
    body.extend_from_slice(&image.bytes);
    body
}

/// Lit une image du document pour l'afficher en mode formaté (5.5). `target` est la
/// destination écrite dans le Markdown (relative, absolue ou `file:///`) ; une cible
/// relative est résolue depuis le dossier du document, que Rust tient du registre
/// (`docId`), jamais d'un chemin envoyé par le front. Contrôles (`paths.rs`,
/// `fs_ops::read_image`) : chemin réseau refusé sans accès, extension, taille
/// (20 Mo), signature. Réponse binaire : voir `image_response_body`.
#[tauri::command]
pub async fn read_image(
    registry: State<'_, DocumentRegistry>,
    doc_id: Option<DocId>,
    target: String,
) -> AppResult<tauri::ipc::Response> {
    let doc_dir = doc_id
        .and_then(|id| registry.path_of(id))
        .and_then(|p| p.parent().map(std::path::Path::to_path_buf));
    let path = match paths::resolve_image_target(doc_dir.as_deref(), &target) {
        paths::ImageTarget::Local(path) => path,
        paths::ImageTarget::NeedsDocument => {
            return Err(AppError::DocumentNotSaved {
                path: String::new(),
            })
        }
        paths::ImageTarget::Network => return Err(AppError::NetworkPathRefused { path: target }),
        paths::ImageTarget::NotLocal => return Err(AppError::ImageNotLocal { path: target }),
    };
    // Lecture (jusqu'à 20 Mo) hors du fil d'exécution des commandes.
    let image = tauri::async_runtime::spawn_blocking(move || fs_ops::read_image(&path))
        .await
        .map_err(|e| AppError::Io {
            path: String::new(),
            detail: e.to_string(),
        })??;
    Ok(tauri::ipc::Response::new(image_response_body(&image)))
}

/// Image déposée sur la fenêtre (5.6) : chaîne à insérer, calculée comme pour
/// `choose_image` (chemin relatif au dossier du document, URI `file:///` sur un autre
/// lecteur). Document jamais enregistré : URI `file:///` absolue. Mêmes contrôles
/// que `read_image` (chemin réseau refusé, extension, 20 Mo, signature). L'identifiant
/// est à usage unique ; le front n'a jamais vu le chemin.
#[tauri::command]
pub async fn insert_dropped_image(
    registry: State<'_, DocumentRegistry>,
    drops: State<'_, DropRegistry>,
    doc_id: Option<DocId>,
    drop_id: u64,
) -> AppResult<ChosenImage> {
    let image = drops
        .take(drop_id, DroppedKind::Image)
        .ok_or(AppError::UnknownDrop {
            path: String::new(),
        })?;
    let checked = image.clone();
    tauri::async_runtime::spawn_blocking(move || fs_ops::check_image(&checked))
        .await
        .map_err(|e| AppError::Io {
            path: String::new(),
            detail: e.to_string(),
        })??;
    let doc_dir = doc_id
        .and_then(|id| registry.path_of(id))
        .and_then(|p| p.parent().map(std::path::Path::to_path_buf));
    let (markdown_path, absolute) = match doc_dir {
        Some(dir) => paths::image_link(&dir, &image).into_parts(),
        None => (paths::image_uri(&image), true),
    };
    Ok(ChosenImage {
        markdown_path,
        absolute,
    })
}

/// Fichier Markdown déposé (5.6) : ouvert par le même chemin que « Ouvrir »
/// (registre, onglet déjà ouvert reconnu, fichiers récents).
#[tauri::command]
pub async fn open_dropped(
    registry: State<'_, DocumentRegistry>,
    recent: State<'_, RecentFiles>,
    pending: State<'_, PendingOpens>,
    drops: State<'_, DropRegistry>,
    drop_id: u64,
) -> AppResult<OpenOutcome> {
    let path = drops
        .take(drop_id, DroppedKind::Markdown)
        .ok_or(AppError::UnknownDrop {
            path: String::new(),
        })?;
    let outcome = open_path(&registry, Some(&pending), path.clone())?;
    touch_if_opened(&recent, &path, &outcome);
    Ok(outcome)
}

/// Fichiers récents : seulement une ouverture réelle (pas une question en attente).
fn touch_if_opened(recent: &RecentFiles, path: &std::path::Path, outcome: &OpenOutcome) {
    if !matches!(outcome, OpenOutcome::TooLarge { .. }) {
        recent.touch(path);
    }
}

/// 6.7 : état du fichier d'un document sur le disque (`null` : rien à dire).
#[tauri::command]
pub async fn file_status(
    registry: State<'_, DocumentRegistry>,
    doc_id: DocId,
) -> AppResult<Option<crate::watch::FileStatus>> {
    let status = crate::watch::disk_status(&registry, doc_id);
    if let Some(status) = &status {
        // Retenu comme signalé : le fil de surveillance ne le renverra pas.
        let disk = status
            .stamp
            .as_deref()
            .and_then(crate::document::Fingerprint::from_hex);
        registry.report(doc_id, status.state, disk);
    }
    Ok(status)
}

/// 6.7 : résultat d'un rechargement.
#[derive(Debug, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ReloadOutcome {
    /// Relu (mêmes règles que « Ouvrir » : UTF-8, BOM, fins de ligne).
    Reloaded(ReloadedFile),
    /// Plus de 20 Mo : rien n'est lu sans confirmation (garde de 6.3).
    TooLarge { size: u64 },
}

/// 6.7 : fichier relu, et l'empreinte des octets lus.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReloadedFile {
    #[serde(flatten)]
    pub file: OpenedFile,
    pub stamp: String,
}

/// 6.7 : relit le fichier d'un document ouvert (même identifiant). Un fichier qui
/// n'est plus en UTF-8 est refusé (`invalidEncoding`) : le front garde son texte.
///
/// La référence du document (ce que MarkLite a lu) ne change PAS ici : le front
/// peut encore renoncer à charger ce contenu (l'utilisateur a tapé entre-temps).
/// Il confirme par `confirm_reload` une fois le contenu chargé ; sinon, la
/// modification extérieure reste signalée et ne peut pas être écrasée en silence.
#[tauri::command]
pub async fn reload_file(
    registry: State<'_, DocumentRegistry>,
    doc_id: DocId,
    allow_large: bool,
) -> AppResult<ReloadOutcome> {
    reload_entry(&registry, doc_id, allow_large)
}

pub(crate) fn reload_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    allow_large: bool,
) -> AppResult<ReloadOutcome> {
    let path = path_for(registry, doc_id)?;
    if registry.pmd(doc_id).is_some() {
        return reload_pmd(registry, doc_id, path, allow_large);
    }
    if !allow_large {
        let size = std::fs::metadata(&path)
            .map_err(|e| AppError::from_io(&path, &e))?
            .len();
        if large::needs_confirmation(size) {
            return Ok(ReloadOutcome::TooLarge { size });
        }
    }
    let (doc, known) = fs_ops::read_document_known(&path)?;
    Ok(ReloadOutcome::Reloaded(ReloadedFile {
        file: OpenedFile {
            doc_id,
            path: path.display().to_string(),
            content: doc.content,
            line_ending: doc.line_ending,
            has_bom: doc.has_bom,
            mixed_line_endings: doc.mixed_line_endings,
            lone_cr: doc.lone_cr,
            pmd: None,
        },
        stamp: known.to_hex(),
    }))
}

/// 0.4.0 : relit un document PMD (même identifiant) : nouvelles parties et nouvel
/// aperçu dans le registre ; refus comme à l'ouverture (le front garde alors son
/// contenu). Garde de taille sur le corps.
fn reload_pmd(
    registry: &DocumentRegistry,
    doc_id: DocId,
    path: PathBuf,
    allow_large: bool,
) -> AppResult<ReloadOutcome> {
    let (bytes, known) = fs_ops::read_bytes_known(&path)?;
    let size = pmd_body_size(&bytes);
    if !allow_large && large::needs_confirmation(size) {
        return Ok(ReloadOutcome::TooLarge { size });
    }
    let opened = crate::pmd_file::open(&bytes).map_err(|r| pmd_refusal(&path, r))?;
    let info = pmd_info(&opened);
    let content = opened.parts.body.clone();
    registry.set_pmd(doc_id, PmdDoc::new(opened));
    Ok(ReloadOutcome::Reloaded(ReloadedFile {
        file: OpenedFile {
            doc_id,
            path: path.display().to_string(),
            content,
            line_ending: LineEnding::Lf,
            has_bom: false,
            mixed_line_endings: false,
            lone_cr: false,
            pmd: Some(info),
        },
        stamp: known.to_hex(),
    }))
}

/// 0.4.0 (V1) : ce que l'aperçu peut montrer.
#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum PmdPreview {
    /// Pages prêtes ; chacune se demande par `pmd_page` avec `key` (0 : le fichier
    /// enregistré ; sinon le corps modifié, E1). Taille d'une page en points.
    Pages {
        count: usize,
        width_pt: String,
        height_pt: String,
        key: u32,
    },
    /// Pas d'aperçu : fichier non valide (`invalid`), mise en page impossible
    /// (`layout`, par exemple `missing-glyph` ou `no-font`), section `layout` périmée
    /// (`staleLayout`), ou enveloppe illisible (`refused`). E1 : corps modifié qui ne
    /// pourrait pas être enregistré : `invalid` (dont une ligne `%PMD:`, code
    /// `marker-line`) ou `layout` (`layout` non réenregistrable).
    Unavailable {
        reason: String,
        problems: Vec<PmdProblem>,
    },
}

/// 0.4.0 (V1) : aperçu d'un document PMD : nombre de pages (mise en page calculée une
/// fois, gardée côté Rust), ou pourquoi il n'y en a pas. E1 : `body` est le corps
/// modifié dans l'éditeur, pas encore enregistré (absent, ou égal au corps lu :
/// l'aperçu du fichier).
#[tauri::command]
pub async fn pmd_preview(
    registry: State<'_, DocumentRegistry>,
    doc_id: DocId,
    body: Option<String>,
) -> AppResult<PmdPreview> {
    pmd_preview_entry(&registry, doc_id, body.as_deref())
}

fn preview_unavailable(error: &PreviewError) -> PmdPreview {
    let (reason, problems) = match error {
        PreviewError::Refused(_) => ("refused", Vec::new()),
        PreviewError::Invalid(problems) => {
            ("invalid", problems.iter().map(PmdProblem::from).collect())
        }
        PreviewError::Layout(problem) => ("layout", vec![PmdProblem::from(problem)]),
        PreviewError::StaleLayout(problem) => ("staleLayout", vec![PmdProblem::from(problem)]),
    };
    PmdPreview::Unavailable {
        reason: reason.to_string(),
        problems,
    }
}

pub(crate) fn pmd_preview_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    body: Option<&str>,
) -> AppResult<PmdPreview> {
    let doc = registry
        .pmd(doc_id)
        .ok_or_else(|| AppError::PmdPageMissing {
            path: String::new(),
            detail: String::new(),
        })?;
    let pages_of = |pages: &crate::registry::PmdPages, key: u32| PmdPreview::Pages {
        count: pages.pages.len(),
        width_pt: pages.width_pt.clone(),
        height_pt: pages.height_pt.clone(),
        key,
    };
    // Un document en lecture seule ne change pas ; un corps identique au fichier lu
    // montre le fichier.
    let modified = body.filter(|b| doc.opened.is_editable() && *b != doc.opened.parts.body);
    let Some(body) = modified else {
        return Ok(match doc.pages() {
            Ok(pages) => pages_of(&pages, 0),
            Err(error) => preview_unavailable(&error),
        });
    };
    let draft = doc.draft(body);
    Ok(match &draft.result {
        Ok(pages) => pages_of(pages, draft.key),
        Err(DraftError::Preview(error)) => preview_unavailable(error),
        Err(DraftError::Refused(refusal)) => {
            let refusal = pmd_save_refusal(&doc.opened, refusal);
            let reason = if refusal.reason == "layoutNotRecorded" {
                "layout"
            } else {
                "invalid"
            };
            PmdPreview::Unavailable {
                reason: reason.to_string(),
                problems: refusal.problems,
            }
        }
    })
}

/// 0.4.0 (V1) : une page de l'aperçu (de 0), en SVG nettoyé (`pmd_svg.rs`), envoyée à
/// la demande : jamais tout le document d'un coup (environ 190 Ko par page).
/// E1 : `key` est celle que `pmd_preview` a donnée (une clé périmée : page absente).
#[tauri::command]
pub async fn pmd_page(
    registry: State<'_, DocumentRegistry>,
    doc_id: DocId,
    key: u32,
    index: u32,
) -> AppResult<String> {
    pmd_page_entry(&registry, doc_id, key, index as usize)
}

pub(crate) fn pmd_page_entry(
    registry: &DocumentRegistry,
    doc_id: DocId,
    key: u32,
    index: usize,
) -> AppResult<String> {
    let missing = || AppError::PmdPageMissing {
        path: String::new(),
        detail: index.to_string(),
    };
    let doc = registry.pmd(doc_id).ok_or_else(missing)?;
    let pages = doc.pages_for(key).ok_or_else(missing)?;
    pages.pages.get(index).cloned().ok_or_else(missing)
}

/// 6.7 : le contenu relu (`stamp`) est chargé dans l'onglet : il devient la
/// référence du document. Empreinte invalide ou document inconnu : sans effet.
#[tauri::command]
pub fn confirm_reload(registry: State<'_, DocumentRegistry>, doc_id: DocId, stamp: String) {
    if let Some(known) = crate::document::Fingerprint::from_hex(&stamp) {
        registry.set_known(doc_id, known);
    }
}

/// 6.8 : copie de récupération du document de l'onglet `key` (jamais dans le
/// fichier du document ; ne marque rien « enregistré »).
#[tauri::command]
pub async fn recovery_save(
    registry: State<'_, DocumentRegistry>,
    store: State<'_, RecoveryStore>,
    key: u32,
    copy: CopyRequest,
) -> AppResult<()> {
    store.save(&registry, key, copy)
}

/// 6.8 : efface la copie de l'onglet `key` (enregistré, fermé, plus modifié).
#[tauri::command]
pub fn recovery_clear(store: State<'_, RecoveryStore>, key: u32) {
    store.clear(key);
}

/// 6.8 : copies laissées par une instance arrêtée sans fermeture normale.
#[tauri::command]
pub async fn recovery_pending(store: State<'_, RecoveryStore>) -> AppResult<Vec<RecoveryItem>> {
    Ok(store.pending())
}

/// 6.8 : « Récupérer » la copie `id` dans l'onglet `key`.
#[tauri::command]
pub async fn recovery_restore(
    registry: State<'_, DocumentRegistry>,
    store: State<'_, RecoveryStore>,
    id: u64,
    key: u32,
) -> AppResult<Recovered> {
    store.restore(&registry, id, key)
}

/// 6.8 : « Ignorer » : la copie `id` est effacée.
#[tauri::command]
pub fn recovery_discard(store: State<'_, RecoveryStore>, id: u64) {
    store.discard(id);
}

/// 6.4 : menu de l'application sous macOS (« Quitter », Cmd+Q, passe par la
/// question de fermeture). Libellé fourni par le front. Ailleurs : rien.
#[tauri::command]
pub fn install_app_menu(app: AppHandle, quit_label: String) {
    if let Err(err) = crate::menu::install(&app, &quit_label) {
        log::warn!("menu : non installé ({err})");
    }
}

/// 6.1 / 6.2 : fichiers reçus du système (arguments, second lancement, macOS) pas
/// encore annoncés. Chacun n'est renvoyé qu'une fois (voir `launch.rs`).
#[tauri::command]
pub fn pending_launch_files(launch: State<'_, LaunchQueue>) -> Vec<LaunchItem> {
    launch.take_waiting()
}

/// 6.1 : ouvre un fichier reçu du système, par le même chemin que « Ouvrir ».
#[tauri::command]
pub async fn open_launched(
    registry: State<'_, DocumentRegistry>,
    recent: State<'_, RecentFiles>,
    pending: State<'_, PendingOpens>,
    launch: State<'_, LaunchQueue>,
    id: u64,
) -> AppResult<OpenOutcome> {
    open_launched_entry(&registry, &recent, &pending, &launch, id)
}

/// Corps de `open_launched`, sans `State` (testable). Identifiant inconnu ou déjà
/// utilisé : `UnknownPendingOpen` (« cette ouverture n'est plus disponible »).
pub(crate) fn open_launched_entry(
    registry: &DocumentRegistry,
    recent: &RecentFiles,
    pending: &PendingOpens,
    launch: &LaunchQueue,
    id: u64,
) -> AppResult<OpenOutcome> {
    let path = launch.take(id).ok_or(AppError::UnknownPendingOpen {
        path: String::new(),
    })?;
    let outcome = open_path(registry, Some(pending), path.clone())?;
    touch_if_opened(recent, &path, &outcome);
    Ok(outcome)
}

/// 6.3 : lecture d'un gros fichier après confirmation (jeton de `TooLarge`, à
/// usage unique). Même suite que « Ouvrir » (registre, fichiers récents).
#[tauri::command]
pub async fn open_large(
    registry: State<'_, DocumentRegistry>,
    recent: State<'_, RecentFiles>,
    pending: State<'_, PendingOpens>,
    token: u64,
) -> AppResult<OpenOutcome> {
    let path = pending.take(token).ok_or(AppError::UnknownPendingOpen {
        path: String::new(),
    })?;
    let outcome = open_path(&registry, None, path.clone())?;
    recent.touch(&path);
    Ok(outcome)
}

/// Dialogue de confirmation à deux boutons (ex. avertissement avant le mode
/// formaté). Renvoie `true` si l'utilisateur confirme ; fermer le dialogue = annuler.
#[tauri::command]
pub async fn ask_confirm(window: WebviewWindow, text: ConfirmDialogText) -> bool {
    window
        .dialog()
        .message(text.message)
        .title(text.title)
        .kind(MessageDialogKind::Warning)
        .parent(&window)
        .buttons(MessageDialogButtons::OkCancelCustom(
            text.confirm,
            text.cancel,
        ))
        .blocking_show()
}

/// Question dont une seule réponse est risquée (6.7 « Recharger (perdre mes
/// modifications) », 6.8 « Ignorer », qui efface une copie de récupération).
///
/// Trois boutons : `safe` (premier, bouton par défaut sous Windows et macOS : Entrée),
/// `risky`, et `later` (« Décider plus tard », « Plus tard »). Seul un clic explicite
/// sur `risky` le choisit. Échap et la fermeture du dialogue donnent `later`, qui ne
/// perd rien.
///
/// Pourquoi pas deux boutons : vérifié dans l'application compilée (Linux, GTK),
/// avec `OkCancelCustom(sûr, risqué)`, Échap active le SECOND bouton (réponse GTK
/// `CANCEL` de rfd 0.18) : Échap rechargeait le fichier et perdait les
/// modifications. Avec `YesNoCancelCustom`, le bouton risqué a la réponse `NO`,
/// jamais donnée par Échap, sur les trois systèmes (Windows : `IDCANCEL`, macOS :
/// pas de bouton « Cancel »).
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ChoiceDialogText {
    pub title: String,
    pub message: String,
    pub safe: String,
    pub risky: String,
    pub later: String,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Choice {
    Safe,
    Risky,
    Later,
}

#[tauri::command]
pub async fn ask_choice(window: WebviewWindow, text: ChoiceDialogText) -> Choice {
    let result = window
        .dialog()
        .message(text.message)
        .title(text.title)
        .kind(MessageDialogKind::Warning)
        .parent(&window)
        .buttons(MessageDialogButtons::YesNoCancelCustom(
            text.safe.clone(),
            text.risky.clone(),
            text.later,
        ))
        .blocking_show_with_result();
    map_choice(&result, &text.safe, &text.risky)
}

/// Seul le libellé exact du bouton risqué le choisit ; le bouton sûr (ou `Yes`)
/// donne `Safe` ; tout le reste (« plus tard », Échap, croix, `Cancel`...) `Later`.
fn map_choice(result: &MessageDialogResult, safe: &str, risky: &str) -> Choice {
    match result {
        MessageDialogResult::Custom(label) if label == risky => Choice::Risky,
        MessageDialogResult::Custom(label) if label == safe => Choice::Safe,
        MessageDialogResult::Yes => Choice::Safe,
        _ => Choice::Later,
    }
}

/// Selon la plateforme, le plugin renvoie soit `Yes`/`No`, soit le libellé du bouton.
fn map_unsaved_result(result: &MessageDialogResult, save: &str, discard: &str) -> UnsavedChoice {
    match result {
        MessageDialogResult::Yes => UnsavedChoice::Save,
        MessageDialogResult::No => UnsavedChoice::Discard,
        MessageDialogResult::Custom(label) if label == save => UnsavedChoice::Save,
        MessageDialogResult::Custom(label) if label == discard => UnsavedChoice::Discard,
        _ => UnsavedChoice::Cancel,
    }
}

#[cfg(test)]
mod open_tests {
    use super::*;

    #[test]
    fn open_recent_reads_rust_path_and_removes_a_vanished_file() {
        let dir = tempfile::tempdir().unwrap();
        let registry = DocumentRegistry::new();
        let recent = RecentFiles::load(None);
        let a = dir.path().join("a.md");
        let b = dir.path().join("b.md");
        std::fs::write(&a, "# a\n").unwrap();
        std::fs::write(&b, "# b\n").unwrap();
        recent.touch(&a);
        recent.touch(&b);
        let id_a = recent.list()[1].id;
        let id_b = recent.list()[0].id;

        let opened = open_recent_entry(&registry, &recent, &PendingOpens::new(), id_a).unwrap();
        assert!(matches!(opened, OpenOutcome::Opened(ref f) if f.content == "# a\n"));
        // Ouvert : remonté en tête.
        assert_eq!(recent.list()[0].id, id_a);
        // Déjà ouvert : pas relu.
        assert!(matches!(
            open_recent_entry(&registry, &recent, &PendingOpens::new(), id_a).unwrap(),
            OpenOutcome::AlreadyOpen { .. }
        ));

        std::fs::remove_file(&b).unwrap();
        let err = open_recent_entry(&registry, &recent, &PendingOpens::new(), id_b).unwrap_err();
        assert!(matches!(err, AppError::RecentMissing { ref path } if path.ends_with("b.md")));
        assert_eq!(recent.list().len(), 1);

        // Identifiant inconnu (liste changée entre-temps).
        assert!(matches!(
            open_recent_entry(&registry, &recent, &PendingOpens::new(), 999).unwrap_err(),
            AppError::RecentMissing { ref path } if path.is_empty()
        ));
    }

    #[test]
    fn outcome_shapes_seen_by_the_front() {
        let already = serde_json::to_value(OpenOutcome::AlreadyOpen {
            doc_id: DocumentRegistry::new().register("/a.md".into()),
        })
        .unwrap();
        assert_eq!(
            already,
            serde_json::json!({ "kind": "alreadyOpen", "docId": 1 })
        );

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        std::fs::write(&path, "# a\r\n").unwrap();
        let registry = DocumentRegistry::new();
        let opened =
            serde_json::to_value(open_path(&registry, None, path.clone()).unwrap()).unwrap();
        assert_eq!(opened["kind"], "opened");
        assert_eq!(opened["docId"], 1);
        assert_eq!(opened["content"], "# a\n");
        assert_eq!(opened["lineEnding"], "crlf");
        assert_eq!(opened["mixedLineEndings"], false);
        assert_eq!(opened["loneCr"], false);
        // Deuxième ouverture : déjà ouvert, sans relecture.
        let again = serde_json::to_value(open_path(&registry, None, path).unwrap()).unwrap();
        assert_eq!(
            again,
            serde_json::json!({ "kind": "alreadyOpen", "docId": 1 })
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn save_refuses_unknown_document() {
        let registry = DocumentRegistry::new();
        let err = path_for(&registry, serde_json::from_str("5").unwrap()).unwrap_err();
        assert!(matches!(err, AppError::UnknownDocument { ref detail, .. } if detail == "5"));
    }

    #[test]
    fn save_writes_only_to_registered_path() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        let registry = DocumentRegistry::new();
        let id = registry.register(path.clone());
        assert_eq!(path_for(&registry, id).unwrap(), path);
        registry.release(id);
        assert!(path_for(&registry, id).is_err());
    }

    #[test]
    fn maps_dialog_results() {
        let m = |r| map_unsaved_result(&r, "Enregistrer", "Ne pas enregistrer");
        assert_eq!(m(MessageDialogResult::Yes), UnsavedChoice::Save);
        assert_eq!(
            m(MessageDialogResult::Custom("Ne pas enregistrer".into())),
            UnsavedChoice::Discard
        );
        assert_eq!(
            m(MessageDialogResult::Custom("Enregistrer".into())),
            UnsavedChoice::Save
        );
        assert_eq!(m(MessageDialogResult::Cancel), UnsavedChoice::Cancel);
    }
}

/// Contrat IPC côté Rust : chaque commande déclarée dans `ipc-contract.json` existe,
/// est enregistrée dans `lib.rs`, a exactement ces arguments (Tauri convertit les
/// noms Rust `snake_case` en `camelCase` côté JS), et chaque valeur d'exemple se
/// désérialise dans le type Rust attendu. Le test TS `ipc-contract.test.ts` vérifie
/// le même fichier du côté de `src/ipc`.
///
/// On lit le code source plutôt que d'introspecter les commandes : la macro
/// `#[tauri::command]` ne fournit pas la liste des arguments à l'exécution.
#[cfg(test)]
mod ipc_contract {
    use super::*;
    use serde_json::Value;
    use std::collections::BTreeMap;

    const CONTRACT: &str = include_str!("../ipc-contract.json");
    const COMMANDS_RS: &str = include_str!("commands.rs");
    const LIB_RS: &str = include_str!("lib.rs");

    /// Paramètres injectés par Tauri, qui ne viennent pas du JSON.
    const INJECTED: &[&str] = &["WebviewWindow", "Window", "AppHandle", "State<"];

    fn camel_case(snake: &str) -> String {
        let mut out = String::new();
        let mut upper = false;
        for c in snake.chars() {
            if c == '_' {
                upper = true;
            } else if upper {
                out.extend(c.to_uppercase());
                upper = false;
            } else {
                out.push(c);
            }
        }
        out
    }

    /// Découpe sur les virgules qui ne sont pas à l'intérieur de `<...>`.
    fn split_params(params: &str) -> Vec<&str> {
        let (mut depth, mut start, mut out) = (0i32, 0, Vec::new());
        for (i, c) in params.char_indices() {
            match c {
                '<' => depth += 1,
                '>' => depth -= 1,
                ',' if depth == 0 => {
                    out.push(&params[start..i]);
                    start = i + 1;
                }
                _ => {}
            }
        }
        out.push(&params[start..]);
        out.into_iter()
            .map(str::trim)
            .filter(|p| !p.is_empty())
            .collect()
    }

    /// Commandes déclarées dans `commands.rs` : nom -> [(nomJson, type Rust)].
    fn declared_commands() -> BTreeMap<String, Vec<(String, String)>> {
        let mut found = BTreeMap::new();
        // Code de production seulement (avant le premier module de test), et
        // uniquement les lignes qui sont exactement l'attribut (pas les commentaires).
        let production = &COMMANDS_RS[..COMMANDS_RS.find("\n#[cfg(test)]").unwrap()];
        for chunk in production.split("\n#[tauri::command]\n").skip(1) {
            let after_fn = &chunk[chunk.find("fn ").expect("fn après l'attribut") + 3..];
            let name = after_fn[..after_fn.find('(').unwrap()].trim().to_string();
            let open = after_fn.find('(').unwrap();
            let mut depth = 0;
            let mut close = open;
            for (i, c) in after_fn[open..].char_indices() {
                match c {
                    '(' => depth += 1,
                    ')' => {
                        depth -= 1;
                        if depth == 0 {
                            close = open + i;
                            break;
                        }
                    }
                    _ => {}
                }
            }
            let params = split_params(&after_fn[open + 1..close])
                .into_iter()
                .filter_map(|p| {
                    let (n, ty) = p.split_once(':').expect("paramètre `nom: Type`");
                    let ty = ty.trim().to_string();
                    let injected = INJECTED.iter().any(|i| ty.starts_with(i));
                    (!injected).then(|| (camel_case(n.trim()), ty))
                })
                .collect();
            found.insert(name, params);
        }
        found
    }

    fn registered_in_lib() -> Vec<String> {
        let start = LIB_RS
            .find("generate_handler![")
            .expect("generate_handler!");
        let end = start + LIB_RS[start..].find(']').unwrap();
        LIB_RS[start..end]
            .split("commands::")
            .skip(1)
            .map(|s| s.trim_end_matches([',', ' ', '\n']).trim().to_string())
            .collect()
    }

    /// Désérialise la valeur d'exemple dans le type Rust du paramètre.
    fn check_value(command: &str, arg: &str, ty: &str, value: &Value) {
        let v = value.clone();
        let ok = match ty {
            "FileDialogText" => serde_json::from_value::<FileDialogText>(v).map(drop),
            "UnsavedDialogText" => serde_json::from_value::<UnsavedDialogText>(v).map(drop),
            "ConfirmDialogText" => serde_json::from_value::<ConfirmDialogText>(v).map(drop),
            "ChoiceDialogText" => serde_json::from_value::<ChoiceDialogText>(v).map(drop),
            "CopyRequest" => serde_json::from_value::<CopyRequest>(v).map(drop),
            "PmdSaveAsText" => serde_json::from_value::<PmdSaveAsText>(v).map(drop),
            "Option<String>" => serde_json::from_value::<Option<String>>(v).map(drop),
            "u32" => serde_json::from_value::<u32>(v).map(drop),
            "DocId" => serde_json::from_value::<DocId>(v).map(drop),
            "Option<DocId>" => serde_json::from_value::<Option<DocId>>(v).map(drop),
            "String" => serde_json::from_value::<String>(v).map(drop),
            "LineEnding" => serde_json::from_value::<LineEnding>(v).map(drop),
            "bool" => serde_json::from_value::<bool>(v).map(drop),
            "u64" => serde_json::from_value::<u64>(v).map(drop),
            "crate::export::ExportFormat" => {
                serde_json::from_value::<crate::export::ExportFormat>(v).map(drop)
            }
            // UP2 (0.5.1) : choix de l'utilisateur pour la vérification.
            "crate::update::UpdateMode" => {
                serde_json::from_value::<crate::update::UpdateMode>(v).map(drop)
            }
            other => panic!("type `{other}` ({command}.{arg}) : à ajouter au test de contrat"),
        };
        if let Err(e) = ok {
            panic!("{command}.{arg} : l'exemple du contrat ne correspond pas à `{ty}` : {e}");
        }
    }

    #[test]
    fn contract_results_match_rust_serialization() {
        let contract: serde_json::Value = serde_json::from_str(CONTRACT).unwrap();
        let expected = &contract["results"]["OpenedFile"];
        let opened = serde_json::to_value(OpenOutcome::Opened(OpenedFile {
            doc_id: crate::registry::DocumentRegistry::new().register("/a.md".into()),
            path: "/a.md".into(),
            content: "# a\n".into(),
            line_ending: LineEnding::Lf,
            has_bom: false,
            mixed_line_endings: false,
            lone_cr: false,
            pmd: None,
        }))
        .unwrap();
        assert_eq!(
            &opened, expected,
            "résultat d'ouverture différent du contrat"
        );
        // 0.4.0 : un document PMD a en plus son état (corps seul dans `content`).
        let pmd = serde_json::to_value(OpenOutcome::Opened(OpenedFile {
            doc_id: crate::registry::DocumentRegistry::new().register("/a.pmd".into()),
            path: "/a.pmd".into(),
            content: "# a\n".into(),
            line_ending: LineEnding::Lf,
            has_bom: false,
            mixed_line_endings: false,
            lone_cr: false,
            pmd: Some(PmdInfo {
                state: PmdState::Errors,
                read_only: Vec::new(),
                problems: vec![PmdProblem {
                    code: "unknown-id".into(),
                    message: "nothing in the document has the id `x`".into(),
                    body_line: Some(3),
                    file_line: 7,
                }],
                has_layout: false,
            }),
        }))
        .unwrap();
        assert_eq!(pmd, contract["results"]["OpenedPmd"]);
        let pages = serde_json::to_value(PmdPreview::Pages {
            count: 3,
            width_pt: "595.276".into(),
            height_pt: "841.890".into(),
            key: 0,
        })
        .unwrap();
        assert_eq!(pages, contract["results"]["PmdPreview"]);
        // E1, E2 (0.4.0) : enregistrement d'un PMD.
        let saved = serde_json::to_value(PmdSaveOutcome::Saved {
            info: PmdInfo {
                state: PmdState::Valid,
                read_only: Vec::new(),
                problems: Vec::new(),
                has_layout: true,
            },
            layout_recorded: true,
        })
        .unwrap();
        assert_eq!(saved, contract["results"]["PmdSaved"]);
        let refused = serde_json::to_value(PmdSaveOutcome::Refused {
            refusal: PmdRefusal {
                reason: "invalid",
                problems: vec![PmdProblem {
                    code: "raw-html".into(),
                    message: "HTML is not allowed in a valid document".into(),
                    body_line: Some(4),
                    file_line: 8,
                }],
            },
        })
        .unwrap();
        assert_eq!(refused, contract["results"]["PmdSaveRefused"]);
        let pick = serde_json::to_value(PmdSaveAsPick {
            token: 3,
            format: "markdown",
            name: "rapport.md".into(),
            losses: vec!["assetImages", "fonts"],
        })
        .unwrap();
        assert_eq!(pick, contract["results"]["PmdSaveAsPick"]);
        let saved_as = serde_json::to_value(PmdSaveAsOutcome::Saved {
            doc_id: crate::registry::DocumentRegistry::new().register("/docs/rapport.md".into()),
            path: "/docs/rapport.md".into(),
            pmd: None,
        })
        .unwrap();
        assert_eq!(saved_as, contract["results"]["PmdSaveAsSaved"]);
        // X1, X2 (0.4.0) : exports d'un PMD.
        let written = serde_json::to_value(PmdPdfOutcome::Written {
            path: "/docs/rapport.pdf".into(),
        })
        .unwrap();
        assert_eq!(written, contract["results"]["PmdPdfWritten"]);
        // I2 (0.5.0) : vérification du nouvel export PDF.
        let ok = serde_json::to_value(MarkdownPdfCheck::Ok).unwrap();
        assert_eq!(ok, contract["results"]["MarkdownPdfCheckOk"]);
        let refused = serde_json::to_value(MarkdownPdfCheck::Refused {
            refusal: PmdRefusal {
                reason: "invalid",
                problems: vec![PmdProblem {
                    code: "not-implemented".into(),
                    message: "right-to-left text is not implemented yet".into(),
                    body_line: Some(1),
                    file_line: 4,
                }],
            },
        })
        .unwrap();
        assert_eq!(refused, contract["results"]["MarkdownPdfCheckRefused"]);
        let info = serde_json::to_value(PmdExportInfo {
            losses: vec!["assetImages", "style"],
            title: Some("Rapport".into()),
        })
        .unwrap();
        assert_eq!(info, contract["results"]["PmdExportInfo"]);
        let unavailable = serde_json::to_value(PmdPreview::Unavailable {
            reason: "layout".into(),
            problems: vec![PmdProblem {
                code: "no-font".into(),
                message: "no embedded face at weight 700: no `font-family` is set".into(),
                body_line: Some(1),
                file_line: 5,
            }],
        })
        .unwrap();
        assert_eq!(unavailable, contract["results"]["PmdPreviewUnavailable"]);
    }

    #[test]
    fn contract_watch_results_match_rust_serialization() {
        use crate::registry::DiskState;
        let contract: serde_json::Value = serde_json::from_str(CONTRACT).unwrap();
        let status = serde_json::to_value(crate::watch::FileStatus {
            state: DiskState::Changed,
            stamp: Some(crate::document::Fingerprint::of(b"").to_hex()),
        })
        .unwrap();
        assert_eq!(&status, &contract["results"]["FileStatus"]);
        let large = serde_json::to_value(ReloadOutcome::TooLarge { size: 104_857_578 }).unwrap();
        assert_eq!(&large, &contract["results"]["ReloadTooLarge"]);
        assert_eq!(
            serde_json::to_value(Choice::Risky).unwrap(),
            contract["results"]["Choice"]
        );
        // Un rechargement a la forme d'une ouverture.
        let reloaded = serde_json::to_value(ReloadOutcome::Reloaded(ReloadedFile {
            file: OpenedFile {
                doc_id: crate::registry::DocumentRegistry::new().register("/a.md".into()),
                path: "/a.md".into(),
                content: "# a\n".into(),
                line_ending: LineEnding::Lf,
                has_bom: false,
                mixed_line_endings: false,
                lone_cr: false,
                pmd: None,
            },
            stamp: "ab".repeat(32),
        }))
        .unwrap();
        assert_eq!(reloaded, contract["results"]["Reloaded"]);
    }

    #[test]
    fn contract_recovery_results_match_rust_serialization() {
        let contract: serde_json::Value = serde_json::from_str(CONTRACT).unwrap();
        let item = serde_json::to_value(RecoveryItem {
            id: 2,
            name: "notes.md".into(),
            saved_at: 1_766_325_600_000,
            has_path: true,
            file_changed: false,
            file_missing: false,
        })
        .unwrap();
        assert_eq!(&item, &contract["results"]["RecoveryItem"]);
        let recovered = serde_json::to_value(Recovered {
            content: "# Brouillon\n".into(),
            line_ending: LineEnding::Crlf,
            has_bom: true,
            mode: "rich".into(),
            doc_id: Some(crate::registry::DocumentRegistry::new().register("/notes.md".into())),
            path: Some("/notes.md".into()),
            file_changed: true,
            pmd: None,
        })
        .unwrap();
        assert_eq!(&recovered, &contract["results"]["Recovered"]);
    }

    #[test]
    fn contract_too_large_matches_rust_serialization() {
        let contract: serde_json::Value = serde_json::from_str(CONTRACT).unwrap();
        let too_large = serde_json::to_value(OpenOutcome::TooLarge {
            token: 3,
            name: "gros.md".into(),
            size: 104_857_578,
        })
        .unwrap();
        assert_eq!(&too_large, &contract["results"]["TooLarge"]);
    }

    #[test]
    fn contract_launch_items_match_rust_serialization() {
        let contract: serde_json::Value = serde_json::from_str(CONTRACT).unwrap();
        let items = serde_json::to_value(vec![crate::launch::LaunchItem {
            id: 4,
            name: "notes.md".into(),
        }])
        .unwrap();
        assert_eq!(&items, &contract["results"]["LaunchItems"]);
    }

    #[test]
    fn contract_matches_rust_commands() {
        let contract: Value = serde_json::from_str(CONTRACT).expect("JSON du contrat");
        let commands = contract["commands"].as_object().expect("clé `commands`");
        let declared = declared_commands();

        let mut contract_names: Vec<_> = commands.keys().cloned().collect();
        contract_names.sort();
        let mut declared_names: Vec<_> = declared.keys().cloned().collect();
        declared_names.sort();
        assert_eq!(
            contract_names, declared_names,
            "commandes du contrat vs commands.rs"
        );

        let mut registered = registered_in_lib();
        registered.sort();
        assert_eq!(
            registered, declared_names,
            "commandes enregistrées dans lib.rs"
        );

        for (name, params) in &declared {
            let example = commands[name].as_object().expect("objet d'arguments");
            let mut expected: Vec<_> = params.iter().map(|(n, _)| n.clone()).collect();
            expected.sort();
            let mut actual: Vec<_> = example.keys().cloned().collect();
            actual.sort();
            assert_eq!(actual, expected, "arguments de `{name}`");
            for (arg, ty) in params {
                check_value(name, arg, ty, &example[arg]);
            }
        }
    }

    #[test]
    fn helpers_behave() {
        assert_eq!(camel_case("line_ending"), "lineEnding");
        assert_eq!(camel_case("doc_id"), "docId");
        assert_eq!(
            split_params("a: State<'_, X>, b: Option<DocId>"),
            vec!["a: State<'_, X>", "b: Option<DocId>"]
        );
    }

    #[test]
    fn null_doc_id_is_accepted_for_save_as() {
        assert!(serde_json::from_value::<Option<DocId>>(Value::Null)
            .unwrap()
            .is_none());
    }

    #[test]
    fn unknown_dialog_text_field_is_rejected() {
        let v = serde_json::json!({ "title": "t", "filterName": "f", "extra": 1 });
        assert!(serde_json::from_value::<FileDialogText>(v).is_err());
    }

    #[test]
    fn image_response_body_layout() {
        let body = image_response_body(&fs_ops::ImageData {
            bytes: vec![1, 2, 3],
            mime: "image/png",
        });
        assert_eq!(body[0], 9);
        assert_eq!(&body[1..10], b"image/png");
        assert_eq!(&body[10..], &[1, 2, 3]);
    }

    #[test]
    fn large_file_is_not_read_before_confirmation() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("gros.md");
        let file = std::fs::File::create(&path).unwrap();
        // Fichier creux de 20 Mo + 1 octet : jamais lu, seule sa taille compte.
        file.set_len(large::CONFIRM_ABOVE_BYTES + 1).unwrap();
        let registry = DocumentRegistry::new();
        let pending = PendingOpens::new();
        let outcome = open_path(&registry, Some(&pending), path.clone()).unwrap();
        let OpenOutcome::TooLarge { token, name, size } = outcome else {
            panic!("attendu TooLarge, obtenu {outcome:?}");
        };
        assert_eq!(name, "gros.md");
        assert_eq!(size, large::CONFIRM_ABOVE_BYTES + 1);
        // Rien n'est inscrit au registre tant que ce n'est pas confirmé.
        assert_eq!(registry.find_same_file(&path, None), None);
        let json = serde_json::to_value(OpenOutcome::TooLarge {
            token,
            name: "gros.md".into(),
            size: 7,
        })
        .unwrap();
        assert_eq!(
            json,
            serde_json::json!({"kind": "tooLarge", "token": token, "name": "gros.md", "size": 7})
        );
        // Confirmé : lu (même chemin que « Ouvrir »).
        let path = pending.take(token).unwrap();
        let opened = open_path(&registry, None, path).unwrap();
        assert!(matches!(opened, OpenOutcome::Opened(_)));
        assert_eq!(pending.take(token), None);
    }

    #[test]
    fn small_file_and_already_open_need_no_confirmation() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("petit.md");
        std::fs::write(&path, "# petit\n").unwrap();
        let registry = DocumentRegistry::new();
        let pending = PendingOpens::new();
        assert!(matches!(
            open_path(&registry, Some(&pending), path.clone()).unwrap(),
            OpenOutcome::Opened(_)
        ));
        // Déjà ouvert : réactivé, quelle que soit sa taille (pas de question).
        std::fs::File::options()
            .write(true)
            .open(&path)
            .unwrap()
            .set_len(large::CONFIRM_ABOVE_BYTES + 10)
            .unwrap();
        assert!(matches!(
            open_path(&registry, Some(&pending), path).unwrap(),
            OpenOutcome::AlreadyOpen { .. }
        ));
    }

    /// 6.1 : un fichier reçu du système suit le chemin de « Ouvrir » ; un argument
    /// illisible donne une erreur ordinaire (message clair côté front), jamais une panique.
    #[test]
    fn launched_files_follow_the_open_rules() {
        let dir = tempfile::tempdir().unwrap();
        let good = dir.path().join("bon.md");
        std::fs::write(&good, "\u{feff}# Bon\r\n").unwrap();
        let latin1 = dir.path().join("latin1.md");
        std::fs::write(&latin1, b"caf\xe9\n").unwrap();
        let big = dir.path().join("gros.md");
        std::fs::File::create(&big)
            .unwrap()
            .set_len(large::CONFIRM_ABOVE_BYTES + 1)
            .unwrap();
        let missing = dir.path().join("absent.md");
        let folder = dir.path().join("dossier.md");
        std::fs::create_dir(&folder).unwrap();

        let registry = DocumentRegistry::new();
        let recent = RecentFiles::load(None);
        let pending = PendingOpens::new();
        let launch = LaunchQueue::new();
        launch.push(vec![
            good.clone(),
            latin1,
            big,
            missing,
            folder,
            good.clone(),
        ]);
        let ids: Vec<u64> = launch.take_waiting().iter().map(|i| i.id).collect();
        let open = |id| open_launched_entry(&registry, &recent, &pending, &launch, id);

        let Ok(OpenOutcome::Opened(file)) = open(ids[0]) else {
            panic!("bon.md doit s'ouvrir");
        };
        assert!(file.has_bom);
        assert_eq!(file.line_ending, LineEnding::Crlf);
        assert!(matches!(
            open(ids[1]),
            Err(AppError::InvalidEncoding { .. })
        ));
        assert!(matches!(open(ids[2]), Ok(OpenOutcome::TooLarge { .. })));
        assert!(matches!(open(ids[3]), Err(AppError::NotFound { .. })));
        assert!(open(ids[4]).is_err(), "un dossier est refusé");
        // Même fichier reçu deux fois : l'onglet existant est réactivé.
        assert!(matches!(
            open(ids[5]),
            Ok(OpenOutcome::AlreadyOpen { doc_id }) if doc_id == file.doc_id
        ));
        // Identifiant déjà utilisé.
        assert!(matches!(
            open(ids[0]),
            Err(AppError::UnknownPendingOpen { .. })
        ));
        // Fichiers récents : seulement ce qui a réellement été ouvert.
        let names: Vec<String> = recent.list().into_iter().map(|e| e.name).collect();
        assert_eq!(names, ["bon.md"]);
    }

    /// 6.7 : rechargement : mêmes règles que « Ouvrir », nouvelle référence.
    #[test]
    fn reload_follows_the_open_rules_and_becomes_the_reference() {
        use crate::registry::DiskState;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        std::fs::write(&path, "v1\n").unwrap();
        let registry = DocumentRegistry::new();
        let Ok(OpenOutcome::Opened(file)) = open_path(&registry, None, path.clone()) else {
            panic!("ouverture");
        };
        let id = file.doc_id;
        std::fs::write(&path, "\u{feff}v2\r\n").unwrap();
        assert_eq!(
            crate::watch::disk_status(&registry, id).unwrap().state,
            DiskState::Changed
        );
        let Ok(ReloadOutcome::Reloaded(again)) = reload_entry(&registry, id, false) else {
            panic!("rechargement");
        };
        assert_eq!(again.file.doc_id, id);
        assert_eq!(again.file.content, "v2\n");
        assert!(again.file.has_bom);
        assert_eq!(again.file.line_ending, LineEnding::Crlf);
        // Pas encore chargé par le front : toujours signalé comme modifié.
        assert_eq!(
            crate::watch::disk_status(&registry, id).unwrap().state,
            DiskState::Changed
        );
        // Chargé : nouvelle référence.
        let known = crate::document::Fingerprint::from_hex(&again.stamp).unwrap();
        registry.set_known(id, known);
        assert_eq!(
            crate::watch::disk_status(&registry, id).unwrap().state,
            DiskState::Same
        );
        // Plus UTF-8 : refusé, la référence ne change pas.
        std::fs::write(&path, b"caf\xe9\n").unwrap();
        assert!(matches!(
            reload_entry(&registry, id, false),
            Err(AppError::InvalidEncoding { .. })
        ));
        assert_eq!(
            crate::watch::disk_status(&registry, id).unwrap().state,
            DiskState::Changed
        );
        // Garde de taille.
        std::fs::File::create(&path)
            .unwrap()
            .set_len(large::CONFIRM_ABOVE_BYTES + 1)
            .unwrap();
        assert!(matches!(
            reload_entry(&registry, id, false),
            Ok(ReloadOutcome::TooLarge { .. })
        ));
        assert!(matches!(
            reload_entry(&registry, id, true),
            Ok(ReloadOutcome::Reloaded(_))
        ));
        // Supprimé : erreur ordinaire.
        std::fs::remove_file(&path).unwrap();
        assert!(matches!(
            reload_entry(&registry, id, false),
            Err(AppError::NotFound { .. })
        ));
    }

    /// 6.7 : seul un clic explicite sur le bouton risqué le choisit ; Échap ou la
    /// fermeture (`Cancel`, ou le libellé « plus tard » sous GTK) ne perd rien.
    #[test]
    fn only_an_explicit_click_chooses_the_risky_answer() {
        let safe = "Garder ma version";
        let risky = "Recharger (perdre mes modifications)";
        let custom = |s: &str| MessageDialogResult::Custom(s.into());
        assert_eq!(map_choice(&custom(risky), safe, risky), Choice::Risky);
        assert_eq!(map_choice(&custom(safe), safe, risky), Choice::Safe);
        assert_eq!(
            map_choice(&MessageDialogResult::Yes, safe, risky),
            Choice::Safe
        );
        for later in [
            custom("Décider plus tard"),
            MessageDialogResult::Cancel,
            MessageDialogResult::Ok,
            MessageDialogResult::No,
        ] {
            assert_eq!(map_choice(&later, safe, risky), Choice::Later, "{later:?}");
        }
    }
}

/// V1 (0.4.0) : ouverture et aperçu des fichiers PMD par les commandes.
#[cfg(test)]
mod pmd_tests {
    use super::*;
    use std::path::Path;

    fn fixture(relative: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../tests/fixtures")
            .join(relative)
    }

    fn opened(outcome: OpenOutcome) -> OpenedFile {
        match outcome {
            OpenOutcome::Opened(file) => file,
            other => panic!("attendu un fichier ouvert : {other:?}"),
        }
    }

    #[test]
    fn un_pmd_s_ouvre_avec_son_corps_seul_et_son_etat() {
        let registry = DocumentRegistry::new();
        let file = opened(open_path(&registry, None, fixture("pmd/demo.pmd")).unwrap());
        let doc = registry.pmd(file.doc_id).unwrap();
        // Le front ne reçoit que le corps : ni tête, ni polices, ni marqueurs.
        assert_eq!(file.content, doc.opened.parts.body);
        assert!(!file.content.contains("%PMD:") && !file.content.contains("%PMD-0.1"));
        assert_eq!(file.pmd.unwrap().state, PmdState::Valid);

        let errors = opened(
            open_path(
                &registry,
                None,
                fixture("pmd-edit/spec/invalid/relative-link.pmd"),
            )
            .unwrap(),
        );
        let info = errors.pmd.unwrap();
        assert_eq!(info.state, PmdState::Errors);
        assert_eq!(info.problems[0].code, "relative-link");
        assert!(info.problems[0].body_line.is_some());

        let report =
            opened(open_path(&registry, None, fixture("pmd-edit/spec/report.pmd")).unwrap());
        let info = report.pmd.unwrap();
        assert_eq!(info.state, PmdState::ReadOnly);
        assert_eq!(info.read_only, vec![PmdReadOnly::Comments]);

        // Un fichier Markdown reste un fichier Markdown.
        let markdown = opened(open_path(&registry, None, fixture("02-lists.md")).unwrap());
        assert!(markdown.pmd.is_none());
        assert!(registry.pmd(markdown.doc_id).is_none());
    }

    #[test]
    fn refus_clairs_a_l_ouverture_et_rien_d_inscrit() {
        let registry = DocumentRegistry::new();
        let refused = |relative: &str| open_path(&registry, None, fixture(relative)).unwrap_err();
        let detail = |err: AppError| match err {
            AppError::PmdUnreadable { detail, .. } => detail,
            other => panic!("attendu pmdUnreadable : {other:?}"),
        };
        assert!(matches!(
            refused("pmd-edit/pieges/pagemaker.pmd"),
            AppError::PmdNotPmd { .. }
        ));
        assert!(matches!(
            refused("pmd-edit/pieges/version-1.0.pmd"),
            AppError::PmdUnsupportedVersion { ref detail, .. } if detail == "1.0"
        ));
        assert!(matches!(
            refused("pmd-edit/pieges/non-utf8.pmd"),
            AppError::InvalidEncoding { .. }
        ));
        assert_eq!(detail(refused("pmd-edit/pieges/bom.pmd")), "bom");
        assert_eq!(
            detail(refused("pmd-edit/pieges/crlf.pmd")),
            "carriage-return:1"
        );
        assert_eq!(
            detail(refused("pmd-edit/pieges/cr-isole.pmd")),
            "carriage-return:5"
        );
        assert!(detail(refused("pmd-edit/pieges/sans-end.pmd")).starts_with("missing-end:"));
        assert!(detail(refused("pmd-edit/pieges/apres-end.pmd")).starts_with("trailing-data:"));
        assert!(registry.all_paths().is_empty());
    }

    /// Règles de sécurité des données : ouvrir, voir les pages, recharger, tenter
    /// d'enregistrer et fermer ne modifient aucun octet du fichier (empreinte).
    #[test]
    fn ouvrir_voir_recharger_et_fermer_ne_modifient_aucun_octet() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("formulaire.pmd");
        std::fs::copy(fixture("pmd-edit/layout/form-record.pmd"), &path).unwrap();
        let before = crate::document::Fingerprint::of(&std::fs::read(&path).unwrap());

        let registry = DocumentRegistry::new();
        let file = opened(open_path(&registry, None, path.clone()).unwrap());
        let PmdPreview::Pages { count, .. } =
            pmd_preview_entry(&registry, file.doc_id, None).unwrap()
        else {
            panic!("aperçu attendu");
        };
        for index in 0..count {
            assert!(pmd_page_entry(&registry, file.doc_id, 0, index)
                .unwrap()
                .starts_with("<svg"));
        }
        assert!(matches!(
            pmd_page_entry(&registry, file.doc_id, 0, count),
            Err(AppError::PmdPageMissing { .. })
        ));
        assert!(matches!(
            reload_entry(&registry, file.doc_id, false).unwrap(),
            ReloadOutcome::Reloaded(_)
        ));
        // `save_file` n'écrit jamais un PMD : son corps seul remplacerait le fichier.
        assert!(matches!(
            save_entry(&registry, file.doc_id, &file.content, LineEnding::Lf, false),
            Err(AppError::PmdNotSavable { .. })
        ));
        registry.release(file.doc_id);

        let after = crate::document::Fingerprint::of(&std::fs::read(&path).unwrap());
        assert_eq!(after, before);
        // Aucun fichier temporaire laissé à côté.
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn garde_de_taille_sur_le_corps_avant_toute_verification() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("gros.pmd");
        let body = "a\n".repeat(11 * 1024 * 1024);
        std::fs::write(
            &path,
            format!("%PMD-0.1\n%PMD:meta\n%PMD:body\n{body}%PMD:end\n"),
        )
        .unwrap();
        let registry = DocumentRegistry::new();
        let pending = PendingOpens::new();
        match open_path(&registry, Some(&pending), path).unwrap() {
            OpenOutcome::TooLarge { size, name, .. } => {
                assert_eq!(size, body.len() as u64);
                assert_eq!(name, "gros.pmd");
            }
            other => panic!("attendu tooLarge : {other:?}"),
        }
        assert!(registry.all_paths().is_empty());
    }

    /// V1 : défense en profondeur. Dans les pages envoyées au front, les SVG
    /// imbriqués (C3 et `svg-pieges-2.pmd`) ne gardent rien d'actif.
    #[test]
    fn pages_envoyees_sans_contenu_actif() {
        let registry = DocumentRegistry::new();
        for relative in ["pmd-edit/svg-pieges.pmd", "pmd-edit/svg-pieges-2.pmd"] {
            let file = opened(open_path(&registry, None, fixture(relative)).unwrap());
            let PmdPreview::Pages { count, .. } =
                pmd_preview_entry(&registry, file.doc_id, None).unwrap()
            else {
                panic!("{relative} : aperçu attendu");
            };
            let mut nested = 0;
            for index in 0..count {
                let page = pmd_page_entry(&registry, file.doc_id, 0, index).unwrap();
                let marker = "href=\"data:image/svg+xml;base64,";
                for chunk in page.split(marker).skip(1) {
                    let end = chunk.find('"').unwrap();
                    let svg = crate::pmd_svg::base64_decode(&chunk[..end]).unwrap();
                    let svg = String::from_utf8(svg).unwrap().to_ascii_lowercase();
                    for bad in [
                        "script",
                        "onload",
                        "onclick",
                        "foreignobject",
                        "iframe",
                        "javascript",
                        "@import",
                        "127.0.0.1",
                        "https:",
                        "file:",
                        "<set",
                        "<animate",
                        "data:image/svg",
                    ] {
                        assert!(
                            !svg.contains(bad),
                            "{relative} : « {bad} » reste dans {svg}"
                        );
                    }
                    assert_eq!(
                        svg.matches("url(").count(),
                        svg.matches("url(#").count(),
                        "{relative} : url() externe dans {svg}"
                    );
                    nested += 1;
                }
            }
            assert_eq!(nested, 4, "{relative}");
        }
    }

    #[test]
    fn rechargement_d_un_pmd_meme_identifiant_nouvel_apercu() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("doc.pmd");
        std::fs::copy(fixture("pmd/demo.pmd"), &path).unwrap();
        let registry = DocumentRegistry::new();
        let file = opened(open_path(&registry, None, path.clone()).unwrap());
        let PmdPreview::Pages { count: before, .. } =
            pmd_preview_entry(&registry, file.doc_id, None).unwrap()
        else {
            panic!("aperçu attendu");
        };
        std::fs::copy(fixture("pmd/06-front-matter.pmd"), &path).unwrap();
        let ReloadOutcome::Reloaded(reloaded) =
            reload_entry(&registry, file.doc_id, false).unwrap()
        else {
            panic!("rechargement attendu");
        };
        assert_eq!(reloaded.file.doc_id, file.doc_id);
        assert_eq!(
            reloaded.file.content,
            "# Article\n\nContenu de l'article.\n"
        );
        assert_eq!(reloaded.file.pmd.unwrap().state, PmdState::Valid);
        let PmdPreview::Pages { count: after, .. } =
            pmd_preview_entry(&registry, file.doc_id, None).unwrap()
        else {
            panic!("aperçu attendu");
        };
        assert_eq!((before, after), (3, 1));
    }

    #[test]
    fn apercu_indisponible_dit_pourquoi() {
        let registry = DocumentRegistry::new();
        let file =
            opened(open_path(&registry, None, fixture("pmd-edit/spec/minimal.pmd")).unwrap());
        match pmd_preview_entry(&registry, file.doc_id, None).unwrap() {
            PmdPreview::Unavailable { reason, problems } => {
                assert_eq!(reason, "layout");
                assert_eq!(problems[0].code, "no-font");
            }
            other => panic!("{other:?}"),
        }
        // Document Markdown : pas d'aperçu PMD.
        let markdown = opened(open_path(&registry, None, fixture("02-lists.md")).unwrap());
        assert!(matches!(
            pmd_preview_entry(&registry, markdown.doc_id, None),
            Err(AppError::PmdPageMissing { .. })
        ));
    }

    #[test]
    fn extension_pmd_sans_tenir_compte_de_la_casse() {
        assert!(is_pmd_path(Path::new("/a/b.pmd")));
        assert!(is_pmd_path(Path::new("C:/a/B.PMD")));
        assert!(!is_pmd_path(Path::new("/a/b.md")));
        assert!(!is_pmd_path(Path::new("/a/pmd")));
        assert_eq!(
            crate::drop::classify(Path::new("/a/b.Pmd"), false),
            DroppedKind::Markdown
        );
    }
}

/// E1 à E4 (0.4.0) : enregistrer un document PMD (`save_pmd`), « Enregistrer sous »
/// (`pmd_save_as_*`), aperçu du corps modifié, et la version du disque changée
/// (« Garder ma version »). Les fichiers écrits passent `pmd check` et `pmd pdf`
/// quand `PMD_BIN` est défini (obligatoire avec `PMD_REQUIRED=1`, job `pmd` de la CI).
#[cfg(test)]
mod pmd_save_tests {
    use super::*;
    use crate::document::Fingerprint;
    use std::path::Path;

    fn fixture(relative: &str) -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../tests/fixtures")
            .join(relative)
    }

    /// Copie `relative` dans un dossier temporaire et l'ouvre.
    fn open_copy(relative: &str) -> (tempfile::TempDir, PathBuf, DocumentRegistry, OpenedFile) {
        let dir = tempfile::tempdir().unwrap();
        let name = Path::new(relative).file_name().unwrap();
        let path = dir.path().join(name);
        std::fs::copy(fixture(relative), &path).unwrap();
        let registry = DocumentRegistry::new();
        let file = match open_path(&registry, None, path.clone()).unwrap() {
            OpenOutcome::Opened(file) => file,
            other => panic!("attendu un fichier ouvert : {other:?}"),
        };
        (dir, path, registry, file)
    }

    fn fingerprint(path: &Path) -> Fingerprint {
        Fingerprint::of(&std::fs::read(path).unwrap())
    }

    /// Fichiers du dossier (pour vérifier qu'aucun temporaire ne reste).
    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    fn saved(outcome: PmdSaveOutcome) -> (PmdInfo, bool) {
        match outcome {
            PmdSaveOutcome::Saved {
                info,
                layout_recorded,
            } => (info, layout_recorded),
            PmdSaveOutcome::Refused { refusal } => panic!("refusé : {refusal:?}"),
        }
    }

    fn refused(outcome: PmdSaveOutcome) -> PmdRefusal {
        match outcome {
            PmdSaveOutcome::Refused { refusal } => refusal,
            PmdSaveOutcome::Saved { .. } => panic!("attendu un refus"),
        }
    }

    /// Outil `pmd` : `PMD_BIN`, sinon absent ; avec `PMD_REQUIRED=1`, son absence est
    /// une erreur.
    fn pmd_tool() -> Option<PathBuf> {
        let tool = std::env::var_os("PMD_BIN").map(PathBuf::from);
        if tool.is_none() && std::env::var_os("PMD_REQUIRED").is_some_and(|v| v == "1") {
            panic!("PMD_REQUIRED=1 mais PMD_BIN n'est pas défini");
        }
        tool
    }

    /// `pmd check` puis `pmd pdf` sur un fichier écrit par Celvrite (E4).
    fn check_with_tool(path: &Path) -> bool {
        let Some(tool) = pmd_tool() else {
            eprintln!("PMD_BIN absent : `pmd check` et `pmd pdf` sautés");
            return false;
        };
        let check = std::process::Command::new(&tool)
            .arg("check")
            .arg(path)
            .output()
            .unwrap();
        assert!(check.status.success(), "pmd check {path:?} : {check:?}");
        let pdf = path.with_extension("pdf");
        let out = std::process::Command::new(&tool)
            .arg("pdf")
            .arg(path)
            .arg(&pdf)
            .output()
            .unwrap();
        assert!(out.status.success(), "pmd pdf {path:?} : {out:?}");
        assert!(std::fs::read(&pdf).unwrap().starts_with(b"%PDF-"));
        std::fs::remove_file(pdf).unwrap();
        true
    }

    #[test]
    fn enregistrer_sans_modification_redonne_les_memes_octets() {
        let (dir, path, registry, file) = open_copy("pmd/demo.pmd");
        let before = std::fs::read(&path).unwrap();
        let (info, recorded) =
            saved(save_pmd_entry(&registry, file.doc_id, &file.content).unwrap());
        assert_eq!(info.state, PmdState::Valid);
        assert!(!recorded);
        assert_eq!(
            std::fs::read(&path).unwrap(),
            before,
            "règle 3 : mêmes octets"
        );
        assert_eq!(names(dir.path()), vec!["demo.pmd"]);
        // Fichier avec `layout` : même résultat, rien n'est réenregistré.
        let (_dir, path, registry, file) = open_copy("pmd-edit/layout/form-record.pmd");
        let before = fingerprint(&path);
        let (_, recorded) = saved(save_pmd_entry(&registry, file.doc_id, &file.content).unwrap());
        assert!(!recorded);
        assert_eq!(fingerprint(&path), before);
    }

    #[test]
    fn enregistrer_un_corps_modifie_ecrit_un_fichier_valide_et_garde_l_enveloppe() {
        let mut checked = 0;
        for relative in ["pmd/demo.pmd", "pmd-edit/compile/16-tables.pmd"] {
            let (dir, path, registry, file) = open_copy(relative);
            let doc = registry.pmd(file.doc_id).unwrap();
            let (head, tail) = (doc.opened.parts.head.clone(), doc.opened.parts.tail.clone());
            let body = format!("{}\nUn paragraphe ajouté.\n", file.content);
            let (info, recorded) = saved(save_pmd_entry(&registry, file.doc_id, &body).unwrap());
            assert_eq!(info.state, PmdState::Valid, "{relative}");
            assert!(!recorded, "{relative} n'a pas de section layout");
            let written = std::fs::read_to_string(&path).unwrap();
            assert_eq!(written, crate::pmd_file::assemble(&head, &body, &tail));
            // Le registre suit la version écrite : parties, référence de surveillance.
            let doc = registry.pmd(file.doc_id).unwrap();
            assert_eq!(doc.opened.parts.body, body);
            assert_eq!(registry.known(file.doc_id), Some(fingerprint(&path)));
            assert_eq!(
                registry.compare(file.doc_id, Some(fingerprint(&path))),
                Some(crate::registry::DiskState::Same),
                "notre écriture n'est pas une modification extérieure"
            );
            assert_eq!(names(dir.path()).len(), 1, "aucun fichier temporaire");
            checked += usize::from(check_with_tool(&path));
        }
        assert!(checked == 0 || checked == 2);
    }

    #[test]
    fn enregistrer_reenregistre_la_section_layout() {
        let (_dir, path, registry, file) = open_copy("pmd-edit/layout/form-record.pmd");
        let doc = registry.pmd(file.doc_id).unwrap();
        let head = doc.opened.parts.head.clone();
        let body = format!("{}\nUne ligne de plus.\n", file.content);
        let (info, recorded) = saved(save_pmd_entry(&registry, file.doc_id, &body).unwrap());
        assert!(recorded, "décision 3 : layout réenregistrée");
        assert_eq!(info.state, PmdState::Valid);
        assert!(info.has_layout);
        let written = std::fs::read(&path).unwrap();
        let again = crate::pmd_file::open(&written).unwrap();
        assert!(again.is_valid(), "{:?}", again.problems);
        assert_eq!(again.parts.head, head);
        assert_eq!(again.parts.body, body);
        check_with_tool(&path);
    }

    #[test]
    fn un_refus_n_ecrit_rien_et_donne_la_ligne_du_corps() {
        let (dir, path, registry, file) = open_copy("pmd/demo.pmd");
        let before = fingerprint(&path);
        let known = registry.known(file.doc_id);
        let cases: [(&str, &str, &str); 3] = [
            ("<div>bloc</div>\n", "invalid", "raw-html"),
            ("[voir](autre.md)\n", "invalid", "relative-link"),
            ("%PMD:end\n", "markerLine", "marker-line"),
        ];
        for (added, reason, code) in cases {
            let body = format!("{}\n{added}", file.content);
            let line = body.lines().count();
            let refusal = refused(save_pmd_entry(&registry, file.doc_id, &body).unwrap());
            assert_eq!(refusal.reason, reason, "{added:?}");
            let problem = &refusal.problems[0];
            assert_eq!(problem.code, code, "{added:?}");
            assert_eq!(problem.body_line, Some(line), "{added:?}");
            // Rien d'écrit, rien de changé dans le registre (règles 1 et 5).
            assert_eq!(fingerprint(&path), before);
            assert_eq!(registry.known(file.doc_id), known);
            assert_eq!(
                registry.pmd(file.doc_id).unwrap().opened.parts.body,
                file.content
            );
            assert_eq!(names(dir.path()), vec!["demo.pmd"]);
        }
    }

    #[test]
    fn un_fichier_en_lecture_seule_n_est_jamais_ecrit() {
        let (_dir, path, registry, file) = open_copy("pmd-edit/spec/report.pmd");
        let before = fingerprint(&path);
        let body = format!("{}\nAjout.\n", file.content);
        assert_eq!(
            refused(save_pmd_entry(&registry, file.doc_id, &body).unwrap()).reason,
            "readOnly"
        );
        assert_eq!(fingerprint(&path), before);
    }

    #[test]
    fn une_ecriture_echouee_ne_change_ni_la_reference_ni_le_document() {
        let (dir, path, registry, file) = open_copy("pmd/demo.pmd");
        let known = registry.known(file.doc_id);
        // Dossier supprimé : l'écriture atomique échoue (même en root).
        std::fs::remove_dir_all(dir.path()).unwrap();
        let body = format!("{}\nAjout.\n", file.content);
        assert!(save_pmd_entry(&registry, file.doc_id, &body).is_err());
        assert_eq!(registry.known(file.doc_id), known, "règle 1");
        assert_eq!(
            registry.pmd(file.doc_id).unwrap().opened.parts.body,
            file.content
        );
        assert!(!path.exists());
    }

    #[test]
    fn garder_ma_version_prend_la_tete_et_la_queue_actuelles_du_disque() {
        let (_dir, path, registry, file) = open_copy("pmd/demo.pmd");
        // Un autre programme change les métadonnées (la tête) du fichier.
        let original = std::fs::read_to_string(&path).unwrap();
        let parts = crate::pmd_file::split(&original).unwrap();
        let new_head =
            parts
                .head
                .replacen("%PMD:meta\n", "%PMD:meta\nsubject: modifié ailleurs\n", 1);
        assert_ne!(new_head, parts.head);
        let theirs = crate::pmd_file::assemble(&new_head, &parts.body, &parts.tail);
        assert!(crate::pmd_file::open(theirs.as_bytes()).unwrap().is_valid());
        std::fs::write(&path, &theirs).unwrap();

        let mine = format!("{}\nMa version.\n", file.content);
        saved(save_pmd_entry(&registry, file.doc_id, &mine).unwrap());
        let written = std::fs::read_to_string(&path).unwrap();
        assert_eq!(
            written,
            crate::pmd_file::assemble(&new_head, &mine, &parts.tail)
        );
        assert_eq!(registry.known(file.doc_id), Some(fingerprint(&path)));
        check_with_tool(&path);
    }

    #[test]
    fn disque_remplace_par_un_fichier_non_decoupable_refus_sans_ecriture() {
        let (_dir, path, registry, file) = open_copy("pmd/demo.pmd");
        std::fs::write(&path, b"%PMD-0.1\nplus de sections\n").unwrap();
        let before = fingerprint(&path);
        let refusal = refused(save_pmd_entry(&registry, file.doc_id, &file.content).unwrap());
        assert_eq!(refusal.reason, "diskNotPmd");
        assert_eq!(fingerprint(&path), before);
    }

    #[test]
    fn fichier_disparu_recree_avec_la_tete_et_la_queue_lues() {
        let (_dir, path, registry, file) = open_copy("pmd/demo.pmd");
        let original = std::fs::read(&path).unwrap();
        std::fs::remove_file(&path).unwrap();
        saved(save_pmd_entry(&registry, file.doc_id, &file.content).unwrap());
        assert_eq!(std::fs::read(&path).unwrap(), original);
    }

    #[test]
    fn apercu_du_corps_modifie_avant_l_enregistrement() {
        let (_dir, path, registry, file) = open_copy("pmd/demo.pmd");
        let before = fingerprint(&path);
        let PmdPreview::Pages {
            count: saved_count,
            key: 0,
            ..
        } = pmd_preview_entry(&registry, file.doc_id, Some(&file.content)).unwrap()
        else {
            panic!("aperçu du fichier attendu (clé 0)");
        };
        let long = format!("{}\n{}", file.content, "Paragraphe ajouté.\n\n".repeat(120));
        let PmdPreview::Pages { count, key, .. } =
            pmd_preview_entry(&registry, file.doc_id, Some(&long)).unwrap()
        else {
            panic!("aperçu du corps modifié attendu");
        };
        assert_ne!(key, 0);
        assert!(count > saved_count, "{count} pages contre {saved_count}");
        let last = pmd_page_entry(&registry, file.doc_id, key, count - 1).unwrap();
        assert!(last.starts_with("<svg"));
        // La clé 0 montre toujours le fichier enregistré ; une clé périmée, rien.
        assert!(pmd_page_entry(&registry, file.doc_id, 0, saved_count).is_err());
        let again = pmd_preview_entry(&registry, file.doc_id, Some(&long)).unwrap();
        assert!(matches!(again, PmdPreview::Pages { key: k, .. } if k == key));
        let other = format!("{long}Encore.\n");
        let PmdPreview::Pages { key: newer, .. } =
            pmd_preview_entry(&registry, file.doc_id, Some(&other)).unwrap()
        else {
            panic!("aperçu attendu");
        };
        assert_ne!(newer, key);
        assert!(pmd_page_entry(&registry, file.doc_id, key, 0).is_err());
        // Corps qui ne pourrait pas être enregistré : les erreurs à la place des pages.
        let broken = format!("{}\n%PMD:end\n", file.content);
        let PmdPreview::Unavailable { reason, problems } =
            pmd_preview_entry(&registry, file.doc_id, Some(&broken)).unwrap()
        else {
            panic!("aperçu indisponible attendu");
        };
        assert_eq!(reason, "invalid");
        assert_eq!(problems[0].code, "marker-line");
        assert_eq!(problems[0].body_line, Some(broken.lines().count()));
        // Rien n'a été écrit.
        assert_eq!(fingerprint(&path), before);
    }

    #[test]
    fn enregistrer_sous_en_pmd_garde_la_tete_et_la_queue() {
        let (dir, _path, registry, file) = open_copy("pmd/demo.pmd");
        let doc = registry.pmd(file.doc_id).unwrap();
        let pending = PendingSaveAs::new();
        let body = format!("{}\nCopie.\n", file.content);
        // Sans extension : `.pmd` ajouté.
        let pick = pmd_save_as_pick_entry(
            &registry,
            &pending,
            &doc,
            file.doc_id,
            dir.path().join("copie"),
            &body,
        )
        .unwrap();
        assert_eq!((pick.format, pick.name.as_str()), ("pmd", "copie.pmd"));
        assert!(pick.losses.is_empty());
        let target = pending.0.take(pick.token).unwrap();
        let outcome =
            pmd_save_as_write_entry(&registry, file.doc_id, target.clone(), &body).unwrap();
        let PmdSaveAsOutcome::Saved {
            doc_id,
            pmd: Some(info),
            ..
        } = outcome
        else {
            panic!("attendu un enregistrement en PMD : {outcome:?}");
        };
        assert_eq!(doc_id, file.doc_id);
        assert_eq!(info.state, PmdState::Valid);
        assert_eq!(registry.path_of(doc_id), Some(target.clone()));
        let written = std::fs::read_to_string(&target).unwrap();
        let parts = &doc.opened.parts;
        assert_eq!(
            written,
            crate::pmd_file::assemble(&parts.head, &body, &parts.tail)
        );
        assert_eq!(registry.pmd(doc_id).unwrap().opened.parts.body, body);
        check_with_tool(&target);
    }

    #[test]
    fn enregistrer_sous_en_markdown_annonce_les_pertes_puis_ecrit_le_corps_seul() {
        let (dir, path, registry, file) = open_copy("pmd/demo.pmd");
        let doc = registry.pmd(file.doc_id).unwrap();
        let pending = PendingSaveAs::new();
        let pick = pmd_save_as_pick_entry(
            &registry,
            &pending,
            &doc,
            file.doc_id,
            dir.path().join("demo.md"),
            &file.content,
        )
        .unwrap();
        assert_eq!(pick.format, "markdown");
        assert!(pick.losses.contains(&"assetImages"), "{:?}", pick.losses);
        assert!(pick.losses.contains(&"fonts"), "{:?}", pick.losses);
        assert!(pick.losses.contains(&"style"), "{:?}", pick.losses);
        // Formulaire : champs (directives) et valeurs (section `form`).
        let (form_dir, _form_path, form_registry, form) = open_copy("pmd-edit/spec/form.pmd");
        let form_doc = form_registry.pmd(form.doc_id).unwrap();
        let form_pick = pmd_save_as_pick_entry(
            &form_registry,
            &pending,
            &form_doc,
            form.doc_id,
            form_dir.path().join("form.md"),
            &form.content,
        )
        .unwrap();
        assert!(
            form_pick.losses.contains(&"directives"),
            "{:?}",
            form_pick.losses
        );
        assert!(form_pick.losses.contains(&"form"), "{:?}", form_pick.losses);
        let original = fingerprint(&path);
        let target = pending.0.take(pick.token).unwrap();
        let outcome =
            pmd_save_as_write_entry(&registry, file.doc_id, target.clone(), &file.content).unwrap();
        assert!(matches!(outcome, PmdSaveAsOutcome::Saved { pmd: None, .. }));
        assert_eq!(std::fs::read_to_string(&target).unwrap(), file.content);
        // Le document est désormais un document Markdown, à son nouveau chemin ; le
        // fichier PMD d'origine n'a pas été touché.
        assert!(registry.pmd(file.doc_id).is_none());
        assert_eq!(registry.path_of(file.doc_id), Some(target));
        assert_eq!(fingerprint(&path), original);
    }

    #[test]
    fn enregistrer_sous_refuse_un_fichier_ouvert_dans_un_autre_onglet() {
        let (dir, _path, registry, file) = open_copy("pmd/demo.pmd");
        let other = dir.path().join("autre.md");
        std::fs::write(&other, "# Autre\n").unwrap();
        open_path(&registry, None, other.clone()).unwrap();
        let doc = registry.pmd(file.doc_id).unwrap();
        let pending = PendingSaveAs::new();
        assert!(matches!(
            pmd_save_as_pick_entry(&registry, &pending, &doc, file.doc_id, other.clone(), "x\n"),
            Err(AppError::OpenInAnotherTab { .. })
        ));
        assert!(matches!(
            pmd_save_as_write_entry(&registry, file.doc_id, other, "x\n"),
            Err(AppError::OpenInAnotherTab { .. })
        ));
    }

    /// `pmd pdf` sur `path` : les octets du PDF, ou `None` si l'outil refuse.
    fn tool_pdf(tool: &Path, path: &Path) -> Option<Vec<u8>> {
        let out = path.with_extension("outil.pdf");
        let run = std::process::Command::new(tool)
            .arg("pdf")
            .arg(path)
            .arg(&out)
            .output()
            .unwrap();
        if !run.status.success() {
            return None;
        }
        let bytes = std::fs::read(&out).unwrap();
        std::fs::remove_file(out).unwrap();
        Some(bytes)
    }

    /// X1 (0.4.0, décision 13) : PDF identique octet pour octet à `pmd pdf` (outil
    /// `d2d8b89`) pour les 5 exemples de la spécification, `demo.pmd` et
    /// `form-record.pmd` ; un fichier que l'outil refuse est refusé aussi.
    #[test]
    fn export_pdf_identique_a_pmd_pdf() {
        let Some(tool) = pmd_tool() else {
            eprintln!("PMD_BIN absent : comparaison avec `pmd pdf` sautée");
            return;
        };
        let files = [
            "pmd-edit/spec/article.pmd",
            "pmd-edit/spec/form.pmd",
            "pmd-edit/spec/invoice.pmd",
            "pmd-edit/spec/minimal.pmd",
            "pmd-edit/spec/report.pmd",
            "pmd/demo.pmd",
            "pmd-edit/layout/form-record.pmd",
        ];
        let mut compared = 0;
        for relative in files {
            let (dir, path, registry, file) = open_copy(relative);
            let before = std::fs::read(&path).unwrap();
            let ours = pmd_pdf_entry(&registry, file.doc_id, &file.content).unwrap();
            match (tool_pdf(&tool, &path), ours) {
                (Some(expected), Ok(pdf)) => {
                    assert!(pdf == expected, "{relative} : PDF différent de `pmd pdf`");
                    compared += 1;
                }
                (None, Err(refusal)) => {
                    eprintln!("{relative} : refusé, comme par l'outil ({refusal:?})")
                }
                (Some(_), Err(refusal)) => panic!("{relative} : refusé à tort : {refusal:?}"),
                (None, Ok(_)) => panic!("{relative} : l'outil refuse, Celvrite non"),
            }
            // L'export n'écrit jamais dans le fichier ni à côté.
            assert_eq!(std::fs::read(&path).unwrap(), before, "{relative}");
            assert_eq!(names(dir.path()).len(), 1, "{relative}");
        }
        assert!(compared >= 5, "{compared} fichiers comparés");
    }

    /// X1 : corps modifié (pas enregistré) : le PDF est celui du fichier qui serait
    /// enregistré, octet pour octet celui de `pmd pdf` sur ce fichier ; le document, sa
    /// référence et le fichier ne changent pas.
    #[test]
    fn export_pdf_d_un_corps_modifie_identique_a_pmd_pdf() {
        let Some(tool) = pmd_tool() else {
            eprintln!("PMD_BIN absent : comparaison avec `pmd pdf` sautée");
            return;
        };
        for relative in ["pmd/demo.pmd", "pmd-edit/layout/form-record.pmd"] {
            let (dir, path, registry, file) = open_copy(relative);
            let before = std::fs::read(&path).unwrap();
            let known = registry.known(file.doc_id);
            let body = format!("{}\nUn paragraphe ajouté pour l'export.\n", file.content);
            let pdf = pmd_pdf_entry(&registry, file.doc_id, &body)
                .unwrap()
                .unwrap();
            let doc = registry.pmd(file.doc_id).unwrap();
            let expected_file = dir.path().join("attendu.pmd");
            let prepared = crate::pmd_file::prepare_save(&doc.opened, &body).unwrap();
            std::fs::write(&expected_file, &prepared.content).unwrap();
            let expected = tool_pdf(&tool, &expected_file).expect("l'outil accepte le fichier");
            assert!(pdf == expected, "{relative} : PDF différent de `pmd pdf`");
            assert_eq!(std::fs::read(&path).unwrap(), before);
            assert_eq!(registry.known(file.doc_id), known);
            assert_eq!(doc.opened.parts.body, file.content, "document inchangé");
        }
    }

    /// X1 : un corps refusé (caractère absent des polices) : même raison et même ligne
    /// que l'enregistrement, aucun PDF.
    #[test]
    fn export_pdf_refuse_un_corps_non_valide() {
        let (dir, path, registry, file) = open_copy("pmd/demo.pmd");
        let before = std::fs::read(&path).unwrap();
        // P3 (0.5.0) : modifié. Le grec est désormais dans les polices de demo.pmd
        // (`Ωméga` passait) ; l'arménien n'y est pas (l'hébreu, écrit de droite à
        // gauche, donne `not-implemented` et non `missing-glyph`).
        let body = format!("{}\nԱրև\n", file.content);
        let refusal = pmd_pdf_entry(&registry, file.doc_id, &body)
            .unwrap()
            .unwrap_err();
        let saved = refused(save_pmd_entry(&registry, file.doc_id, &body).unwrap());
        assert_eq!(
            refusal, saved,
            "mêmes raisons et mêmes lignes que l'enregistrement"
        );
        assert_eq!(refusal.problems[0].code, "missing-glyph");
        assert_eq!(refusal.problems[0].body_line, Some(body.lines().count()));
        assert_eq!(std::fs::read(&path).unwrap(), before);
        assert_eq!(names(dir.path()), vec!["demo.pmd"]);
    }

    /// P5 (0.5.0) : documents PMD produits par l'écrivain du front pour le nouvel
    /// export PDF : les références de `tests/fixtures/pmd/` (page de l'export PMD), et
    /// chacune avec la page du PDF (`PDF_PAGE`, A4 et Letter, numéros n / N).
    fn markdown_pdf_inputs() -> Vec<(String, String)> {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/pmd");
        let mut names: Vec<_> = std::fs::read_dir(&dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .filter(|n| n.ends_with(".pmd"))
            .collect();
        names.sort();
        let numbers = r#"@bottom-center { content: counter(page) " / " counter(pages); }"#;
        let mut inputs = Vec::new();
        for name in names {
            let content = std::fs::read_to_string(dir.join(&name)).unwrap();
            let page = "@page { size: A4; margin: 25mm; }";
            assert!(content.contains(page), "{name} : règle @page attendue");
            for size in ["A4", "letter"] {
                let pdf_page = format!("@page {{ size: {size}; margin: 25mm; {numbers} }}");
                inputs.push((format!("{name} ({size})"), content.replace(page, &pdf_page)));
            }
            inputs.push((name, content));
        }
        // S1 (0.5.0) : documents PMD du nouvel export PDF tels que l'écrivain les produit
        // (lignes de tableau `{.alt}`, fonds, filets), en A4 et en Letter.
        let pdf_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/pmd-pdf");
        let mut pdf_names: Vec<_> = std::fs::read_dir(&pdf_dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .filter(|n| n.ends_with(".pmd"))
            .collect();
        pdf_names.sort();
        assert!(!pdf_names.is_empty(), "tests/fixtures/pmd-pdf vide");
        for name in pdf_names {
            let content = std::fs::read_to_string(pdf_dir.join(&name)).unwrap();
            assert!(
                content.contains("@page { size: A4;"),
                "{name} : page du PDF attendue"
            );
            let letter = content.replace("@page { size: A4;", "@page { size: letter;");
            inputs.push((format!("pmd-pdf/{name} (letter)"), letter));
            inputs.push((format!("pmd-pdf/{name}"), content));
        }
        inputs
    }

    /// P5 (0.5.0) : le nouvel export PDF est identique octet pour octet à `pmd pdf`
    /// (outil d2d8b89) pour chaque fixture et la démo, page de l'export PMD et pages
    /// du PDF. Obligatoire en CI (PMD_REQUIRED=1).
    #[test]
    fn export_pdf_markdown_identique_a_pmd_pdf() {
        let Some(tool) = pmd_tool() else {
            eprintln!("PMD_BIN absent : comparaison avec `pmd pdf` sautée");
            return;
        };
        let dir = tempfile::tempdir().unwrap();
        let inputs = markdown_pdf_inputs();
        // S1 (0.5.0) : modifié. En plus, les 4 documents du PDF (pmd-pdf/), en A4 et en Letter.
        assert_eq!(
            inputs.len(),
            18 * 3 + 4 * 2,
            "18 références × 3 pages, 4 PDF × 2 pages"
        );
        for (index, (name, pmd)) in inputs.iter().enumerate() {
            let file = dir.path().join(format!("{index}.pmd"));
            std::fs::write(&file, pmd).unwrap();
            let expected = tool_pdf(&tool, &file).unwrap_or_else(|| panic!("{name} : pmd pdf"));
            let ours = markdown_pdf_entry(pmd).unwrap_or_else(|r| panic!("{name} : {r:?}"));
            assert!(ours == expected, "{name} : PDF différent de `pmd pdf`");
        }
    }

    /// P5 (0.5.0, décision D3) : un caractère absent des polices intégrées est refusé
    /// (`missing-glyph`), aucun PDF n'est produit, rien n'est écrit. Le front refuse
    /// avant (`producePmd`) ; ceci est le filet du côté de Rust.
    #[test]
    fn export_pdf_markdown_refuse_un_caractere_absent() {
        let dir = tempfile::tempdir().unwrap();
        let demo = std::fs::read_to_string(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/pmd/demo.pmd"),
        )
        .unwrap();
        let pmd = demo.replacen("%PMD:body\n", "%PMD:body\nԱրև\n\n", 1);
        let refusal = markdown_pdf_entry(&pmd).unwrap_err();
        assert_eq!(refusal.reason, "invalid");
        assert_eq!(refusal.problems[0].code, "missing-glyph");
        assert_eq!(names(dir.path()), Vec::<String>::new());
    }

    /// I2 (0.5.0) : la vérification donne le même verdict que la production du PDF,
    /// sans rien écrire : accepté pour chaque référence, refus pour un caractère absent
    /// des polices et pour l'hébreu (`not-implemented` de `pmd-layout`).
    #[test]
    fn verification_pdf_markdown_meme_verdict_que_la_production() {
        for (name, pmd) in markdown_pdf_inputs() {
            assert_eq!(
                check_markdown_pdf_entry(&pmd),
                MarkdownPdfCheck::Ok,
                "{name}"
            );
        }
        let demo = std::fs::read_to_string(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/pmd/demo.pmd"),
        )
        .unwrap();
        for (text, code) in [("Արև", "missing-glyph"), ("שלום", "not-implemented")] {
            let pmd = demo.replacen("%PMD:body\n", &format!("%PMD:body\n{text}\n\n"), 1);
            let MarkdownPdfCheck::Refused { refusal } = check_markdown_pdf_entry(&pmd) else {
                panic!("{text} accepté");
            };
            assert_eq!(refusal, markdown_pdf_entry(&pmd).unwrap_err());
            assert_eq!(refusal.problems[0].code, code, "{text}");
        }
    }

    /// P5 (0.5.0) : une image SVG non dessinée (texte) est refusée par Rust si elle
    /// arrivait jusque-là (le front l'a remplacée par son texte, P1).
    #[test]
    fn export_pdf_markdown_refuse_un_svg_non_dessine() {
        let demo = std::fs::read_to_string(
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/pmd/demo.pmd"),
        )
        .unwrap();
        let head = "%PMD:asset image-1 image/svg+xml base64\n";
        let at = demo.find(head).unwrap() + head.len();
        let end = demo[at..].find("%PMD:end").unwrap() + at;
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><text>x</text></svg>"#;
        let base64 = base64_of(svg.as_bytes());
        let pmd = format!("{}{base64}\n{}", &demo[..at], &demo[end..]);
        let refusal = markdown_pdf_entry(&pmd).unwrap_err();
        assert_eq!(refusal.problems[0].code, "not-implemented");
    }

    /// Base64 standard (tests seulement).
    fn base64_of(bytes: &[u8]) -> String {
        const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = String::new();
        for chunk in bytes.chunks(3) {
            let n = chunk
                .iter()
                .enumerate()
                .fold(0u32, |n, (i, b)| n | (u32::from(*b) << (16 - 8 * i)));
            for i in 0..4 {
                if i <= chunk.len() {
                    out.push(T[(n >> (18 - 6 * i) & 63) as usize] as char);
                } else {
                    out.push('=');
                }
            }
        }
        out
    }

    /// P5 (0.5.0) : temps du nouvel export PDF sur un document long (mesure lancée à
    /// la main : `CELVRITE_LONG_PMD=<fichier> cargo test --release -- --ignored
    /// mesure_export_pdf_markdown_long --nocapture`).
    #[test]
    #[ignore = "mesure, lancée à la main"]
    fn mesure_export_pdf_markdown_long() {
        let path = std::env::var("CELVRITE_LONG_PMD").expect("CELVRITE_LONG_PMD");
        let pmd = std::fs::read_to_string(path).unwrap();
        for run in 1..=5 {
            let start = std::time::Instant::now();
            let pdf = markdown_pdf_entry(&pmd).unwrap();
            println!(
                "essai {run} : {} ms, PDF de {} octets",
                start.elapsed().as_millis(),
                pdf.len()
            );
        }
    }

    #[test]
    fn write_pdf_refuse_ce_qui_n_est_pas_un_pdf() {
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("a.pdf");
        let registry = DocumentRegistry::new();
        assert!(matches!(
            crate::export::write_pdf(&registry, &target, b"pas un pdf"),
            Err(AppError::InvalidExportContent { .. })
        ));
        assert!(!target.exists());
        crate::export::write_pdf(&registry, &target, b"%PDF-1.7\n").unwrap();
        assert!(target.exists());
    }

    /// X2 (0.4.0) : pertes et titre de l'export HTML d'un PMD.
    #[test]
    fn export_html_pertes_et_titre() {
        let (_dir, _path, registry, file) = open_copy("pmd-edit/spec/report.pmd");
        let info = pmd_export_info_entry(&registry, file.doc_id, &file.content).unwrap();
        assert!(info.title.is_some(), "report.pmd a un titre");
        for loss in ["style", "comments"] {
            assert!(info.losses.contains(&loss), "{loss} : {:?}", info.losses);
        }
        // Corps purement Markdown, sans métadonnées de style ni polices : rien inventé.
        let dir = tempfile::tempdir().unwrap();
        let plain = dir.path().join("simple.pmd");
        std::fs::write(&plain, "%PMD-0.1\n%PMD:meta\ntitle: Simple\n%PMD:body\n# Simple\n\nTexte *simple*.\n%PMD:end\n").unwrap();
        let registry = DocumentRegistry::new();
        let OpenOutcome::Opened(file) = open_path(&registry, None, plain).unwrap() else {
            panic!("ouverture attendue");
        };
        let info = pmd_export_info_entry(&registry, file.doc_id, &file.content).unwrap();
        assert_eq!(info.losses, Vec::<&str>::new());
        assert_eq!(info.title.as_deref(), Some("Simple"));
    }

    // X5 (0.4.0) : modifié. Avant, toute autre extension (« .txt ») donnait du
    // Markdown ; désormais seuls .md et .markdown le donnent, le reste reste PMD,
    // « .pmd » ajouté au nom entier.
    #[test]
    fn le_format_suit_l_extension_choisie() {
        let dir = tempfile::tempdir().unwrap();
        let d = dir.path();
        let t = |p: &str| pmd_save_as_target(d.join(p)).unwrap();
        assert_eq!(t("a.pmd"), (d.join("a.pmd"), "pmd"));
        assert_eq!(t("a.PMD"), (d.join("a.PMD"), "pmd"));
        assert_eq!(t("a"), (d.join("a.pmd"), "pmd"));
        assert_eq!(t("a.md"), (d.join("a.md"), "markdown"));
        assert_eq!(t("a.MD"), (d.join("a.MD"), "markdown"));
        assert_eq!(t("a.markdown"), (d.join("a.markdown"), "markdown"));
        assert_eq!(t("a.txt"), (d.join("a.txt.pmd"), "pmd"));
        assert_eq!(t("rapport.v2"), (d.join("rapport.v2.pmd"), "pmd"));
    }

    // X5 (0.4.0) : « rapport.v2 » choisi, « rapport.v2.pmd » existe : refus, le
    // fichier existant n'est pas touché ; tapé en entier, il a été confirmé.
    #[test]
    fn enregistrer_sous_pmd_ne_remplace_pas_le_nom_complete() {
        let dir = tempfile::tempdir().unwrap();
        let taken = dir.path().join("rapport.v2.pmd");
        std::fs::write(&taken, b"ancien").unwrap();
        let err = pmd_save_as_target(dir.path().join("rapport.v2")).unwrap_err();
        assert!(matches!(err, AppError::AppendedNameExists { .. }));
        assert_eq!(std::fs::read(&taken).unwrap(), b"ancien");
        assert_eq!(pmd_save_as_target(taken.clone()).unwrap(), (taken, "pmd"));
    }
}
