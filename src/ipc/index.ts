/**
 * Couche d'accès au backend Rust.
 *
 * Toutes les commandes `invoke` sont typées ici, et nulle part ailleurs : si une
 * signature change côté Rust, il n'y a qu'un fichier à mettre à jour. Les noms des
 * commandes et de leurs arguments sont vérifiés des deux côtés contre
 * `src-tauri/ipc-contract.json` (tests `ipc-contract.test.ts` et `cargo test`). Le reste de
 * l'application dépend de l'interface `FileApi`, ce qui permet de la remplacer par
 * une fausse implémentation dans les tests.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { t } from "../i18n";

export type LineEnding = "lf" | "crlf";

/**
 * Identifiant opaque d'un document, attribué par Rust (`registry.rs`).
 * Le front n'envoie jamais de chemin pour écrire : seulement cet identifiant.
 */
export type DocId = number;

/** Résultat de « Ouvrir » : fichier lu, ou déjà ouvert dans un onglet (4.4). */
export type OpenOutcome =
  | ({ kind: "opened" } & OpenedFile)
  | { kind: "alreadyOpen"; docId: DocId }
  /**
   * 6.3 : fichier de plus de 20 Mo, PAS lu : demander confirmation, puis
   * `openLarge(token)`. Nom et taille pour la question, jamais le chemin.
   */
  | { kind: "tooLarge"; token: number; name: string; size: number };

export interface OpenedFile {
  docId: DocId;
  /** Pour l'affichage uniquement. */
  path: string;
  content: string;
  lineEnding: LineEnding;
  hasBom: boolean;
  /** Le fichier mélangeait LF et CRLF (uniformisé au prochain enregistrement). */
  mixedLineEndings: boolean;
  /** `\r` isolés convertis en LF au prochain enregistrement (signalé, 4.8). */
  loneCr: boolean;
  /**
   * 0.4.0 : document PMD : `content` est alors son corps seul (la tête et la queue du
   * fichier restent côté Rust). Absent pour un fichier Markdown.
   */
  pmd?: PmdInfo;
}

/** 0.4.0 : une erreur d'un fichier PMD (code de l'outil de référence, ligne du corps). */
export interface PmdProblem {
  code: string;
  /** Message de l'outil, en anglais (affiché en détail). */
  message: string;
  /** Ligne dans le corps (celle de l'éditeur), `null` hors du corps. */
  bodyLine: number | null;
  fileLine: number;
}

/** 0.4.0 : état d'un document PMD (`pmd_file.rs`, décisions 4 et 6). */
export interface PmdInfo {
  state: "valid" | "errors" | "readOnly";
  readOnly: ("comments" | "signature")[];
  problems: PmdProblem[];
  hasLayout: boolean;
}

/**
 * 0.4.0 : aperçu d'un document PMD (pages demandées une par une). E1 : `key` est à
 * redonner à chaque page (0 : le fichier enregistré ; sinon le corps modifié).
 */
export type PmdPreview =
  | { kind: "pages"; count: number; widthPt: string; heightPt: string; key: number }
  | {
      kind: "unavailable";
      reason: "refused" | "invalid" | "layout" | "staleLayout";
      problems: PmdProblem[];
    };

/** Format exact de `AppError` sérialisé par Rust (voir `src-tauri/src/error.rs`). */
export type AppError =
  | { kind: "notFound"; path: string }
  | { kind: "permissionDenied"; path: string }
  | { kind: "invalidEncoding"; path: string }
  | { kind: "invalidPath"; path: string }
  | { kind: "unknownDocument"; path: string; detail: string }
  | { kind: "documentNotSaved"; path: string }
  | { kind: "openInAnotherTab"; path: string }
  | { kind: "appendedNameExists"; path: string }
  | { kind: "recentMissing"; path: string }
  /** 5.5 : image de plus de 20 Mo (`detail` : taille en octets). */
  | { kind: "imageTooLarge"; path: string; detail: string }
  /** 5.5 : extension ou contenu (signature) qui n'est pas une image acceptée. */
  | { kind: "notAnImage"; path: string }
  /** 5.5 : chemin réseau ou de périphérique, refusé sans aucun accès. */
  | { kind: "networkPathRefused"; path: string }
  /** 5.5 : cible qui n'est pas un fichier local (`http:`, `data:`...). */
  | { kind: "imageNotLocal"; path: string }
  /**
   * R1 (0.3.0) : contenu d'export qui n'a pas la forme du format (PMD : première ligne
   * `%PMD-0.1`, dernière `%PMD:end`). Rien n'est écrit. `detail` : extension du format.
   */
  | { kind: "invalidExportContent"; path: string; detail: string }
  /** 5.6 : élément déposé inconnu ou déjà utilisé (identifiant à usage unique). */
  | { kind: "unknownDrop"; path: string }
  /** 6.3 : jeton d'ouverture d'un gros fichier inconnu ou déjà utilisé. */
  | { kind: "unknownPendingOpen"; path: string }
  /** V1 (0.4.0) : fichier `.pmd` qui n'est pas du Portable Markdown (PageMaker...). */
  | { kind: "pmdNotPmd"; path: string }
  /** V1 (0.4.0) : version de PMD autre que 0.1 (`detail` : la version lue). */
  | { kind: "pmdUnsupportedVersion"; path: string; detail: string }
  /** V1 (0.4.0) : enveloppe illisible : `bom`, ou `<code>:<ligne du fichier>`. */
  | { kind: "pmdUnreadable"; path: string; detail: string }
  /** V1 (0.4.0) : enregistrement d'un PMD refusé (pas encore possible). Rien n'est écrit. */
  | { kind: "pmdNotSavable"; path: string }
  /** V1 (0.4.0) : page d'aperçu inexistante (`detail` : son numéro). */
  | { kind: "pmdPageMissing"; path: string; detail: string }
  | { kind: "io"; path: string; detail: string };

export interface SavedAs {
  docId: DocId;
  path: string;
}

export type UnsavedChoice = "save" | "discard" | "cancel";

export interface SaveRequest {
  content: string;
  lineEnding: LineEnding;
  hasBom: boolean;
}

export interface FileApi {
  /** `null` si l'utilisateur annule. */
  openDialog(): Promise<OpenOutcome | null>;
  save(docId: DocId, req: SaveRequest): Promise<void>;
  /**
   * `docId` vaut `null` pour un document jamais enregistré. Renvoie l'identifiant
   * (conservé s'il existait) et le chemin choisi, ou `null` si l'utilisateur annule.
   */
  saveAs(docId: DocId | null, suggestedName: string, req: SaveRequest): Promise<SavedAs | null>;
  /** Indique à Rust que ce document n'est plus affiché. */
  release(docId: DocId): Promise<void>;
  askUnsavedChanges(fileName: string): Promise<UnsavedChoice>;
  /**
   * Fermeture de la fenêtre avec plusieurs documents modifiés (4.5) : une seule
   * question (Tout enregistrer / Ne rien enregistrer / Annuler), même commande Rust.
   */
  askUnsavedChangesMany(fileNames: readonly string[]): Promise<UnsavedChoice>;
}

/** Textes d'un dialogue de confirmation (déjà traduits). */
export interface ConfirmText {
  title: string;
  message: string;
  confirm: string;
  cancel: string;
}

/** Image choisie par le dialogue natif (voir `choose_image` côté Rust). */
export interface ChosenImage {
  /** Chaîne à insérer telle quelle comme destination de l'image. */
  markdownPath: string;
  /** `true` : URI `file:///` absolue (pas de chemin relatif possible). */
  absolute: boolean;
}

export interface DialogApi {
  /** Dialogue natif à deux boutons. `true` si l'utilisateur confirme. */
  confirm(text: ConfirmText): Promise<boolean>;
}

/** Entrée de la liste des fichiers récents (tenue par Rust, 4.7). */
export interface RecentEntry {
  /** Identifiant à renvoyer pour l'ouvrir : le front n'envoie jamais de chemin. */
  id: number;
  name: string;
  /** Dossier, pour l'infobulle seulement. */
  dir: string;
  /** 0.4.0 : sorte du document, d'après son extension (badge « PMD » du menu). */
  kind: "markdown" | "pmd";
}

export interface RecentApi {
  list(): Promise<RecentEntry[]>;
  /** Fichier disparu : erreur `recentMissing` (l'entrée est retirée côté Rust). */
  open(id: number): Promise<OpenOutcome>;
}

/** Fichiers récents (implémentation réelle). */
export const tauriRecentApi: RecentApi = {
  list: () => invoke<RecentEntry[]>("list_recent", {}),
  open: (id) => invoke<OpenOutcome>("open_recent", { id }),
};

/** Choix d'une image sur le disque (le dialogue est ouvert par Rust). */
export interface ImageApi {
  /**
   * Dialogue natif « Choisir une image » (Rust ne lit pas l'image). `null` si
   * l'utilisateur annule ; erreur `documentNotSaved` si le document n'a pas de
   * chemin (`docId` nul ou inconnu).
   */
  chooseImage(docId: DocId | null): Promise<ChosenImage | null>;
  /**
   * 5.5 : lit l'image `target` (destination écrite dans le Markdown) pour
   * l'afficher. Une cible relative est résolue par Rust depuis le dossier du
   * document `docId` ; `null` (jamais enregistré) : erreur `documentNotSaved` pour
   * une cible relative, les absolues fonctionnent.
   */
  readImage(docId: DocId | null, target: string): Promise<LoadedImage>;
}

/** Image lue par `read_image` : type détecté d'après le contenu, et ses octets. */
export interface LoadedImage {
  mime: string;
  bytes: Uint8Array;
}

/**
 * Corps binaire de `read_image` : `[longueur du type][type ASCII][octets]` (voir
 * `image_response_body` côté Rust).
 */
export function parseImageResponse(body: ArrayBuffer | Uint8Array): LoadedImage {
  const all = body instanceof Uint8Array ? body : new Uint8Array(body);
  const length = all[0] ?? 0;
  const mime = String.fromCharCode(...all.subarray(1, 1 + length));
  if (all.length === 0 || !mime.startsWith("image/")) {
    throw new Error("réponse d'image invalide");
  }
  return { mime, bytes: all.subarray(1 + length) };
}

const APP_ERROR_KINDS = new Set<string>([
  "notFound",
  "permissionDenied",
  "invalidEncoding",
  "invalidPath",
  "unknownDocument",
  "documentNotSaved",
  "openInAnotherTab",
  "appendedNameExists",
  "recentMissing",
  "imageTooLarge",
  "notAnImage",
  "networkPathRefused",
  "imageNotLocal",
  "invalidExportContent",
  "unknownDrop",
  "unknownPendingOpen",
  "pmdNotPmd",
  "pmdUnsupportedVersion",
  "pmdUnreadable",
  "pmdNotSavable",
  "pmdPageMissing",
  "io",
]);

/** Garde de type : distingue nos erreurs Rust de toute autre exception. */
export function isAppError(value: unknown): value is AppError {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.kind === "string" && APP_ERROR_KINDS.has(v.kind) && typeof v.path === "string";
}

/** 0.4.0 (V1) : aperçu d'un document PMD, calculé et gardé côté Rust. */
export interface PmdApi {
  /**
   * E1 : `body` : corps modifié dans l'éditeur, pas encore enregistré (`null` : le
   * fichier enregistré). Mêmes vérifications que l'enregistrement.
   */
  preview(docId: DocId, body: string | null): Promise<PmdPreview>;
  /** Page `index` (de 0) en SVG nettoyé : à afficher seulement dans un `<img>`. */
  page(docId: DocId, key: number, index: number): Promise<string>;
}

export const tauriPmdApi: PmdApi = {
  preview: (docId, body) => invoke<PmdPreview>("pmd_preview", { docId, body }),
  page: (docId, key, index) => invoke<string>("pmd_page", { docId, key, index }),
};

/**
 * E1 (0.4.0) : pourquoi un PMD n'a pas été enregistré (rien n'est écrit, le document
 * reste « modifié »). `diskNotPmd` (E3) : le fichier a été remplacé sur le disque par
 * un fichier qu'on ne sait pas découper.
 */
export interface PmdRefusal {
  reason: "readOnly" | "markerLine" | "invalid" | "layoutNotRecorded" | "diskNotPmd";
  problems: PmdProblem[];
}

/** E1 (0.4.0) : résultat de l'enregistrement d'un PMD. */
export type PmdSaveOutcome =
  | { kind: "saved"; info: PmdInfo; layoutRecorded: boolean }
  | { kind: "refused"; refusal: PmdRefusal };

/** E2 (0.4.0) : ce qu'un PMD perd en Markdown (le corps seul). */
export type MarkdownLoss =
  | "assetImages"
  | "directives"
  | "attributes"
  | "style"
  | "fonts"
  | "form"
  | "comments"
  | "signature";

/** E2 (0.4.0) : chemin choisi dans « Enregistrer sous », avant l'écriture. */
export interface PmdSaveAsPick {
  token: number;
  format: "pmd" | "markdown";
  name: string;
  /** Vide en PMD. */
  losses: MarkdownLoss[];
}

/**
 * E2 (0.4.0) : résultat de l'écriture. `pmd` `null` : le document est désormais un
 * document Markdown ; sinon, toujours un PMD, à son nouveau chemin.
 */
export type PmdSaveAsOutcome =
  | { kind: "saved"; docId: DocId; path: string; pmd: PmdInfo | null }
  | { kind: "refused"; refusal: PmdRefusal };

/** E1, E2 (0.4.0) : enregistrer un document PMD. */
export interface PmdFileApi {
  save(docId: DocId, body: string): Promise<PmdSaveOutcome>;
  /** Dialogue « Enregistrer sous » (PMD ou Markdown) ; `null` : annulé. Rien n'est écrit. */
  pickSaveAs(docId: DocId, suggestedName: string, body: string): Promise<PmdSaveAsPick | null>;
  writeSaveAs(docId: DocId, token: number, body: string): Promise<PmdSaveAsOutcome>;
}

/** X1 (0.4.0) : résultat de l'export PDF fidèle d'un PMD. */
export type PmdPdfOutcome =
  | { kind: "written"; path: string }
  | { kind: "refused"; refusal: PmdRefusal }
  | { kind: "cancelled" };

/** X2 (0.4.0) : pertes de l'export HTML d'un PMD et `title` de ses métadonnées. */
export interface PmdExportInfo {
  losses: MarkdownLoss[];
  title: string | null;
}

/** X1, X2 (0.4.0) : exports d'un document PMD ouvert (corps actuel de l'éditeur). */
export interface PmdExportApi {
  /** Produit le PDF (Rust, `pmd-layout`), puis « Exporter sous » et écriture. */
  exportPdf(docId: DocId, body: string, suggestedName: string): Promise<PmdPdfOutcome>;
  info(docId: DocId, body: string): Promise<PmdExportInfo>;
}

export const tauriPmdExportApi: PmdExportApi = {
  exportPdf: (docId, body, suggestedName) =>
    invoke<PmdPdfOutcome>("export_pmd_pdf", {
      text: { title: t.export.pdfPmdDialogTitle, filterName: t.export.pdfFilter },
      docId,
      body,
      suggestedName,
    }),
  info: (docId, body) => invoke<PmdExportInfo>("pmd_export_info", { docId, body }),
};

/**
 * P5 (0.5.0, D1) : nouvel export PDF d'un document Markdown, par `pmd-layout`. Le
 * document PMD est produit par le front (`producePmd`, page `PDF_PAGE`) ; Rust le
 * met en page avant « Exporter sous », puis écrit le PDF. Branché à l'étape 3 (I1).
 */
export interface MarkdownPdfApi {
  /**
   * I2 (0.5.0) : le document se met-il en page ? Sans dialogue ni écriture, AVANT la
   * question des pertes (refus, puis question, puis dialogue, puis écriture).
   */
  check(pmd: string): Promise<MarkdownPdfCheck>;
  exportPdf(docId: DocId | null, pmd: string, suggestedName: string): Promise<PmdPdfOutcome>;
}

/**
 * UP2 (0.5.1) : mises à jour au lancement (`src-tauri/src/update.rs`). Le front
 * n'appelle `check` qu'avec le choix de l'utilisateur, après son accord (U1) ; jamais
 * pour « Ne jamais vérifier ». Utilisé par `update/controller.ts` (étape 3).
 */
export type UpdateMode = "auto" | "notify";

/** Pourquoi ce format installé ne se met pas à jour lui-même (U5, décision 5). */
export type UpdateNotifyReason = "systemPackage" | "msi" | "unknown";

export type UpdateStatus =
  | { kind: "upToDate" }
  | {
      kind: "available";
      version: string;
      /** Page de la release (bandeau « Celvrite X.Y.Z est disponible », U3). */
      page: string;
      notifyReason: UpdateNotifyReason | null;
    }
  /** Téléchargée, signature vérifiée : « Mettre à jour et redémarrer » (U4). */
  | { kind: "ready"; version: string; page: string }
  /** Hors ligne, erreur, signature fausse : rien à afficher (U2). */
  | { kind: "failed" };

/** Installation qui n'a pas eu lieu (réussie, elle redémarre Celvrite sans répondre). */
export type UpdateInstallOutcome = { kind: "notReady" } | { kind: "failed"; detail: string };

export interface UpdateApi {
  /** Une seule vérification par lancement : un second appel redonne la première réponse. */
  check(mode: UpdateMode): Promise<UpdateStatus>;
  /** Seulement après le clic et les questions de fermeture (décision 13, règle 5). */
  install(): Promise<UpdateInstallOutcome>;
  /**
   * UF1 : ouvre dans le navigateur la page de la release annoncée à ce lancement
   * (aucune adresse envoyée : Rust ouvre seulement celle-ci). `false` : non ouverte.
   */
  openPage(): Promise<boolean>;
}

export const tauriUpdateApi: UpdateApi = {
  check: (mode) => invoke<UpdateStatus>("update_check", { mode }),
  install: () => invoke<UpdateInstallOutcome>("update_install", {}),
  openPage: () => invoke<boolean>("update_open_page", {}),
};

/** I2 (0.5.0) : résultat de `check_markdown_pdf`. */
export type MarkdownPdfCheck = { kind: "ok" } | { kind: "refused"; refusal: PmdRefusal };

export const tauriMarkdownPdfApi: MarkdownPdfApi = {
  check: (pmd) => invoke<MarkdownPdfCheck>("check_markdown_pdf", { pmd }),
  exportPdf: (docId, pmd, suggestedName) =>
    invoke<PmdPdfOutcome>("export_markdown_pdf", {
      text: { title: t.export.pdfPmdDialogTitle, filterName: t.export.pdfFilter },
      docId,
      pmd,
      suggestedName,
    }),
};

export const tauriPmdFileApi: PmdFileApi = {
  save: (docId, body) => invoke<PmdSaveOutcome>("save_pmd", { docId, body }),
  pickSaveAs: (docId, suggestedName, body) =>
    invoke<PmdSaveAsPick | null>("pmd_save_as_pick", {
      text: {
        title: t.dialogs.saveAsTitle,
        pmdFilterName: t.dialogs.pmdFilter,
        markdownFilterName: t.dialogs.markdownFilter,
      },
      docId,
      suggestedName,
      body,
    }),
  writeSaveAs: (docId, token, body) =>
    invoke<PmdSaveAsOutcome>("pmd_save_as_write", { docId, token, body }),
};

/** Dialogues génériques (implémentation réelle). */
export const tauriDialogApi: DialogApi = {
  confirm: (text) => invoke<boolean>("ask_confirm", { text }),
};

/** Choix d'image (implémentation réelle). */
export const tauriImageApi: ImageApi = {
  chooseImage: (docId) =>
    invoke<ChosenImage | null>("choose_image", {
      text: { title: t.dialogs.chooseImageTitle, filterName: t.dialogs.imageFilter },
      docId,
    }),
  readImage: async (docId, target) =>
    parseImageResponse(await invoke<ArrayBuffer>("read_image", { docId, target })),
};

/** Formats écrits par Rust (`export.rs`) ; `pmd` depuis R1 (0.3.0). */
export type WrittenFormatId = "html" | "pmd";

/** 6.11 : écriture d'un export (le dialogue « Exporter sous » est ouvert par Rust). */
export interface ExportApi {
  /**
   * Ouvre « Exporter sous » (dossier du document, filtre du format), puis écrit
   * `content` par l'écriture atomique. Renvoie le chemin écrit (affichage), ou
   * `null` si l'utilisateur annule. Le document n'est jamais modifié.
   */
  exportFile(request: {
    readonly docId: DocId | null;
    /** Formats écrits par Rust (`export.rs`). */
    readonly format: WrittenFormatId;
    readonly title: string;
    readonly filterName: string;
    readonly suggestedName: string;
    readonly content: string;
  }): Promise<string | null>;
}

export const tauriExportApi: ExportApi = {
  exportFile: (r) =>
    invoke<string | null>("export_file", {
      text: { title: r.title, filterName: r.filterName },
      docId: r.docId,
      format: r.format,
      suggestedName: r.suggestedName,
      content: r.content,
    }),
};

/** Implémentation réelle, qui appelle les commandes Tauri. */
export const tauriFileApi: FileApi = {
  openDialog: () =>
    invoke<OpenOutcome | null>("open_file_dialog", {
      text: {
        title: t.dialogs.openTitle,
        filterName: t.dialogs.markdownFilter,
        documentsFilterName: t.dialogs.documentsFilter,
        pmdFilterName: t.dialogs.pmdFilter,
      },
    }),

  save: (docId, req) => invoke<undefined>("save_file", { docId, ...req }),

  saveAs: (docId, suggestedName, req) =>
    invoke<SavedAs | null>("save_file_as", {
      text: { title: t.dialogs.saveAsTitle, filterName: t.dialogs.markdownFilter },
      docId,
      suggestedName,
      ...req,
    }),

  release: (docId) => invoke<undefined>("release_document", { docId }),

  askUnsavedChanges: (fileName) =>
    invoke<UnsavedChoice>("ask_unsaved_changes", {
      text: {
        title: t.dialogs.unsavedTitle,
        message: t.dialogs.unsavedMessage(fileName),
        save: t.dialogs.unsavedSave,
        discard: t.dialogs.unsavedDiscard,
        cancel: t.dialogs.unsavedCancel,
      },
    }),

  askUnsavedChangesMany: (fileNames) =>
    invoke<UnsavedChoice>("ask_unsaved_changes", {
      text: {
        title: t.dialogs.unsavedTitle,
        message: t.dialogs.unsavedManyMessage(fileNames),
        save: t.dialogs.unsavedSaveAll,
        discard: t.dialogs.unsavedDiscardAll,
        cancel: t.dialogs.unsavedCancel,
      },
    }),
};

// --- 5.6 : glisser-déposer ------------------------------------------------------------

/** Élément déposé sur la fenêtre : jamais de chemin, seulement un identifiant. */
export interface DroppedItem {
  /** Identifiant à usage unique (0 : élément ignoré, rien à demander). */
  id: number;
  /** Nom du fichier ou du dossier, pour les messages. */
  name: string;
  kind: "image" | "markdown" | "folder" | "other";
}

/** Événement `marklite://drop` envoyé par Rust. */
export interface DropPayload {
  items: DroppedItem[];
  /** Point de dépôt, en pixels CSS de la fenêtre. */
  x: number;
  y: number;
}

export interface DropApi {
  /** Écoute les dépôts ; renvoie la fonction qui arrête l'écoute. */
  onDrop(listener: (payload: DropPayload) => void): Promise<() => void>;
  /** Chaîne à insérer pour une image déposée (même calcul que `choose_image`). */
  insertDroppedImage(docId: DocId | null, dropId: number): Promise<ChosenImage>;
  /** Ouvre un fichier Markdown déposé (même chemin que « Ouvrir »). */
  openDropped(dropId: number): Promise<OpenOutcome>;
}

/** Glisser-déposer (implémentation réelle). */
export const tauriDropApi: DropApi = {
  onDrop: (listener) =>
    listen<DropPayload>("marklite://drop", (event) => {
      listener(event.payload);
    }),
  insertDroppedImage: (docId, dropId) =>
    invoke<ChosenImage>("insert_dropped_image", { docId, dropId }),
  openDropped: (dropId) => invoke<OpenOutcome>("open_dropped", { dropId }),
};

// --- 6.3 : gros fichiers ------------------------------------------------------------

/** Lecture d'un gros fichier après confirmation (jeton de `tooLarge`). */
export const tauriLargeFileApi = {
  open: (token: number) => invoke<OpenOutcome>("open_large", { token }),
};

// --- 6.1 / 6.2 : fichiers reçus du système -------------------------------------------

/** Fichier reçu (arguments, second lancement, macOS) : un identifiant et un nom, jamais le chemin. */
export interface LaunchItem {
  id: number;
  name: string;
}

export interface LaunchApi {
  /** Écoute le signal « des fichiers attendent » ; renvoie la fonction qui arrête l'écoute. */
  onLaunch(listener: () => void): Promise<() => void>;
  /** Fichiers pas encore annoncés (chacun une seule fois). */
  pending(): Promise<LaunchItem[]>;
  /** Ouvre un fichier reçu (même chemin que « Ouvrir »). */
  open(id: number): Promise<OpenOutcome>;
}

/** Fichiers reçus du système (implémentation réelle). */
export const tauriLaunchApi: LaunchApi = {
  onLaunch: (listener) =>
    listen<null>("marklite://launch", () => {
      listener();
    }),
  pending: () => invoke<LaunchItem[]>("pending_launch_files", {}),
  open: (id) => invoke<OpenOutcome>("open_launched", { id }),
};

// --- 6.4 : menu de l'application (macOS) ---------------------------------------------

/**
 * Installe le menu de l'application sous macOS : « Quitter » (Cmd+Q) demande la
 * fermeture de la fenêtre au lieu de terminer l'application sans question. Sans
 * effet sous Windows et Linux.
 */
export const tauriAppMenuApi = {
  install: (quitLabel: string) => invoke<null>("install_app_menu", { quitLabel }),
};

// --- 6.7 : surveillance des fichiers --------------------------------------------------

/** État du fichier d'un document sur le disque, comparé à ce que MarkLite y a lu ou écrit. */
export interface FileStatus {
  state: "same" | "changed" | "missing";
  /** Empreinte du contenu actuel du disque (`null` : fichier absent). Jamais le contenu. */
  stamp: string | null;
}

/** Résultat d'un rechargement (mêmes règles que « Ouvrir »). */
export type ReloadOutcome =
  | ({ kind: "reloaded"; stamp: string } & OpenedFile)
  /** Plus de 20 Mo : rien n'est lu sans confirmation (6.3). */
  | { kind: "tooLarge"; size: number };

export interface WatchApi {
  /** Documents dont le fichier a peut-être changé (identifiants seulement). */
  onChanged(listener: (docIds: DocId[]) => void): Promise<() => void>;
  /** `null` : rien d'utile à dire (écriture en cours, fichier momentanément illisible). */
  status(docId: DocId): Promise<FileStatus | null>;
  reload(docId: DocId, allowLarge: boolean): Promise<ReloadOutcome>;
  /** Le contenu relu (`stamp`) est chargé : il devient la référence du document. */
  confirmReload(docId: DocId, stamp: string): Promise<void>;
}

/** Surveillance des fichiers (implémentation réelle). */
export const tauriWatchApi: WatchApi = {
  onChanged: (listener) =>
    listen<DocId[]>("marklite://file-changed", (event) => {
      listener(event.payload);
    }),
  status: (docId) => invoke<FileStatus | null>("file_status", { docId }),
  reload: (docId, allowLarge) => invoke<ReloadOutcome>("reload_file", { docId, allowLarge }),
  confirmReload: (docId, stamp) =>
    invoke<null>("confirm_reload", { docId, stamp }).then(() => undefined),
};

/** Question dont une seule réponse est risquée (déjà traduite). */
export interface ChoiceText {
  title: string;
  message: string;
  /** Réponse sûre : premier bouton, bouton par défaut (Entrée). */
  safe: string;
  /** Réponse risquée : seulement par un clic explicite. */
  risky: string;
  /** « Plus tard » : aussi la réponse si le dialogue est fermé (Échap) ; ne perd rien. */
  later: string;
}

export type Choice = "safe" | "risky" | "later";

export interface ChoiceApi {
  choose(text: ChoiceText): Promise<Choice>;
}

/** Question à réponse sûre par défaut (implémentation réelle, `ask_choice`). */
export const tauriChoiceApi: ChoiceApi = {
  choose: (text) => invoke<Choice>("ask_choice", { text }),
};

// --- 6.8 : récupération après plantage ------------------------------------------------

/** Copie d'un document modifié (jamais de chemin : Rust le retrouve par `docId`). */
export interface RecoveryCopy {
  name: string;
  docId: DocId | null;
  content: string;
  lineEnding: LineEnding;
  hasBom: boolean;
  mode: "raw" | "rich";
}

/** Copie laissée par une instance arrêtée (sans le texte ni le chemin). */
export interface RecoveryItem {
  id: number;
  name: string;
  /** Millisecondes depuis 1970 (UTC). */
  savedAt: number;
  hasPath: boolean;
  fileChanged: boolean;
  fileMissing: boolean;
}

/** Copie récupérée, à charger dans un onglet (marqué « modifié »). */
export interface Recovered {
  content: string;
  lineEnding: LineEnding;
  hasBom: boolean;
  mode: string;
  /** Chemin d'origine inscrit au registre ; `null` : fichier disparu ou déjà ouvert. */
  docId: DocId | null;
  path: string | null;
  fileChanged: boolean;
  /**
   * E3 (0.4.0) : copie d'un PMD rouverte en PMD (fichier inchangé depuis la copie) :
   * `content` est le corps récupéré. Absent : Markdown, ou corps d'un PMD proposé comme
   * document sans titre.
   */
  pmd?: PmdInfo;
}

export interface RecoveryApi {
  save(key: number, copy: RecoveryCopy): Promise<void>;
  clear(key: number): Promise<void>;
  pending(): Promise<RecoveryItem[]>;
  restore(id: number, key: number): Promise<Recovered>;
  discard(id: number): Promise<void>;
}

/** Copies de récupération (implémentation réelle). */
export const tauriRecoveryApi: RecoveryApi = {
  save: (key, copy) => invoke<null>("recovery_save", { key, copy }).then(() => undefined),
  clear: (key) => invoke<null>("recovery_clear", { key }).then(() => undefined),
  pending: () => invoke<RecoveryItem[]>("recovery_pending", {}),
  restore: (id, key) => invoke<Recovered>("recovery_restore", { id, key }),
  discard: (id) => invoke<null>("recovery_discard", { id }).then(() => undefined),
};
