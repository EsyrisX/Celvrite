/**
 * L3 : les tests s'exécutent avec une WebView en français, comme l'application de
 * l'auteur. Sans cela, `navigator.language` vaut « en-US » sous Node et jsdom, et
 * toute l'interface des tests passerait en anglais (dictionnaire choisi au
 * chargement de `src/i18n/index.ts`).
 *
 * Un fichier de test peut choisir une autre langue AVANT ses imports avec
 * `vi.hoisted` (voir `tests/i18n-english-dom.test.ts`).
 */
if (typeof navigator !== "undefined") {
  Object.defineProperty(navigator, "language", { value: "fr-FR", configurable: true });
  Object.defineProperty(navigator, "languages", { value: ["fr-FR", "fr"], configurable: true });
}
