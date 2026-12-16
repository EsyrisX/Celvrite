/**
 * Fenêtre native et thème (4.12).
 *
 * Sans cela, deux fonds natifs peuvent apparaître quand la page n'est pas encore
 * (ou plus) dessinée : celui de la WebView (blanc par défaut sous WebView2) et
 * celui de la fenêtre. En thème sombre, cela donne des éclairs blancs (ou noirs)
 * au démarrage, au redimensionnement ou au retour d'un dialogue natif.
 *
 * - `syncNativeTheme` aligne les deux fonds sur `--ml-bg` et la barre de titre sur
 *   le choix (« system » = suivre le système) ;
 * - `revealWindow` affiche la fenêtre (créée masquée, `visible: false` dans
 *   `tauri.conf.json`) une fois l'interface construite et ces fonds alignés.
 *   Filet côté Rust (`lib.rs`) : si rien ne l'a affichée après 3 s, elle l'est.
 *
 * Les appels natifs sont injectés (voir `main.ts`) : ce module se teste sans Tauri.
 * Leurs échecs sont ignorés : un fond mal aligné est un défaut visuel, pas une
 * raison d'empêcher l'application de s'ouvrir.
 */
import { WINDOW_BACKGROUND, type Theme, type ThemeChoice } from "./theme";

export interface NativeWindow {
  setWindowBackground(color: string): Promise<void>;
  setWebviewBackground(color: string): Promise<void>;
  /** `null` : suivre le thème du système. */
  setTheme(theme: Theme | null): Promise<void>;
  show(): Promise<void>;
}

/**
 * Aligne les fonds natifs et la barre de titre. La promesse est tenue quand les
 * trois appels sont terminés (réussis ou non).
 */
export function syncNativeTheme(
  native: NativeWindow,
  theme: Theme,
  choice: ThemeChoice,
): Promise<void> {
  const color = WINDOW_BACKGROUND[theme];
  return Promise.allSettled([
    native.setWindowBackground(color),
    native.setWebviewBackground(color),
    native.setTheme(choice === "system" ? null : choice),
  ]).then(() => undefined);
}

/**
 * Affiche la fenêtre une fois les fonds natifs alignés sur le thème : ce qui
 * apparaît avant que la page ne soit peinte a donc déjà la couleur du thème.
 *
 * Pas de `requestAnimationFrame` ici : une fenêtre masquée ne produit aucune image
 * (constaté sous WebKitGTK ; WebView2 et WebKit suspendent aussi le rendu d'une
 * vue cachée), l'attente ne finirait qu'avec le filet de 3 s de Rust.
 */
export function revealWindow(
  native: Pick<NativeWindow, "show">,
  ready: Promise<void>,
): Promise<void> {
  return ready.then(
    () => native.show().catch(() => undefined),
    () => native.show().catch(() => undefined),
  );
}
