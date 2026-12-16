/**
 * Recherche dans un texte (4.9, 4.10) : fonctions pures, communes aux deux
 * éditeurs (le mode brut cherche dans la source, le mode formaté dans le texte
 * de chaque paragraphe). Aucune dépendance à CodeMirror ou à Milkdown.
 *
 * Limites voulues :
 * - au plus `MAX_COUNT` correspondances comptées (au-delà : « 10 000+ ») ;
 * - les correspondances vides (`a*`, `^`) sont ignorées ;
 * - une expression régulière invalide renvoie une erreur, jamais d'exception.
 *
 * Risque restant (voir ARCHITECTURE.md) : une expression régulière
 * « catastrophique » (`(a+)+$`) peut bloquer l'interface sur un gros document ;
 * JavaScript ne permet pas d'interrompre une regex en cours. Pour le limiter, le
 * panneau ne lance une recherche par regex que sur Entrée ou « Suivant ».
 */

export interface SearchQuery {
  readonly text: string;
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
  readonly regex: boolean;
}

export interface Match {
  readonly from: number;
  readonly to: number;
  /** Groupes capturés (regex), pour `$1`... dans le remplacement. */
  readonly groups: readonly (string | undefined)[];
  readonly text: string;
}

export interface MatchList {
  readonly matches: readonly Match[];
  /** Vrai si la recherche s'est arrêtée à la limite. */
  readonly capped: boolean;
}

export const MAX_COUNT = 10_000;

export type CompiledQuery = { ok: true; regexp: RegExp } | { ok: false; error: string };

/** Échappe le texte pour une recherche littérale. */
export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Compile la requête. Mode regex : `m` (`^` et `$` par ligne), pas de `u` (pour
 * garder la syntaxe usuelle des regex JavaScript). Casse ignorée : `i`.
 */
export function compileQuery(query: SearchQuery): CompiledQuery {
  const flags = `gm${query.caseSensitive ? "" : "i"}`;
  try {
    return {
      ok: true,
      regexp: new RegExp(query.regex ? query.text : escapeRegExp(query.text), flags),
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** Mot entier : ni lettre, ni chiffre, ni « _ » juste avant ou juste après. */
function isWholeWord(text: string, from: number, to: number): boolean {
  const before = from > 0 ? text.charAt(from - 1) : "";
  const after = text.charAt(to);
  return !WORD_CHAR.test(before) && !WORD_CHAR.test(after);
}

/**
 * Correspondances de `query` dans `text`, dans l'ordre, au plus `limit`.
 * `offset` est ajouté aux positions (texte d'un paragraphe dans un document).
 */
export function findMatches(
  text: string,
  query: SearchQuery,
  compiled: RegExp,
  limit = MAX_COUNT,
  offset = 0,
): MatchList {
  const matches: Match[] = [];
  if (query.text === "") return { matches, capped: false };
  const re = new RegExp(compiled.source, compiled.flags);
  re.lastIndex = 0;
  let found: RegExpExecArray | null;
  while ((found = re.exec(text)) !== null) {
    const from = found.index;
    const to = from + found[0].length;
    if (to === from) {
      // Correspondance vide : on avance d'un caractère pour ne pas boucler.
      re.lastIndex = from + 1;
      continue;
    }
    if (!query.wholeWord || isWholeWord(text, from, to)) {
      if (matches.length >= limit) return { matches, capped: true };
      matches.push({
        from: from + offset,
        to: to + offset,
        groups: found.slice(1),
        text: found[0],
      });
    }
  }
  return { matches, capped: false };
}

/**
 * Texte de remplacement : en mode regex, `$1` à `$99`, `$&` (toute la
 * correspondance) et `$$` (un dollar) sont remplacés ; un groupe inexistant
 * reste tel quel. En mode littéral, le texte est pris tel quel.
 */
export function expandReplacement(template: string, match: Match, regex: boolean): string {
  if (!regex) return template;
  return template.replace(/\$(\$|&|\d{1,2})/g, (whole, ref: string) => {
    if (ref === "$") return "$";
    if (ref === "&") return match.text;
    const index = Number(ref);
    // `$12` sans 12e groupe : on essaie `$1` suivi de « 2 » (comme JavaScript).
    if (index >= 1 && index <= match.groups.length) return match.groups[index - 1] ?? "";
    if (ref.length === 2) {
      const single = Number(ref[0]);
      if (single >= 1 && single <= match.groups.length) {
        return (match.groups[single - 1] ?? "") + ref.charAt(1);
      }
    }
    return whole;
  });
}

/** Indice de la correspondance suivante / précédente par rapport à [from, to], en boucle. */
export function nextIndex(
  matches: readonly Match[],
  from: number,
  to: number,
  direction: 1 | -1,
): number {
  if (matches.length === 0) return -1;
  if (direction === 1) {
    const i = matches.findIndex((m) => m.from >= to && !(m.from === from && m.to === to));
    return i >= 0 ? i : 0;
  }
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    if (m && m.to <= from && !(m.from === from && m.to === to)) return i;
  }
  return matches.length - 1;
}
