/**
 * Options de KaTeX (5.2), partagées par le mode formaté (`editor/rich-math.ts`) et
 * l'export (6.12) : mêmes règles de sécurité partout. `trust: false` (pas de
 * `\\href`, `\\url`, `\\htmlClass`...), `throwOnError: false` (formule invalide
 * montrée comme source en erreur), `maxExpand` et `maxSize` bornés (macro qui boucle).
 */
import type { KatexOptions } from "katex";

export const KATEX_OPTIONS: Readonly<KatexOptions> = {
  throwOnError: false,
  trust: false,
  strict: "ignore",
  output: "htmlAndMathml",
  // Une macro qui s'appelle elle-même s'arrête après ce nombre d'expansions.
  maxExpand: 1000,
  // Taille maximale (en em) d'un espace, d'une règle ou d'une boîte.
  maxSize: 20,
  errorColor: "var(--ml-danger-fg)",
};
