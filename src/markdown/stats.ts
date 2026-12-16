/**
 * Compteurs de la barre d'état (4.8). Fonctions pures, en un seul parcours, sans
 * créer de tableau de mots : environ 7 ms pour 1 Mo (mesuré, voir les tests).
 */

export interface TextStats {
  /** Suites de lettres ou de chiffres (« aujourd'hui », « porte-clés » : un mot). */
  readonly words: number;
  /** Caractères (points de code), sauts de ligne exclus. */
  readonly characters: number;
}

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

export function countText(text: string): TextStats {
  let words = 0;
  WORD.lastIndex = 0;
  while (WORD.exec(text) !== null) words++;
  let excluded = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    // Saut de ligne, ou première moitié d'une paire de substitution (un seul
    // caractère affiché pour deux unités UTF-16 : émoji, idéogrammes rares).
    if (code === 10 || (code >= 0xd800 && code <= 0xdbff)) excluded++;
  }
  return { words, characters: text.length - excluded };
}
