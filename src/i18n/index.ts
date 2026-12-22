/**
 * Dictionnaire actif (L3). La langue est choisie UNE fois, à l'évaluation de ce
 * module (au démarrage) : réglage « Langue » du stockage local, sinon langue de la
 * WebView. Pas de changement à chaud : chaque module lit `t` quand il construit
 * l'interface, et des textes déjà affichés (barres, infobulles, `aria-label`)
 * resteraient dans l'ancienne langue (voir `ARCHITECTURE.md`).
 *
 * Les deux dictionnaires sont dans le paquet initial (environ 30 Ko non compressés
 * chacun) : `messagesFor` donne aussi l'autre langue, pour annoncer un changement de
 * langue dans la langue choisie.
 */
import { browserStorage, loadSettings } from "../settings";
import { en } from "./en";
import { fr, type Messages } from "./fr";
import { LOCALES, resolveLanguage, systemLanguage, type Language } from "./language";

const DICTIONARIES: Readonly<Record<Language, Messages>> = { fr, en };

/** Langue de la WebView (absente hors navigateur : anglais). */
export function currentSystemLanguage(): Language {
  return systemLanguage(typeof navigator === "undefined" ? undefined : navigator);
}

/** Langue de l'interface pour toute la durée de l'exécution. */
export const activeLanguage: Language = resolveLanguage(
  loadSettings(browserStorage()).language,
  currentSystemLanguage(),
);

/** Locale des dates et des nombres affichés (fr-FR ou en-US). */
export const activeLocale: string = LOCALES[activeLanguage];

export function messagesFor(language: Language): Messages {
  return DICTIONARIES[language];
}

/** Dictionnaire actif. */
export const t: Messages = DICTIONARIES[activeLanguage];
