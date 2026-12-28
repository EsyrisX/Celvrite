/**
 * Dictionnaire actif (L3). La langue est choisie UNE fois, à l'évaluation de ce
 * module (au démarrage) : réglage « Langue » du stockage local, sinon langue de la
 * WebView. Pas de changement à chaud : chaque module lit `t` quand il construit
 * l'interface, et des textes déjà affichés (barres, infobulles, `aria-label`)
 * resteraient dans l'ancienne langue (voir `ARCHITECTURE.md`).
 *
 * X4 (0.4.0, décision 14) : seul le dictionnaire de la langue active est chargé au
 * démarrage, par `import()` ; l'autre ne l'est qu'à la demande (`loadMessages`,
 * panneau de paramètres). Aucun dictionnaire n'est dans le paquet initial
 * (`check-bundle`). `t` reste synchrone pour tout le code : ce module attend le
 * dictionnaire (`await` de premier niveau), et tout module qui l'importe n'est évalué
 * qu'après, `main.ts` compris. Un échec de chargement ne laisse pas de fenêtre vide :
 * repli sur l'anglais (sur le français si c'est l'anglais qui manque), et une ligne
 * dans le journal.
 */
import { tauriLogger, type Logger } from "../ipc/log";
import { browserStorage, loadSettings } from "../settings";
import type { Messages } from "./fr";
import { LOCALES, resolveLanguage, systemLanguage, type Language } from "./language";

/** Chargement de chaque dictionnaire : un fichier à part par langue. */
export type DictionaryLoaders = Readonly<Record<Language, () => Promise<Messages>>>;

const LOADERS: DictionaryLoaders = {
  fr: async () => (await import("./fr")).fr,
  en: async () => (await import("./en")).en,
};

/**
 * Charge le dictionnaire de `language` ; en cas d'échec, l'anglais (le français si
 * c'est l'anglais qui a échoué), avec une ligne dans le journal. Renvoie la langue
 * réellement chargée (attribut `lang` de la page, dates et nombres).
 */
export async function loadDictionary(
  language: Language,
  loaders: DictionaryLoaders = LOADERS,
  log: Logger = tauriLogger,
): Promise<{ readonly language: Language; readonly messages: Messages }> {
  try {
    return { language, messages: await loaders[language]() };
  } catch {
    const fallback: Language = language === "en" ? "fr" : "en";
    log("langue.échec", { langue: language, repli: fallback });
    return { language: fallback, messages: await loaders[fallback]() };
  }
}

/** Langue de la WebView (absente hors navigateur : anglais). */
export function currentSystemLanguage(): Language {
  return systemLanguage(typeof navigator === "undefined" ? undefined : navigator);
}

const loaded = await loadDictionary(
  resolveLanguage(loadSettings(browserStorage()).language, currentSystemLanguage()),
);

/** Langue de l'interface pour toute la durée de l'exécution. */
export const activeLanguage: Language = loaded.language;

/** Locale des dates et des nombres affichés (fr-FR ou en-US). */
export const activeLocale: string = LOCALES[activeLanguage];

/** Dictionnaire actif. */
export const t: Messages = loaded.messages;

/**
 * Dictionnaire de `language` : l'actif tout de suite, l'autre chargé à la demande
 * (message « au prochain démarrage » dans la langue choisie).
 */
export function loadMessages(language: Language): Promise<Messages> {
  return language === activeLanguage ? Promise.resolve(t) : LOADERS[language]();
}
