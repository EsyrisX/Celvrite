/**
 * Zoom du texte de l'éditeur (3.8) : Ctrl+molette, Ctrl+plus, Ctrl+moins,
 * Ctrl+0 (retour au zoom par défaut des paramètres, 100 % au départ). Seul le texte de l'éditeur change de taille (variable
 * CSS `--ml-zoom`), pas la barre d'outils.
 *
 * Le zoom natif de WebView2 (Ctrl+molette, Ctrl+plus/moins) est désactivé par
 * `zoomHotkeysEnabled: false` dans `tauri.conf.json` : un seul zoom sous Windows.
 */

export const ZOOM_MIN = 50;
export const ZOOM_MAX = 300;
export const ZOOM_STEP = 10;
export const ZOOM_DEFAULT = 100;

/** Pixels de molette (mode pixel) par cran de zoom : pavés tactiles et molettes fines. */
const PIXELS_PER_STEP = 100;

/** Niveau suivant, borné, aligné sur les multiples du pas. */
export function nextZoom(current: number, direction: 1 | -1): number {
  const aligned = Math.round(current / ZOOM_STEP) * ZOOM_STEP;
  const next = aligned === current ? current + direction * ZOOM_STEP : aligned;
  return clampZoom(next);
}

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return ZOOM_DEFAULT;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value)));
}

export interface Zoom {
  readonly level: number;
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
  /** Niveau imposé (zoom par défaut changé dans les paramètres), borné. */
  set(level: number): void;
  /** Gestionnaire de `wheel` (à poser avec `passive: false`). */
  onWheel(event: WheelEvent): void;
}

/**
 * `apply` reçoit le nouveau niveau (en %) ; `main.ts` l'écrit dans la variable
 * CSS et l'annonce dans la barre d'état.
 */
export function createZoom(
  apply: (level: number) => void,
  initial = ZOOM_DEFAULT,
  /** Niveau de Ctrl+0 : le zoom par défaut des paramètres (4.14), 100 % sinon. */
  resetLevel: () => number = () => ZOOM_DEFAULT,
): Zoom {
  let level = clampZoom(initial);
  let pending = 0; // pixels de molette accumulés
  const set = (value: number) => {
    const next = clampZoom(value);
    if (next === level) return;
    level = next;
    apply(level);
  };
  return {
    get level() {
      return level;
    },
    zoomIn: () => {
      set(nextZoom(level, 1));
    },
    zoomOut: () => {
      set(nextZoom(level, -1));
    },
    reset: () => {
      set(resetLevel());
    },
    set,
    onWheel(event) {
      if (!event.ctrlKey && !event.metaKey) return;
      // Sans cela, le navigateur (ou WebView2) zoomerait toute la page.
      event.preventDefault();
      if (event.deltaY === 0) return;
      if (event.deltaMode !== 0) {
        // Molette classique en lignes ou en pages : un cran = un pas.
        set(nextZoom(level, event.deltaY < 0 ? 1 : -1));
        return;
      }
      pending += event.deltaY;
      while (Math.abs(pending) >= PIXELS_PER_STEP) {
        const direction = pending < 0 ? 1 : -1;
        pending += direction * PIXELS_PER_STEP;
        set(nextZoom(level, direction));
      }
    },
  };
}
