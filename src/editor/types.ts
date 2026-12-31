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
  /**
   * 0.4.0 (V2) : restrictions d'un document PMD. `rawOnly` : le mode formaté n'est
   * jamais chargé (Milkdown ne relit pas le PMD) ; `readOnly` : le corps ne se
   * modifie pas (commentaires ou signature, décision 4). Absent (faux éditeurs des
   * tests) : aucune.
   */
  setRestrictions?(restrictions: Restrictions): void;
}

/** 0.4.0 (V2) : voir `DocumentContent.setRestrictions`. */
export interface Restrictions {
  readonly rawOnly: boolean;
  readonly readOnly: boolean;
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

// --- Commandes d'édition (phase 3) ------------------------------------------

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Commande d'édition, avec ses paramètres (union discriminée sur `id`).
 *
 * Choix de forme : un identifiant + des paramètres typés, plutôt qu'un nom de
 * fonction par commande. La barre d'outils, les raccourcis (3.8) et les tests
 * manipulent ainsi des valeurs simples, que le compilateur vérifie (une
 * commande `heading` sans `level` ne compile pas). Le même contrat couvre TOUTE
 * la phase 3 ; chaque éditeur déclare dans `commands` celles qu'il implémente
 * réellement, et la barre n'affiche que celles-là (aucun bouton factice).
 */
export type EditCommand =
  | { readonly id: "undo" }
  | { readonly id: "redo" }
  | { readonly id: "paragraph" }
  | { readonly id: "heading"; readonly level: HeadingLevel }
  | { readonly id: "bold" }
  | { readonly id: "italic" }
  | { readonly id: "strikethrough" }
  | { readonly id: "inlineCode" }
  | { readonly id: "bulletList" }
  | { readonly id: "orderedList" }
  | { readonly id: "taskList" }
  | { readonly id: "blockquote" }
  /** `language` vide : bloc de code sans langage. */
  | { readonly id: "codeBlock"; readonly language: string }
  | { readonly id: "horizontalRule" }
  /**
   * `href` et `src` doivent avoir été validés (`validateUrl`). `text` vide : le
   * texte sélectionné devient le lien ; sans sélection, l'adresse sert de texte.
   */
  | { readonly id: "link"; readonly href: string; readonly text: string }
  | { readonly id: "image"; readonly src: string; readonly alt: string }
  /** `rows` : lignes de données sous l'en-tête (toujours présente). */
  | { readonly id: "table"; readonly rows: number; readonly columns: number }
  /** Mode formaté seulement (3.6) ; en mode brut, le tableau se modifie au clavier. */
  | { readonly id: "tableAddRow" }
  | { readonly id: "tableAddColumn" }
  | { readonly id: "tableDeleteRow" }
  | { readonly id: "tableDeleteColumn" }
  /**
   * 5.4, mode formaté : aligne la colonne du curseur (`:--`, `:-:`, `--:`) ; la
   * même valeur une seconde fois retire l'alignement.
   */
  | { readonly id: "tableAlign"; readonly align: "left" | "center" | "right" }
  /** Mode brut seulement jusqu'à la phase 5 (voir ROADMAP). */
  | { readonly id: "math"; readonly display: "inline" | "block" }
  | { readonly id: "mermaid" };

export type CommandId = EditCommand["id"];

/** Commandes dont l'état « actif » s'exprime par un simple oui / non. */
export type ToggleId =
  | "bold"
  | "italic"
  | "strikethrough"
  | "inlineCode"
  | "link"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "blockquote"
  | "codeBlock";

/**
 * État de la sélection pour la barre d'outils : calculé UNE fois par
 * déplacement du curseur (un seul parcours local, autour du curseur), puis lu
 * par tous les boutons, plutôt qu'une question par bouton.
 */
export interface ActiveState {
  /** Mises en forme et conteneurs actifs au curseur. */
  readonly active: ReadonlySet<ToggleId>;
  /** Niveau du titre au curseur, ou 0 (paragraphe ou autre bloc). */
  readonly headingLevel: HeadingLevel | 0;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Curseur dans un tableau (commandes d'ajout / suppression de lignes et colonnes). */
  readonly inTable: boolean;
  /** Alignement de la colonne du curseur (5.4), `null` hors tableau ou sans alignement. */
  readonly tableAlign: "left" | "center" | "right" | null;
}

export const EMPTY_ACTIVE_STATE: ActiveState = {
  active: new Set(),
  headingLevel: 0,
  canUndo: false,
  canRedo: false,
  inTable: false,
  tableAlign: null,
};

/** La commande est-elle « active » (bouton enfoncé) dans cet état ? */
export function isCommandActive(state: ActiveState, command: EditCommand): boolean {
  switch (command.id) {
    case "heading":
      return state.headingLevel === command.level;
    case "paragraph":
      return state.headingLevel === 0 && !state.active.has("codeBlock");
    case "bold":
    case "italic":
    case "strikethrough":
    case "inlineCode":
    case "link":
    case "bulletList":
    case "orderedList":
    case "taskList":
    case "blockquote":
    case "codeBlock":
      return state.active.has(command.id);
    case "tableAlign":
      return state.tableAlign === command.align;
    default:
      return false;
  }
}

/** Ce que la barre d'outils attend de l'éditeur actif (implémenté par la session). */
export interface CommandTarget {
  readonly mode: EditorMode;
  /**
   * 0.4.0 : document en lecture seule (PMD avec commentaires ou signature, décision
   * 4) : aucune commande.
   */
  readonly readOnly?: boolean;
  /** E1 (0.4.0) : document PMD : les images ne peuvent pas y être ajoutées. */
  readonly pmd?: boolean;
  /**
   * X3 (0.4.0) : document PMD affiché en aperçu : le corps (éditeur brut masqué) ne se
   * modifie pas d'ici ; aucune commande.
   */
  readonly pmdPreview?: boolean;
  /** Exécute la commande ; `false` si elle n'est pas disponible ou ne s'applique pas. */
  execute(command: EditCommand): boolean;
  supports(id: CommandId): boolean;
  getActiveState(): ActiveState;
  /** Appelé après tout changement de sélection, de contenu ou de mode. */
  onSelectionChange(listener: () => void): () => void;
  focus(): void;
}

/** Requête de recherche (voir `editor/find.ts`). */
export type { SearchQuery } from "./find";
import type { SearchQuery } from "./find";

/** État d'une recherche, pour le panneau. */
export interface SearchStatus {
  /** Nombre de correspondances (au plus la limite : voir `capped`). */
  readonly total: number;
  /** Rang (à partir de 1) de la correspondance sélectionnée, ou `null`. */
  readonly current: number | null;
  readonly capped: boolean;
  /** Message d'une expression régulière invalide, sinon `null`. */
  readonly error: string | null;
}

/**
 * Rechercher / remplacer dans un éditeur (4.9, 4.10). Le surlignage ne modifie
 * jamais le document (décorations) ; remplacer est une édition ordinaire.
 */
export interface EditorSearch {
  /** Le mode formaté ne cherche pas par expression régulière. */
  readonly regexSupported: boolean;
  /** Surligne les correspondances ; `null` efface. Ne change ni texte ni sélection. */
  highlight(query: SearchQuery | null): SearchStatus;
  /** Sélectionne la correspondance suivante (1) ou précédente (-1), en boucle. */
  find(query: SearchQuery, direction: 1 | -1): SearchStatus;
  /** Remplace la correspondance sélectionnée, puis passe à la suivante. */
  replace(query: SearchQuery, replacement: string): SearchStatus;
  /** Remplace tout en une seule étape d'annulation ; renvoie le nombre de remplacements. */
  replaceAll(query: SearchQuery, replacement: string): number;
}

/** Position du curseur pour la barre d'état. */
export interface CursorPosition {
  readonly line: number;
  readonly column: number;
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
  /**
   * 5.6 : place le curseur au point (x, y) de la fenêtre (pixels CSS), là où un
   * fichier a été déposé. `false` si le point n'est pas dans le texte de l'éditeur
   * (le curseur ne bouge pas).
   */
  placeCursorAt(x: number, y: number): boolean;
  /**
   * Texte compté par la barre d'état (4.8), sans sérialiser : source Markdown en
   * mode brut, texte affiché en mode formaté (la syntaxe n'y est plus).
   */
  statsText(): string;
  /** Ligne et colonne du curseur (à partir de 1), ou `null` si l'éditeur n'a pas de lignes. */
  cursorPosition(): CursorPosition | null;
  /** Rechercher / remplacer (absent : pas de recherche dans cet éditeur). */
  readonly search?: EditorSearch;
  /** Commandes réellement implémentées par cet éditeur. */
  readonly commands: ReadonlySet<CommandId>;
  /**
   * Exécute une commande en UNE transaction (un seul Ctrl+Z l'annule) ; `false`
   * si elle n'est pas implémentée ou ne s'applique pas à la sélection.
   */
  execute(command: EditCommand): boolean;
  /** État actif au curseur. Ne modifie jamais le document ni `revision`. */
  getActiveState(): ActiveState;
  /** Appelé après tout changement de sélection ou de contenu. */
  onSelectionChange(listener: () => void): () => void;
  /**
   * 0.6.0 (étape 2) : copie dans le presse-papiers le bloc de code où se trouve le
   * curseur (code exact, sans accents graves ni langage ; source d'un diagramme).
   * Aucune modification du document. `true` si un bloc a été trouvé (le résultat
   * est montré par l'éditeur, ou signalé par son échec) ; `false` sinon. Absent :
   * l'éditeur n'a pas cette commande (mode brut).
   */
  copyCodeBlock?(): boolean;
  /** Affiche ou masque l'éditeur sans le détruire (il garde contenu, historique, curseur). */
  setVisible(visible: boolean): void;
  /**
   * 0.4.0 (V2) : lecture seule (le texte reste lisible, sélectionnable et
   * copiable ; aucune saisie ni commande ne le modifie). Absent : jamais.
   */
  setReadOnly?(readOnly: boolean): void;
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

// --- 5.5 : images du mode formaté --------------------------------------------------------

/** Raison pour laquelle une image locale n'est pas affichée (texte dans `fr.ts`). */
export type ImageFailure =
  "notSaved" | "notFound" | "tooLarge" | "notAnImage" | "network" | "denied" | "notLocal" | "other";

export type ImageLoad =
  | { readonly ok: true; readonly blob: Blob }
  | { readonly ok: false; readonly reason: ImageFailure };

/**
 * Source des images locales du document affiché (5.5). Injectée dans l'éditeur
 * formaté : il ne connaît ni Tauri ni le document. `load` est appelé avec la cible
 * telle qu'écrite dans le Markdown ; le même résultat (un `Blob`) peut servir à
 * plusieurs images, chaque vue crée et révoque sa propre URL `blob:`.
 */
export interface ImageSource {
  load(target: string): Promise<ImageLoad>;
  /**
   * Identité du document servi en ce moment (change à chaque nouveau document,
   * changement de chemin, ou onglet actif différent). L'éditeur formaté est partagé
   * et ProseMirror réutilise une vue d'image dont la cible s'écrit pareil : sans
   * cette identité, l'image d'un autre document resterait affichée.
   */
  scope?(): unknown;
  /**
   * Prévient quand l'identité peut avoir changé sans que le document de l'éditeur
   * change (chemin du document modifié : une cible relative désigne un autre
   * fichier). Renvoie la fonction de désabonnement.
   */
  onScopeChange?(listener: () => void): () => void;
}
