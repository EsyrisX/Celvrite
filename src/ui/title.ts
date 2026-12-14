import { t } from "../i18n";
import type { DocumentState } from "../state/document";

/** Nom de fichier à partir d'un chemin Windows (`\`) ou Unix (`/`). */
export function fileNameFromPath(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] ?? path;
}

export function displayName(state: Pick<DocumentState, "path">): string {
  return state.path === null ? t.untitled : fileNameFromPath(state.path);
}

/** Ex. « ● notes.md - MarkLite » quand il y a des modifications non enregistrées. */
export function windowTitle(state: Pick<DocumentState, "path" | "modified">): string {
  const marker = state.modified ? "● " : "";
  return `${marker}${displayName(state)} - ${t.appName}`;
}
