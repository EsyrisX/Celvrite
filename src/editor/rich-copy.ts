/**
 * 0.6.0 (étape 2) : bouton « Copier » des blocs de code en mode formaté
 * (`docs/PDF-RENDU-ETUDE.md`, section 9.1 ; décisions 11 et 13).
 *
 * - Le bouton est HORS du contenu modifiable : dans un conteneur
 *   `contenteditable="false"`, en dehors de `contentDOM`. Les vues des blocs
 *   (`rich-mermaid.ts`) arrêtent ses événements (`stopEvent`) et ignorent ses
 *   changements (`ignoreMutation`) : ProseMirror ne le voit pas.
 * - Il copie `node.textContent`, donc le code exact (indentation, tabulations,
 *   lignes vides), sans accents graves ni langage. Pour un diagramme : sa source.
 * - Règles 3 et 4 : copier n'envoie AUCUNE transaction. Le document, son Markdown
 *   et l'indicateur « modifié » ne changent pas (`tests/code-copy-dom.test.ts`).
 * - Presse-papiers : `navigator.clipboard.writeText`, appelé pendant le clic (geste
 *   de l'utilisateur), sans permission Tauri. Absent ou refusé : `failed` (message
 *   de l'application), rien d'autre ; aucun autre moyen n'est essayé.
 * - Retour : « Copié » sur le bouton pendant 1,5 s, et annonce polie (zone
 *   `aria-live` de l'éditeur, voir `rich.ts`).
 */
import { $prose } from "@milkdown/kit/utils";
import type { Node } from "@milkdown/kit/prose/model";
import { NodeSelection, Plugin, PluginKey, type EditorState } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import { t } from "../i18n";

/** Durée d'affichage de « Copié » sur le bouton. */
export const COPIED_MS = 1500;

/** Ce que l'éditeur fait du résultat d'une copie (fourni par `rich.ts`). */
export interface CopyFeedback {
  /** Copie réussie : annonce polie (zone `aria-live`). */
  announce(message: string): void;
  /** Copie impossible : `reason` (sans le texte copié) pour le journal. */
  failed(reason: string): void;
}

const feedbacks = new WeakMap<EditorView, CopyFeedback>();

/** Associe le retour d'une copie à un éditeur (une fois, à sa création). */
export function registerCopyFeedback(view: EditorView, feedback: CopyFeedback): void {
  feedbacks.set(view, feedback);
}

/**
 * Écrit `text` dans le presse-papiers. `writeText` est appelé AVANT le premier
 * `await` : donc de façon synchrone dans le gestionnaire du clic ou de la touche,
 * comme l'exigent les WebView. Renvoie `null` si c'est fait, sinon la raison.
 */
export async function writeClipboard(text: string): Promise<string | null> {
  // Typé partiel : l'API peut manquer à l'exécution (contexte non sûr, WebView).
  const nav = globalThis.navigator as Partial<Navigator> | undefined;
  const clipboard: Partial<Clipboard> | undefined = nav?.clipboard;
  if (typeof clipboard?.writeText !== "function") return "unavailable";
  try {
    await clipboard.writeText(text);
    return null;
  } catch (error: unknown) {
    // `DOMException` (NotAllowedError…) n'hérite pas d'`Error` partout : on lit `name`.
    const name = (error as { name?: unknown } | null)?.name;
    return typeof name === "string" && name !== "" ? name : "refused";
  }
}

/** Boutons par conteneur de bloc (`dom` de la vue), pour la commande au clavier. */
const buttons = new WeakMap<Element, CopyButton>();

/**
 * Bouton « Copier » d'un bloc. `source` est relu à chaque copie : le bloc a pu
 * changer depuis la création de la vue.
 */
export class CopyButton {
  /** Conteneur à placer dans la vue, hors de `contentDOM`. */
  readonly tools: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly #view: EditorView;
  readonly #source: () => string;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(view: EditorView, source: () => string) {
    this.#view = view;
    this.#source = source;
    this.tools = document.createElement("div");
    this.tools.className = "ml-code-tools";
    this.tools.setAttribute("contenteditable", "false");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ml-copy";
    button.textContent = t.codeCopy.button;
    button.title = t.codeCopy.title;
    button.setAttribute("aria-label", t.codeCopy.label);
    // Un clic ne déplace ni le focus ni la sélection de l'éditeur.
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      this.copy();
    });
    this.button = button;
    this.tools.append(button);
  }

  /** Inscrit le bouton pour son bloc (commande « Copier le bloc de code »). */
  attach(dom: Element): void {
    buttons.set(dom, this);
  }

  /** Vrai si `target` appartient au bouton (événements et mutations à ignorer). */
  contains(target: EventTarget | globalThis.Node | null): boolean {
    return target instanceof globalThis.Node && this.tools.contains(target);
  }

  /** Copie le bloc. Aucune transaction : seul le presse-papiers change. */
  copy(): void {
    const feedback = feedbacks.get(this.#view);
    void writeClipboard(this.#source()).then((failure) => {
      if (failure !== null) {
        feedback?.failed(failure);
        return;
      }
      this.#showDone();
      feedback?.announce(t.codeCopy.announce);
    });
  }

  #showDone(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.button.textContent = t.codeCopy.done;
    this.button.classList.add("ml-copy--done");
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.button.textContent = t.codeCopy.button;
      this.button.classList.remove("ml-copy--done");
    }, COPIED_MS);
  }

  destroy(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
  }
}

/**
 * Position du bloc de code de la sélection : bloc sélectionné en entier
 * (diagramme), ou curseur et fin de sélection dans le même bloc. Sinon `null`.
 */
export function codeBlockAtSelection(state: EditorState): { pos: number; node: Node } | null {
  const { selection } = state;
  if (selection instanceof NodeSelection) {
    return selection.node.type.name === "code_block"
      ? { pos: selection.from, node: selection.node }
      : null;
  }
  const { $from, $to } = selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name !== "code_block") continue;
    const pos = $from.before(depth);
    return $to.pos <= pos + node.nodeSize - 1 ? { pos, node } : null;
  }
  return null;
}

/**
 * Commande « Copier le bloc de code » (Ctrl+Maj+C) : même chemin que le bouton
 * du bloc (retour visible sur ce bouton). `false` si la sélection n'est pas dans
 * un bloc de code.
 */
export function copyCodeAtSelection(view: EditorView): boolean {
  const found = codeBlockAtSelection(view.state);
  if (!found) return false;
  const dom = view.nodeDOM(found.pos);
  const button = dom instanceof Element ? buttons.get(dom) : undefined;
  if (button) {
    button.copy();
    return true;
  }
  // Vue sans bouton (ne devrait pas arriver) : copie directe, même retour.
  const feedback = feedbacks.get(view);
  void writeClipboard(found.node.textContent).then((failure) => {
    if (failure === null) feedback?.announce(t.codeCopy.announce);
    else feedback?.failed(failure);
  });
  return true;
}

const activeKey = new PluginKey("marklite-code-active");

/**
 * Classe `ml-code--active` sur le bloc de code où se trouve le curseur : son
 * bouton reste visible sans survol. Une décoration de nœud : rien dans le
 * document. (Diagramme sélectionné : `ProseMirror-selectednode`, voir le CSS.)
 */
export const codeBlockActive = $prose(
  () =>
    new Plugin({
      key: activeKey,
      props: {
        decorations(state) {
          if (state.selection instanceof NodeSelection) return null;
          const found = codeBlockAtSelection(state);
          if (!found) return null;
          return DecorationSet.create(state.doc, [
            Decoration.node(found.pos, found.pos + found.node.nodeSize, {
              class: "ml-code--active",
            }),
          ]);
        },
      },
    }),
);
