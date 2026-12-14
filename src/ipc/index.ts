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

export interface OpenedFile {
  docId: DocId;
  /** Pour l'affichage uniquement. */
  path: string;
  content: string;
  lineEnding: LineEnding;
  hasBom: boolean;
}

/** Format exact de `AppError` sérialisé par Rust (voir `src-tauri/src/error.rs`). */
export type AppError =
  | { kind: "notFound"; path: string }
  | { kind: "permissionDenied"; path: string }
  | { kind: "invalidEncoding"; path: string }
  | { kind: "invalidPath"; path: string }
  | { kind: "unknownDocument"; path: string; detail: string }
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
  openDialog(): Promise<OpenedFile | null>;
  save(docId: DocId, req: SaveRequest): Promise<void>;
  /**
   * `docId` vaut `null` pour un document jamais enregistré. Renvoie l'identifiant
   * (conservé s'il existait) et le chemin choisi, ou `null` si l'utilisateur annule.
   */
  saveAs(docId: DocId | null, suggestedName: string, req: SaveRequest): Promise<SavedAs | null>;
  /** Indique à Rust que ce document n'est plus affiché. */
  release(docId: DocId): Promise<void>;
  askUnsavedChanges(fileName: string): Promise<UnsavedChoice>;
}

/** Textes d'un dialogue de confirmation (déjà traduits). */
export interface ConfirmText {
  title: string;
  message: string;
  confirm: string;
  cancel: string;
}

export interface DialogApi {
  /** Dialogue natif à deux boutons. `true` si l'utilisateur confirme. */
  confirm(text: ConfirmText): Promise<boolean>;
}

const APP_ERROR_KINDS = new Set<string>([
  "notFound",
  "permissionDenied",
  "invalidEncoding",
  "invalidPath",
  "unknownDocument",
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

/** Implémentation réelle, qui appelle les commandes Tauri. */
export const tauriFileApi: FileApi = {
  openDialog: () =>
    invoke<OpenedFile | null>("open_file_dialog", {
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
};
