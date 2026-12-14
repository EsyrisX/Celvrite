/**
 * Position du curseur À L'INTÉRIEUR d'un bloc, transportable d'un éditeur à l'autre.
 *
 * Les deux éditeurs n'affichent pas le même texte : le mode brut contient la
 * syntaxe Markdown (`**`, `- `, `> `, `| `, URL des liens...), le mode formaté
 * seulement le texte visible. Point commun : les LETTRES et CHIFFRES visibles.
 * La syntaxe Markdown n'en contient presque pas, et le mode brut retire les rares
 * exceptions (URL, langage d'un bloc de code, case `[x]`, numéro de liste) grâce à
 * l'arbre syntaxique.
 *
 * L'ancre retient donc le nombre de lettres et chiffres visibles avant le curseur
 * dans le bloc, plus les derniers d'entre eux pour vérifier qu'on est au bon
 * endroit. De l'autre côté, on compte autant de caractères dans le bloc
 * correspondant. Si la vérification échoue (texte différent, par exemple une
 * entité `&copy;`), on cherche ces derniers caractères dans le bloc ; à défaut,
 * repli sur le début du bloc.
 *
 * Coût : proportionnel à la taille du bloc courant seulement.
 */

/** Nombre de caractères gardés pour vérifier la position. */
export const ANCHOR_TAIL_LENGTH = 16;

export interface InlineAnchor {
  /** Nombre de lettres et chiffres visibles avant le curseur, dans le bloc. */
  readonly count: number;
  /** Les derniers d'entre eux (au plus `ANCHOR_TAIL_LENGTH`). */
  readonly tail: string;
  /**
   * Le curseur était en DÉBUT de mot (lettre ou chiffre juste après lui, aucun
   * juste avant). Seul ce cas place le curseur avant le caractère suivant ; tous
   * les autres le placent juste après le dernier caractère retrouvé (E1).
   */
  readonly atWordStart?: boolean;
}

/** Lettre ou chiffre, dans tous les alphabets. */
const WORD_CHAR = /[\p{L}\p{N}]/u;

export function isWordChar(ch: string): boolean {
  return ch.length > 0 && WORD_CHAR.test(ch);
}

/** Le curseur, entre `before` et `after` (caractères voisins), est-il en début de mot ? */
export function isWordStart(before: string, after: string): boolean {
  return isWordChar(after) && !isWordChar(before);
}

/**
 * Lettres et chiffres visibles d'un bloc, avec la position (dans l'éditeur) de
 * chacun. Les deux adaptateurs remplissent cette structure à leur façon.
 */
export class BlockSignature {
  #chars = "";
  readonly positions: number[] = [];

  get text(): string {
    return this.#chars;
  }

  /** Ajoute un morceau de texte visible commençant à la position `start`. */
  push(text: string, start: number, limit = Infinity): void {
    for (let i = 0; i < text.length && start + i < limit; i++) {
      const ch = text[i] ?? "";
      if (WORD_CHAR.test(ch)) {
        this.#chars += ch;
        this.positions.push(start + i);
      }
    }
  }

  /** Ancre correspondant à la fin de la signature (= position du curseur). */
  anchor(atWordStart: boolean): InlineAnchor {
    return {
      count: this.#chars.length,
      tail: this.#chars.slice(-ANCHOR_TAIL_LENGTH),
      atWordStart,
    };
  }

  /**
   * Position dans l'éditeur correspondant à l'ancre, ou `null` pour le repli
   * (début du bloc).
   *
   * Par défaut, juste APRÈS le dernier caractère retrouvé : en fin de mot, de
   * ligne, d'élément de liste ou de cellule, le caractère suivant appartient à
   * l'élément d'après, il ne faut donc pas s'y placer (E1). En milieu de mot, les
   * deux positions sont identiques. Seul un curseur en début de mot est placé
   * juste avant le caractère suivant (le début de ce mot).
   */
  resolve(anchor: InlineAnchor): number | null {
    const index = resolveAnchor(this.#chars, anchor);
    if (index === null || this.positions.length === 0) return null;
    const next = this.positions[index];
    if (index === 0 || (anchor.atWordStart === true && next !== undefined)) {
      return next ?? null;
    }
    const last = this.positions[index - 1];
    return last === undefined ? null : last + 1;
  }
}

/**
 * Index dans `signature` correspondant à l'ancre, ou `null` si introuvable.
 * Exporté pour les tests.
 */
export function resolveAnchor(signature: string, anchor: InlineAnchor): number | null {
  const { count, tail } = anchor;
  if (count === 0 || tail.length === 0) return 0;
  // Cas normal : mêmes caractères au même endroit.
  if (count <= signature.length && signature.slice(count - tail.length, count) === tail) {
    return count;
  }
  // Sinon : occurrence de la fin de l'ancre la plus proche de la position attendue.
  let best: number | null = null;
  for (let at = signature.indexOf(tail); at !== -1; at = signature.indexOf(tail, at + 1)) {
    const end = at + tail.length;
    if (best === null || Math.abs(end - count) < Math.abs(best - count)) best = end;
  }
  return best;
}
