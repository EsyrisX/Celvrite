/**
 * État central du document.
 *
 * Choix important : le texte lui-même n'est PAS copié dans cet état à chaque
 * frappe. Sur un fichier de plusieurs Mo, reconstruire une chaîne complète à
 * chaque touche coûterait cher. L'éditeur actif reste la source de vérité du
 * contenu (lu à la demande via `EditorAdapter.snapshot()`), et l'état ne garde
 * que les métadonnées utiles au reste de l'interface.
 */
import type { DocId, LineEnding, PmdInfo } from "../ipc";
import type { EditorMode } from "../editor/types";

export type { EditorMode };

export interface DocumentState {
  /** Identifiant attribué par Rust, ou `null` pour un document jamais enregistré. */
  readonly docId: DocId | null;
  /** Chemin absolu, pour l'affichage seulement (`null` si jamais enregistré). */
  readonly path: string | null;
  readonly lineEnding: LineEnding;
  readonly hasBom: boolean;
  /** Fins de ligne mélangées à l'ouverture, jusqu'au premier enregistrement (4.8). */
  readonly mixedLineEndings: boolean;
  /** `\r` isolés à l'ouverture, convertis au premier enregistrement (4.8). */
  readonly loneCr: boolean;
  /** Vrai si le contenu diffère de la dernière version enregistrée/ouverte. */
  readonly modified: boolean;
  readonly mode: EditorMode;
  /**
   * 0.4.0 (V2) : document PMD (état reçu de Rust : valide, avec erreurs, lecture
   * seule), ou `null` pour un document Markdown.
   */
  readonly pmd: PmdInfo | null;
  /** 0.4.0 (V2) : vue d'un document PMD : aperçu fidèle (par défaut) ou mode brut. */
  readonly pmdView: PmdView;
  /**
   * E3 (0.4.0) : sauvegarde automatique arrêtée par un refus (PMD qui ne serait pas
   * valide) : texte de la barre d'état, `null` sinon.
   */
  readonly autoSaveNote: string | null;
}

/** 0.4.0 (V2) : vue d'un document PMD (Ctrl+E bascule de l'une à l'autre). */
export type PmdView = "preview" | "raw";

export type Listener = (state: DocumentState, previous: DocumentState) => void;

export function initialDocumentState(mode: EditorMode = "raw"): DocumentState {
  return {
    docId: null,
    path: null,
    lineEnding: "lf",
    hasBom: false,
    mixedLineEndings: false,
    loneCr: false,
    modified: false,
    mode,
    pmd: null,
    pmdView: "preview",
    autoSaveNote: null,
  };
}

/** Petit store observable : un état immuable, remplacé à chaque mise à jour. */
export class DocumentStore {
  #state: DocumentState;
  readonly #listeners = new Set<Listener>();

  constructor(initial: DocumentState = initialDocumentState()) {
    this.#state = initial;
  }

  get state(): DocumentState {
    return this.#state;
  }

  /** Fusionne un changement partiel ; ne notifie que si quelque chose change. */
  update(patch: Partial<DocumentState>): void {
    const previous = this.#state;
    const next: DocumentState = { ...previous, ...patch };
    const changed = (Object.keys(next) as (keyof DocumentState)[]).some(
      (key) => next[key] !== previous[key],
    );
    if (!changed) return;
    this.#state = next;
    for (const listener of this.#listeners) listener(next, previous);
  }

  /** Abonne un écouteur ; renvoie la fonction de désabonnement. */
  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}
