/**
 * Thème clair / sombre (4.12).
 *
 * Le réglage vaut « system », « light » ou « dark ». La racine du document reçoit
 * toujours le thème RÉSOLU (`data-theme="light"` ou `"dark"`) : les variables de
 * `styles/main.css` en dépendent. Avec « system », le thème suit le système en
 * direct (événement `change` de la requête média).
 *
 * Pas de flash : ce module est appliqué par `theme-boot.ts`, premier module
 * évalué (avant même la construction de l'interface) ; avant lui, la requête
 * média du CSS donne déjà le thème du système. Le fond natif de la fenêtre et de
 * la WebView (blanc par défaut sous WebView2) est aligné par `main.ts` via
 * `onChange` : voir « Pièges connus » d'`ARCHITECTURE.md`.
 */

export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark"];

/**
 * Fond de la fenêtre native pour chaque thème : DOIT être égal à `--ml-bg` du
 * thème correspondant dans `styles/main.css` (vérifié par un test).
 */
export const WINDOW_BACKGROUND: Readonly<Record<Theme, string>> = {
  light: "#ffffff",
  dark: "#0d1117",
};

export const DARK_QUERY = "(prefers-color-scheme: dark)";

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "system" || value === "light" || value === "dark";
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === "system") return systemDark ? "dark" : "light";
  return choice;
}

/** Ce dont le contrôleur a besoin : injecté pour être testable sans navigateur. */
export interface ThemeHost {
  readonly root: HTMLElement;
  /** `null` si `matchMedia` est indisponible : le thème système vaut alors « clair ». */
  readonly media: SystemThemeQuery | null;
}

/** Ce qui est utilisé de `MediaQueryList` (`matchMedia("(prefers-color-scheme: dark)")`). */
export interface SystemThemeQuery {
  readonly matches: boolean;
  addEventListener(type: "change", listener: () => void): void;
}

export type ThemeListener = (theme: Theme, choice: ThemeChoice) => void;

export interface ThemeController {
  readonly choice: ThemeChoice;
  readonly theme: Theme;
  set(choice: ThemeChoice): void;
  /** Appelé tout de suite avec l'état actuel, puis à chaque nouveau choix ou changement du système. */
  onChange(listener: ThemeListener): void;
}

export function createThemeController(host: ThemeHost, initial: ThemeChoice): ThemeController {
  let choice = initial;
  let theme: Theme = "light";
  const listeners: ThemeListener[] = [];

  const apply = (): void => {
    const next = resolveTheme(choice, host.media?.matches ?? false);
    host.root.dataset.theme = next;
    theme = next;
    // Le choix compte aussi pour la barre de titre native (« system » = suivre l'OS).
    for (const listener of listeners) listener(theme, choice);
  };

  host.media?.addEventListener("change", () => {
    if (choice === "system") apply();
  });
  apply();

  return {
    get choice() {
      return choice;
    },
    get theme() {
      return theme;
    },
    set(next) {
      if (next === choice) return;
      choice = next;
      apply();
    },
    onChange(listener) {
      listeners.push(listener);
      listener(theme, choice);
    },
  };
}

/** `matchMedia` protégé (absent dans certains environnements de test). */
export function systemDarkQuery(win: Window): MediaQueryList | null {
  try {
    return typeof win.matchMedia === "function" ? win.matchMedia(DARK_QUERY) : null;
  } catch {
    return null;
  }
}
