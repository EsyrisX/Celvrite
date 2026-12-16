/**
 * Thème appliqué AVANT tout le reste (4.12) : premier import de `main.ts`, donc
 * premier module évalué, avant la construction de l'interface. Pas de script en
 * ligne dans `index.html` : la CSP (`default-src 'self'`) l'interdirait.
 *
 * Avant l'évaluation de ce module, seule la requête média du CSS s'applique
 * (thème du système) ; la fenêtre native reste masquée jusqu'au premier rendu
 * (voir `ui/reveal.ts`), donc un thème manuel différent du système ne clignote pas.
 */
import { browserStorage, loadSettings } from "./settings";
import { createThemeController, systemDarkQuery } from "./ui/theme";

export const bootSettings = loadSettings(browserStorage());

export const theme = createThemeController(
  { root: document.documentElement, media: systemDarkQuery(window) },
  bootSettings.theme,
);
