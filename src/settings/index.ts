/**
 * Réglages de l'application, persistés dans le stockage local de la WebView.
 *
 * Mode d'édition par défaut (phase 2), thème (4.12). Le panneau de paramètres
 * (4.14) permet de les modifier.
 *
 * Le stockage local peut être indisponible ou contenir n'importe quoi (édité à
 * la main, ancienne version) : on valide chaque valeur et on retombe sur les
 * valeurs par défaut sans jamais planter.
 */
import type { EditorMode } from "../editor/types";
import { isThemeChoice, type ThemeChoice } from "../ui/theme";

export interface Settings {
  readonly defaultMode: EditorMode;
  /** 4.12 : « system » suit le thème du système. */
  readonly theme: ThemeChoice;
}

export const DEFAULT_SETTINGS: Settings = { defaultMode: "raw", theme: "system" };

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
    // Chaque valeur est validée séparément : une valeur invalide ne fait pas
    // perdre les autres.
    const { defaultMode, theme } = parsed as Record<string, unknown>;
    return {
      defaultMode: isMode(defaultMode) ? defaultMode : DEFAULT_SETTINGS.defaultMode,
      theme: isThemeChoice(theme) ? theme : DEFAULT_SETTINGS.theme,
    };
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
