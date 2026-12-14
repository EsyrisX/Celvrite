/**
 * Réglages de l'application, persistés dans le stockage local de la WebView.
 *
 * Phase 2 : seul le mode d'édition par défaut existe. Le panneau de paramètres
 * (phase 4) ajoutera thème, police, taille, sauvegarde automatique et
 * l'interface pour modifier ces valeurs.
 *
 * Le stockage local peut être indisponible ou contenir n'importe quoi (édité à
 * la main, ancienne version) : on valide chaque valeur et on retombe sur les
 * valeurs par défaut sans jamais planter.
 */
import type { EditorMode } from "../editor/types";

export interface Settings {
  readonly defaultMode: EditorMode;
}

export const DEFAULT_SETTINGS: Settings = { defaultMode: "raw" };

export const SETTINGS_KEY = "marklite.settings";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

function isMode(value: unknown): value is EditorMode {
  return value === "raw" || value === "rich";
}

export function loadSettings(storage: ReadableStorage | null): Settings {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_SETTINGS;
    const { defaultMode } = parsed as Record<string, unknown>;
    return { defaultMode: isMode(defaultMode) ? defaultMode : DEFAULT_SETTINGS.defaultMode };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Renvoie `false` si l'écriture a échoué (stockage plein ou indisponible). */
export function saveSettings(storage: WritableStorage | null, settings: Settings): boolean {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return storage !== null;
  } catch {
    return false;
  }
}

/** Accès protégé à `localStorage`, qui peut lever une exception dans certains contextes. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
