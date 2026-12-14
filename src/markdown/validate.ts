/**
 * Validation des valeurs saisies dans les dialogues d'insertion (lien, image,
 * bloc de code, tableau). Fonctions pures, sans DOM : testées dans
 * `tests/validate.test.ts`.
 */

/** Résultat d'une validation : valeur normalisée, ou raison du refus. */
export type Validation<T> = { ok: true; value: T } | { ok: false; reason: string };

/** Raisons de refus d'une URL (le message lisible est dans `fr.ts`). */
export type UrlRefusal = "empty" | "forbiddenScheme" | "unknownScheme" | "invalidCharacters";

/** Schémas acceptés. Tout autre schéma explicite est refusé. */
const ALLOWED_SCHEMES = new Set(["http", "https", "mailto"]);

/**
 * Schémas dangereux : exécutables une fois le Markdown rendu en HTML (export de
 * la phase 6, aperçu d'un autre lecteur Markdown). Liste gardée pour donner un
 * message plus précis que « schéma inconnu ».
 */
const FORBIDDEN_SCHEMES = new Set(["javascript", "vbscript", "data"]);

/**
 * Valide la destination d'un lien ou d'une image.
 *
 * Acceptés : `http:`, `https:`, `mailto:`, chemins relatifs (`images/a.png`,
 * `../a.md`, `./a`), ancres (`#titre`) ; pour une image choisie dans un fichier
 * sur un autre lecteur, `file:` (option `allowFile`).
 * Refusés : `javascript:`, `vbscript:`, `data:` (quelle que soit la casse, même
 * avec des espaces ou caractères de contrôle autour ou dedans, comme le font les
 * navigateurs) et tout autre schéma inconnu.
 *
 * La valeur renvoyée est débarrassée des espaces de bord ; les espaces internes
 * et parenthèses sont encodés (`%20`, `%28`, `%29`) pour que la destination reste
 * valide en Markdown sans chevrons.
 */
export function validateUrl(
  input: string,
  options: { allowFile?: boolean } = {},
): { ok: true; value: string } | { ok: false; reason: UrlRefusal } {
  const trimmed = input.trim();
  if (trimmed === "") return { ok: false, reason: "empty" };

  // Les navigateurs ignorent tabulations et retours à la ligne dans un schéma
  // (« java\tscript: » s'exécute) : on les retire avant de lire le schéma.
  // eslint-disable-next-line no-control-regex -- caractères de contrôle recherchés exprès
  const compact = trimmed.replace(/[\u0000-\u001f\u007f\s]/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(compact)?.[1]?.toLowerCase();

  if (scheme !== undefined) {
    if (FORBIDDEN_SCHEMES.has(scheme)) return { ok: false, reason: "forbiddenScheme" };
    // Une lettre seule suivie de « : » est un lecteur Windows (C:\...) : refusé,
    // le chemin doit passer par « Choisir une image » qui produit `file:///`.
    const allowed =
      ALLOWED_SCHEMES.has(scheme) || (options.allowFile === true && scheme === "file");
    if (!allowed) return { ok: false, reason: "unknownScheme" };
  }

  // eslint-disable-next-line no-control-regex -- caractères de contrôle recherchés exprès
  if (/[\u0000-\u001f\u007f<>]/.test(trimmed)) return { ok: false, reason: "invalidCharacters" };

  const value = trimmed.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
  return { ok: true, value };
}

/** Langages proposés pour un bloc de code (saisie libre possible). */
export const COMMON_LANGUAGES = [
  "bash",
  "c",
  "cpp",
  "csharp",
  "css",
  "diff",
  "go",
  "html",
  "java",
  "javascript",
  "json",
  "markdown",
  "mermaid",
  "php",
  "powershell",
  "python",
  "rust",
  "sql",
  "toml",
  "typescript",
  "xml",
  "yaml",
] as const;

/**
 * Langage d'un bloc de code : vide (aucun) ou uniquement `[A-Za-z0-9+#._-]`.
 * Un accent grave fermerait la clôture « ``` », un retour à la ligne ou un espace
 * ferait passer du texte dans la ligne d'info (CommonMark n'en lit que le premier
 * mot, le reste serait perdu à la bascule).
 */
export function validateLanguage(input: string): Validation<string> {
  const value = input.trim();
  if (value === "") return { ok: true, value };
  if (!/^[A-Za-z0-9+#._-]+$/.test(value)) return { ok: false, reason: "invalidLanguage" };
  return { ok: true, value };
}

/** Bornes de la création d'un tableau (en-tête comprise dans les lignes). */
export const TABLE_LIMITS = { minRows: 1, maxRows: 50, minColumns: 1, maxColumns: 20 } as const;

/**
 * Dimensions d'un tableau. `rows` compte les lignes de données (sous l'en-tête,
 * toujours présente) : 1 à 50 ; `columns` : 1 à 20. Entiers seulement.
 */
export function validateTableSize(
  rows: string,
  columns: string,
): Validation<{ rows: number; columns: number }> {
  const r = Number(rows.trim());
  const c = Number(columns.trim());
  const inRange = (n: number, min: number, max: number) =>
    Number.isInteger(n) && n >= min && n <= max;
  if (!inRange(r, TABLE_LIMITS.minRows, TABLE_LIMITS.maxRows)) return { ok: false, reason: "rows" };
  if (!inRange(c, TABLE_LIMITS.minColumns, TABLE_LIMITS.maxColumns))
    return { ok: false, reason: "columns" };
  return { ok: true, value: { rows: r, columns: c } };
}
