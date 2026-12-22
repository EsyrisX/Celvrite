/**
 * L3 : choix de la langue de l'interface (fonctions pures, sans DOM ni stockage).
 *
 * Deux langues : français et anglais. « Comme le système » suit la langue de la
 * WebView (`navigator.languages`, sinon `navigator.language`) : le français si elle
 * commence par « fr » (fr, fr-FR, fr-CA...), l'anglais pour toute autre langue.
 *
 * La langue est choisie une fois, au démarrage : pas de changement à chaud (voir
 * `ARCHITECTURE.md`, « Phase 7, étape 2 »).
 */

/** Langues de l'interface. */
export type Language = "fr" | "en";

/** Réglage « Langue » des paramètres. */
export type LanguageChoice = "system" | Language;

export const LANGUAGE_CHOICES: readonly LanguageChoice[] = ["system", "fr", "en"];

/** Locale utilisée pour les dates et les nombres affichés. */
export const LOCALES: Readonly<Record<Language, string>> = { fr: "fr-FR", en: "en-US" };

export function isLanguageChoice(value: unknown): value is LanguageChoice {
  return value === "system" || value === "fr" || value === "en";
}

/** Ce que la WebView dit de la langue du système (sous-ensemble de `Navigator`). */
export interface SystemLanguageSource {
  readonly languages?: readonly string[] | undefined;
  readonly language?: string | undefined;
}

/** Langue du système : français si la première langue est du français, sinon anglais. */
export function systemLanguage(source: SystemLanguageSource | undefined): Language {
  const first = source?.languages?.[0] ?? source?.language ?? "";
  return /^fr(?:[-_]|$)/iu.test(first.trim()) ? "fr" : "en";
}

/** Langue effective d'un réglage. */
export function resolveLanguage(choice: LanguageChoice, system: Language): Language {
  return choice === "system" ? system : choice;
}
