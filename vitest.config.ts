import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // L3 : langue du système des tests = français (language-setup.ts).
    // P4 : langage Markdown du mode brut chargé avant les tests (raw-language-setup.ts).
    setupFiles: [
      "tests/helpers/jsdom-setup.ts",
      "tests/helpers/language-setup.ts",
      "tests/helpers/raw-language-setup.ts",
    ],
    // 6.12 : l'export lit la feuille de KaTeX comme texte (`?raw`) ; Vitest vide les
    // fichiers CSS par défaut, sauf ceux listés ici.
    css: { include: [/katex[\\/]dist[\\/]katex\.min\.css/] },
  },
});
