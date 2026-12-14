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
}

/** Lettre ou chiffre, dans tous les alphabets. */
const WORD_CHAR = /[\p{L}\p{N}]/u;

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
  anchor(): InlineAnchor {
    return { count: this.#chars.length, tail: this.#chars.slice(-ANCHOR_TAIL_LENGTH) };
  }

  /**
   * Position dans l'éditeur correspondant à l'ancre, ou `null` pour le repli
   * (début du bloc). Le curseur est placé juste avant le caractère suivant, donc
   * dans le même mot.
   */
  resolve(anchor: InlineAnchor): number | null {
    const index = resolveAnchor(this.#chars, anchor);
    if (index === null || this.positions.length === 0) return null;
    const next = this.positions[index];
    if (next !== undefined) return next;
    const last = this.positions[this.positions.length - 1];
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
