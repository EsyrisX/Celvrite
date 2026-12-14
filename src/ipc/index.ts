/**
 * Couche d'accès au backend Rust.
 *
 * Toutes les commandes `invoke` sont typées ici, et nulle part ailleurs : si une
 * signature change côté Rust, il n'y a qu'un fichier à mettre à jour. Le reste de
 * l'application dépend de l'interface `FileApi`, ce qui permet de la remplacer par
 * une fausse implémentation dans les tests.
 */
import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";

export type LineEnding = "lf" | "crlf";

export interface OpenedFile {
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
  | { kind: "io"; path: string; detail: string };

export type UnsavedChoice = "save" | "discard" | "cancel";

export interface SaveRequest {
  content: string;
  lineEnding: LineEnding;
  hasBom: boolean;
}

export interface FileApi {
  openDialog(): Promise<OpenedFile | null>;
  save(path: string, req: SaveRequest): Promise<void>;
  /** Renvoie le chemin choisi, ou `null` si l'utilisateur annule. */
  saveAs(suggestedName: string, req: SaveRequest): Promise<string | null>;
  askUnsavedChanges(fileName: string): Promise<UnsavedChoice>;
}

const APP_ERROR_KINDS = new Set<string>([
  "notFound",
  "permissionDenied",
  "invalidEncoding",
  "invalidPath",
  "io",
]);

/** Garde de type : distingue nos erreurs Rust de toute autre exception. */
export function isAppError(value: unknown): value is AppError {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.kind === "string" && APP_ERROR_KINDS.has(v.kind) && typeof v.path === "string";
}

/** Implémentation réelle, qui appelle les commandes Tauri. */
export const tauriFileApi: FileApi = {
  openDialog: () =>
    invoke<OpenedFile | null>("open_file_dialog", {
      text: { title: t.dialogs.openTitle, filterName: t.dialogs.markdownFilter },
    }),

  save: (path, req) => invoke<undefined>("save_file", { path, ...req }),

  saveAs: (suggestedName, req) =>
    invoke<string | null>("save_file_as", {
      text: { title: t.dialogs.saveAsTitle, filterName: t.dialogs.markdownFilter },
      suggestedName,
      ...req,
    }),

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
