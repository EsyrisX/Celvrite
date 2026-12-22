import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    setupFiles: ["tests/helpers/jsdom-setup.ts"],
    // 6.12 : l'export lit la feuille de KaTeX comme texte (`?raw`) ; Vitest vide les
    // fichiers CSS par défaut, sauf ceux listés ici.
    css: { include: [/katex[\\/]dist[\\/]katex\.min\.css/] },
  },
});
