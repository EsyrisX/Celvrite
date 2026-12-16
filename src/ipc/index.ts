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
import { t } from "../i18n";

export type LineEnding = "lf" | "crlf";

/**
 * Identifiant opaque d'un document, attribué par Rust (`registry.rs`).
 * Le front n'envoie jamais de chemin pour écrire : seulement cet identifiant.
 */
export type DocId = number;

/** Résultat de « Ouvrir » : fichier lu, ou déjà ouvert dans un onglet (4.4). */
export type OpenOutcome = ({ kind: "opened" } & OpenedFile) | { kind: "alreadyOpen"; docId: DocId };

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
}

/** Format exact de `AppError` sérialisé par Rust (voir `src-tauri/src/error.rs`). */
export type AppError =
  | { kind: "notFound"; path: string }
  | { kind: "permissionDenied"; path: string }
  | { kind: "invalidEncoding"; path: string }
  | { kind: "invalidPath"; path: string }
  | { kind: "unknownDocument"; path: string; detail: string }
  | { kind: "documentNotSaved"; path: string }
  | { kind: "openInAnotherTab"; path: string }
  | { kind: "recentMissing"; path: string }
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
}

const APP_ERROR_KINDS = new Set<string>([
  "notFound",
  "permissionDenied",
  "invalidEncoding",
  "invalidPath",
  "unknownDocument",
  "documentNotSaved",
  "openInAnotherTab",
  "recentMissing",
  "io",
]);

/** Garde de type : distingue nos erreurs Rust de toute autre exception. */
export function isAppError(value: unknown): value is AppError {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.kind === "string" && APP_ERROR_KINDS.has(v.kind) && typeof v.path === "string";
}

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
};

/** Implémentation réelle, qui appelle les commandes Tauri. */
export const tauriFileApi: FileApi = {
  openDialog: () =>
    invoke<OpenOutcome | null>("open_file_dialog", {
      text: { title: t.dialogs.openTitle, filterName: t.dialogs.markdownFilter },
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
