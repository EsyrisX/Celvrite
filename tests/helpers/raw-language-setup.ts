/**
 * P4 : dans l'application, `main.ts` charge le langage Markdown du mode brut avant de
 * créer les éditeurs. Les tests créent des éditeurs directement : le langage est
 * chargé ici, avant chaque fichier de test (seulement avec un DOM, comme les éditeurs).
 * Seul le chargeur est importé (sans les textes de l'interface : un test peut encore
 * choisir la langue avant ses imports).
 */
if (typeof document !== "undefined") {
  const { loadRawLanguage } = await import("../../src/editor/raw-language-loader");
  await loadRawLanguage();
}

export {};
