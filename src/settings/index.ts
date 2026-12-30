/**
 * Réglages de l'application, persistés dans le stockage local de la WebView.
 *
 * Mode d'édition par défaut (phase 2), thème (4.12), police, taille du texte et
 * zoom par défaut (4.14), sauvegarde automatique (6.9), langue (L3, appliquée au
 * démarrage suivant), format de page du PDF (I3, 0.5.0), mises à jour au lancement
 * (UF2, 0.5.1 ; la version ignorée est gardée à part, sous `IGNORED_UPDATE_KEY`). Le panneau de paramètres (`ui/settings-panel.ts`) les
 * modifie. Ce sont des réglages d'interface sans chemin de fichier : le stockage
 * local suffit (décision confirmée à la revue du 15/12/2026).
 *
 * Le stockage local peut être indisponible, lever une exception ou contenir
 * n'importe quoi (édité à la main, ancienne version) : chaque valeur est validée
 * séparément et remplacée par sa valeur par défaut si besoin, sans jamais planter.
 */
import type { EditorMode } from "../editor/types";
import { isLanguageChoice, type LanguageChoice } from "../i18n/language";
import { isThemeChoice, type ThemeChoice } from "../ui/theme";
import { ZOOM_DEFAULT, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "../ui/zoom";

/** Polices proposées : uniquement des polices système (aucune police distante, la CSP les bloque). */
export type EditorFont = "system" | "serif" | "mono";

export const EDITOR_FONTS: readonly EditorFont[] = ["system", "serif", "mono"];

/** Taille du texte des éditeurs, en pixels, avant zoom. */
export const FONT_SIZE_MIN = 12;
export const FONT_SIZE_MAX = 24;
export const FONT_SIZE_DEFAULT = 16;

/** I3 (0.5.0, D4) : format de page du nouvel export PDF. */
export type PdfPageSize = "a4" | "letter";

export const PDF_PAGE_SIZES: readonly PdfPageSize[] = ["a4", "letter"];

export function isPdfPageSize(value: unknown): value is PdfPageSize {
  return value === "a4" || value === "letter";
}

/**
 * UF2 (0.5.1, U1) : réponse à la question des mises à jour. `null` : pas encore
 * répondu ; rien n'est vérifié et la question est posée au lancement.
 */
export type UpdateChoice = "auto" | "notify" | "never";

export const UPDATE_CHOICES: readonly UpdateChoice[] = ["auto", "notify", "never"];

export function isUpdateChoice(value: unknown): value is UpdateChoice {
  return value === "auto" || value === "notify" || value === "never";
}

export interface Settings {
  readonly defaultMode: EditorMode;
  /** 4.12 : « system » suit le thème du système. */
  readonly theme: ThemeChoice;
  readonly font: EditorFont;
  readonly fontSize: number;
  /** Zoom (en %) appliqué au démarrage ; mêmes bornes et même pas que Ctrl+plus / moins. */
  readonly zoom: number;
  /** 6.9 : sauvegarde automatique dans le fichier (désactivée par défaut). */
  readonly autoSave: boolean;
  /** L3 : langue de l'interface (« system » : celle de la WebView), lue au démarrage. */
  readonly language: LanguageChoice;
  /** I3 (0.5.0, D4) : page du nouvel export PDF (A4 par défaut), lue à chaque export. */
  readonly pdfPage: PdfPageSize;
  /** UF2 (0.5.1, U1) : `null` tant que l'utilisateur n'a pas choisi (rien n'est vérifié). */
  readonly updates: UpdateChoice | null;
}

export const DEFAULT_SETTINGS: Settings = {
  defaultMode: "raw",
  theme: "system",
  font: "system",
  fontSize: FONT_SIZE_DEFAULT,
  zoom: ZOOM_DEFAULT,
  autoSave: false,
  language: "system",
  pdfPage: "a4",
  updates: null,
};

export const SETTINGS_KEY = "celvrite.settings";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

export function isMode(value: unknown): value is EditorMode {
  return value === "raw" || value === "rich";
}

export function isEditorFont(value: unknown): value is EditorFont {
  return value === "system" || value === "serif" || value === "mono";
}

export function isFontSize(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= FONT_SIZE_MIN &&
    value <= FONT_SIZE_MAX
  );
}

export function isZoom(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= ZOOM_MIN &&
    value <= ZOOM_MAX &&
    value % ZOOM_STEP === 0
  );
}

/** Valide chaque valeur séparément : une valeur invalide ne fait pas perdre les autres. */
export function normalizeSettings(raw: unknown): Settings {
  if (typeof raw !== "object" || raw === null) return DEFAULT_SETTINGS;
  const value = raw as Record<string, unknown>;
  return {
    defaultMode: isMode(value.defaultMode) ? value.defaultMode : DEFAULT_SETTINGS.defaultMode,
    theme: isThemeChoice(value.theme) ? value.theme : DEFAULT_SETTINGS.theme,
    font: isEditorFont(value.font) ? value.font : DEFAULT_SETTINGS.font,
    fontSize: isFontSize(value.fontSize) ? value.fontSize : DEFAULT_SETTINGS.fontSize,
    zoom: isZoom(value.zoom) ? value.zoom : DEFAULT_SETTINGS.zoom,
    // Seul `true` l'active : une valeur inattendue laisse la sauvegarde désactivée.
    autoSave: value.autoSave === true,
    language: isLanguageChoice(value.language) ? value.language : DEFAULT_SETTINGS.language,
    pdfPage: isPdfPageSize(value.pdfPage) ? value.pdfPage : DEFAULT_SETTINGS.pdfPage,
    // Une valeur inattendue vaut « pas encore choisi » : rien n'est vérifié sans accord.
    updates: isUpdateChoice(value.updates) ? value.updates : null,
  };
}

export function loadSettings(storage: ReadableStorage | null): Settings {
  try {
    const raw = storage?.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normalizeSettings(JSON.parse(raw));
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

/**
 * UF2 (0.5.1, décision 12) : version dont l'annonce a été ignorée (« Ignorer cette
 * version »). Gardée à part des réglages : ce n'est pas un choix du panneau, et
 * « Réinitialiser » ne doit pas la changer. Une autre version est annoncée de nouveau.
 */
export const IGNORED_UPDATE_KEY = "celvrite.update-ignored";

/** Forme d'une version telle que Rust l'annonce (semver) ; le reste est écarté. */
export function isVersionText(value: unknown): value is string {
  return typeof value === "string" && /^[0-9A-Za-z.+-]{1,64}$/u.test(value);
}

export function loadIgnoredUpdate(storage: ReadableStorage | null): string | null {
  try {
    const value = storage?.getItem(IGNORED_UPDATE_KEY);
    return isVersionText(value) ? value : null;
  } catch {
    return null;
  }
}

export function saveIgnoredUpdate(storage: WritableStorage | null, version: string): boolean {
  try {
    storage?.setItem(IGNORED_UPDATE_KEY, version);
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
