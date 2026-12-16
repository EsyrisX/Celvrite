/**
 * Police et taille du texte des éditeurs (4.14), pour tous les onglets à la fois :
 * variables CSS de la racine, lues par `editor/raw.ts` et `editor/rich.css`.
 * Appliqué au démarrage par `theme-boot.ts` (avant l'interface) puis par le
 * panneau de paramètres.
 */
import type { EditorFont, Settings } from "../settings";

/** Pile de polices de chaque choix : uniquement des polices installées sur le système. */
export const FONT_STACKS: Readonly<Record<EditorFont, string>> = {
  system: "var(--ml-font-text)",
  serif: 'Charter, "Bitstream Charter", Cambria, Georgia, "Noto Serif", "Times New Roman", serif',
  mono: "var(--ml-font-mono)",
};

export function applyEditorAppearance(
  root: HTMLElement,
  settings: Pick<Settings, "font" | "fontSize">,
): void {
  root.style.setProperty("--ml-font-editor", FONT_STACKS[settings.font]);
  root.style.setProperty("--ml-editor-size", `${String(settings.fontSize)}px`);
}
