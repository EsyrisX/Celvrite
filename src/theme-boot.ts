/**
 * Thème (4.12), police et taille (4.14) appliqués AVANT tout le reste : premier import de `main.ts`, donc
 * premier module évalué, avant la construction de l'interface. Pas de script en
 * ligne dans `index.html` : la CSP (`default-src 'self'`) l'interdirait.
 *
 * Avant l'évaluation de ce module, seule la requête média du CSS s'applique
 * (thème du système) ; la fenêtre native reste masquée jusqu'au premier rendu
 * (voir `ui/native-window.ts`), donc un thème manuel différent du système ne clignote pas.
 */
import { browserStorage, loadSettings } from "./settings";
import { createThemeController, systemDarkQuery } from "./ui/theme";
import { applyEditorAppearance } from "./ui/appearance";
import { activeLanguage } from "./i18n";

export const bootSettings = loadSettings(browserStorage());

export const theme = createThemeController(
  { root: document.documentElement, media: systemDarkQuery(window) },
  bootSettings.theme,
);

// L3 : langue de la page (lecteurs d'écran, césure, correcteur), choisie au démarrage.
document.documentElement.lang = activeLanguage;

// Police et taille (4.14) : posées aussi avant l'interface.
applyEditorAppearance(document.documentElement, bootSettings);
