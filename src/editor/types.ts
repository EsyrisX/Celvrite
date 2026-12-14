/**
 * Contrats des éditeurs (brut : CodeMirror, formaté : Milkdown).
 * Le reste de l'application ne connaît que ces interfaces.
 */

import type { InlineAnchor } from "./cursor";

export type EditorMode = "raw" | "rich";

/** Photographie du contenu à un instant donné. */
export interface EditorSnapshot {
  readonly content: string;
  /**
   * Repère opaque identifiant cette version du document. On le rend à
   * `markSaved` après un enregistrement réussi : si l'utilisateur a tapé pendant
   * l'écriture sur disque, le document reste bien marqué comme modifié.
   */
  readonly marker: unknown;
}

/**
 * Ce dont `FileController` a besoin : le contenu du document et son état
 * « modifié ». Implémenté par chaque éditeur et par `DocumentSession`, qui
 * coordonne les deux éditeurs.
 */
export interface DocumentContent {
  snapshot(): EditorSnapshot;
  /** Remplace tout le contenu (nouvel historique) et le considère comme enregistré. */
  load(content: string): void;
  markSaved(marker: unknown): void;
  /** Le contenu diffère-t-il de la dernière version chargée ou enregistrée ? */
  isModified(): boolean;
  /**
   * Appelé après chaque changement (contenu, enregistrement, bascule de mode).
   * Plusieurs abonnés possibles ; renvoie la fonction de désabonnement.
   */
  onChange(listener: () => void): () => void;
  focus(): void;
}

/**
 * Position approximative du curseur, transportable d'un éditeur à l'autre.
 * Les deux éditeurs n'ont pas les mêmes positions (texte brut d'un côté, arbre
 * de nœuds de l'autre) : on retient le bloc de premier niveau (titre, paragraphe,
 * liste...) qui contient le curseur, et à défaut la position relative (0 à 1).
 */
export interface CursorHint {
  /** Index du bloc de premier niveau, ou -1 si inconnu. */
  readonly block: number;
  /** Position relative dans le document, entre 0 et 1. */
  readonly fraction: number;
  /**
   * Position à l'intérieur du bloc (lettres et chiffres visibles avant le curseur,
   * voir `cursor.ts`). Absente : début du bloc.
   */
  readonly inline?: InlineAnchor;
}

export interface SetMarkdownOptions {
  /** Vrai : repart d'un historique d'annulation vide. Faux : le remplacement s'annule par Ctrl+Z. */
  readonly resetHistory: boolean;
}

export interface EditorAdapter extends DocumentContent {
  readonly mode: EditorMode;
  /** Compteur incrémenté à chaque modification réelle du contenu (pas les sélections). */
  readonly revision: number;
  /**
   * Contenu Markdown. Le mode formaté renvoie la source reçue telle quelle, à
   * l'octet près, tant que le document n'a pas été modifié : il ne sérialise
   * qu'après une édition.
   */
  getMarkdown(): string;
  /** Remplace le contenu SANS le marquer enregistré (utilisé pour les bascules de mode). */
  setMarkdown(markdown: string, options: SetMarkdownOptions): void;
  /** Le contenu actuel correspond-il exactement à ce Markdown ? (rapide dans le cas courant) */
  matches(markdown: string): boolean;
  getCursorHint(): CursorHint;
  setCursorHint(hint: CursorHint): void;
  /** Affiche ou masque l'éditeur sans le détruire (il garde contenu, historique, curseur). */
  setVisible(visible: boolean): void;
  destroy(): void;
}

/** Repère renvoyé par `snapshot()` des adaptateurs : contenu + révision. */
export interface RevisionMarker {
  readonly markdown: string;
  readonly revision: number;
}

export function isRevisionMarker(value: unknown): value is RevisionMarker {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.markdown === "string" && typeof v.revision === "number";
}

/** Gestion des abonnés, partagée par les adaptateurs et la session. */
export class Listeners {
  readonly #set = new Set<() => void>();

  add(listener: () => void): () => void {
    this.#set.add(listener);
    return () => {
      this.#set.delete(listener);
    };
  }

  emit(): void {
    // Copie : un abonné peut se désabonner pendant la notification.
    for (const listener of [...this.#set]) listener();
  }
}

/**
 * Référence « version enregistrée » d'un adaptateur. Le chemin rapide compare
 * les révisions ; sinon on compare le contenu (cas d'un Ctrl+Z qui ramène
 * exactement à la version enregistrée).
 */
export function isModifiedAgainst(
  editor: Pick<EditorAdapter, "revision" | "matches">,
  saved: RevisionMarker,
): boolean {
  if (editor.revision === saved.revision) return false;
  return !editor.matches(saved.markdown);
}
