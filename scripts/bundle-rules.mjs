// Règles de `check-bundle.mjs` qui se testent sans construire l'application
// (`tests/bundle-rules.test.ts`). Le rapport est celui qu'écrit `vite.config.ts`
// (`build-report/bundle-modules.json`) : un objet par fichier produit, avec ses
// modules, ses imports statiques et s'il est un point d'entrée.

/** Paquet initial = points d'entrée + tout ce qu'ils importent statiquement. */
export function initialFiles(report) {
  const byFile = new Map(report.map((chunk) => [chunk.fileName, chunk]));
  const initial = new Set();
  const visit = (file) => {
    if (initial.has(file)) return;
    initial.add(file);
    for (const dep of byFile.get(file)?.imports ?? []) visit(dep);
  };
  for (const chunk of report) if (chunk.isEntry) visit(chunk.fileName);
  return initial;
}

/** X4 (0.4.0, décision 14) : les dictionnaires de l'interface. */
export const DICTIONARY = /src[\\/]i18n[\\/](fr|en)\.ts$/;

/**
 * X4 : aucun dictionnaire dans le paquet initial (`leaks`), et chacun dans un fichier
 * chargé à la demande (`missing` : langues introuvables).
 */
export function dictionaryCheck(report) {
  const initial = initialFiles(report);
  const leaks = report
    .filter((chunk) => initial.has(chunk.fileName))
    .flatMap((chunk) =>
      chunk.modules.filter((id) => DICTIONARY.test(id)).map((id) => `${chunk.fileName}: ${id}`),
    );
  const lazyLanguages = new Set(
    report
      .filter((chunk) => !initial.has(chunk.fileName))
      .flatMap((chunk) => chunk.modules.map((id) => DICTIONARY.exec(id)?.[1]).filter(Boolean)),
  );
  const missing = ["fr", "en"].filter((language) => !lazyLanguages.has(language));
  return { leaks, missing };
}
