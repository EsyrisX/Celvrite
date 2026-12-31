/**
 * Diagrammes Mermaid en mode formaté (5.3). Un bloc de code de langage `mermaid`
 * reste un bloc de code dans le document (et à l'écriture : rien ne change dans le
 * Markdown) ; seul son affichage change : une image du diagramme au lieu du code.
 *
 * - Chargement : Mermaid (`mermaid-render.ts`) n'est importé qu'au premier diagramme
 *   à rendre (`import()`), jamais avec le mode formaté.
 * - Isolation : le SVG n'est jamais inséré dans la page ; il est affiché par
 *   `<img src="data:image/svg+xml,...">` (pas de script, pas de ressource, pas d'accès
 *   au DOM ni au CSS de l'application). CSP inchangée (`img-src` permet `data:`).
 * - Rendu : un diagramme à la fois, en tâche de fond, ceux qui sont visibles d'abord
 *   (`IntersectionObserver` si disponible) ; la saisie n'est jamais bloquée plus d'un
 *   rendu. Résultats en cache (source + thème) : un changement d'onglet ou de mode ne
 *   refait pas le travail.
 * - Édition : clic ou Entrée ouvre la source dans un champ ; Ctrl+Entrée valide,
 *   Échap annule. Le texte du bloc n'est jamais rendu dans la page : une sélection de
 *   texte qui y tomberait devient une sélection du bloc entier (`mermaidSelection`).
 */
import { $prose, $view } from "@milkdown/kit/utils";
import { DOMSerializer, type Node } from "@milkdown/kit/prose/model";
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@milkdown/kit/prose/state";
import type { EditorView, NodeView } from "@milkdown/kit/prose/view";
import { t } from "../i18n";
import { codeBlockWithMeta } from "./rich-code";
import { CopyButton } from "./rich-copy";
import type { DiagramResult, DiagramTheme } from "./mermaid-render";

type Renderer = typeof import("./mermaid-render");

/** Vrai pour un bloc de code de langage `mermaid` (casse ignorée). */
export function isMermaidBlock(node: Node | null | undefined): boolean {
  return (
    node?.type.name === "code_block" &&
    String(node.attrs.language ?? "")
      .trim()
      .toLowerCase() === "mermaid"
  );
}

// --- Thème ---------------------------------------------------------------------------

/** Thème résolu posé par `ui/theme.ts` sur la racine (`data-theme`). */
export function currentDiagramTheme(): DiagramTheme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

let themeObserver: MutationObserver | null = null;

/** Rend à nouveau tous les diagrammes affichés quand le thème change. */
function watchTheme(): void {
  if (themeObserver || typeof MutationObserver === "undefined") return;
  themeObserver = new MutationObserver(() => {
    for (const view of liveViews) view.refresh();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
}

// --- Chargement de Mermaid et cache ----------------------------------------------------

let renderer: Renderer | null = null;
let rendererLoad: Promise<Renderer> | null = null;

function loadRenderer(): Promise<Renderer> {
  rendererLoad ??= import("./mermaid-render").then(
    (module) => {
      renderer = module;
      return module;
    },
    (error: unknown) => {
      rendererLoad = null; // nouvel essai au prochain rendu
      throw error;
    },
  );
  return rendererLoad;
}

/** Vrai si Mermaid a été chargé (tests : il ne l'est jamais sans diagramme). */
export function mermaidLoaded(): boolean {
  return renderer !== null;
}

const CACHE_SIZE = 64;
const cache = new Map<string, DiagramResult>();

const cacheKey = (source: string, theme: DiagramTheme): string => `${theme}\n${source}`;

function cached(source: string, theme: DiagramTheme): DiagramResult | undefined {
  const key = cacheKey(source, theme);
  const hit = cache.get(key);
  if (hit) {
    // Le plus récent en dernier (LRU simple).
    cache.delete(key);
    cache.set(key, hit);
  }
  return hit;
}

function remember(source: string, theme: DiagramTheme, result: DiagramResult): void {
  cache.set(cacheKey(source, theme), result);
  while (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

// --- File de rendu : un à la fois, visibles d'abord -----------------------------------

const liveViews = new Set<DiagramView>();
const queue = new Set<DiagramView>();
const visible = new WeakSet<DiagramView>();
/** Une tâche de rendu est programmée ou en cours. */
let running = false;
/** Diagramme en cours de rendu. */
let current: DiagramView | null = null;
let idle: Promise<void> = Promise.resolve();
let resolveIdle: (() => void) | null = null;

const intersection =
  typeof IntersectionObserver === "undefined"
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const view = byDom.get(entry.target);
            if (!view) continue;
            if (entry.isIntersecting) visible.add(view);
            else visible.delete(view);
          }
        },
        { rootMargin: "300px" },
      );

const byDom = new WeakMap<Element, DiagramView>();

/** Rendus restants (tests : attendre la file avec `diagramsIdle()`). */
export function pendingDiagrams(): number {
  return queue.size + (current ? 1 : 0);
}

/** Promesse résolue quand la file est vide. */
export function diagramsIdle(): Promise<void> {
  return pendingDiagrams() === 0 ? Promise.resolve() : idle;
}

function enqueue(view: DiagramView): void {
  queue.add(view);
  if (running) return;
  if (!resolveIdle) idle = new Promise((resolve) => (resolveIdle = resolve));
  running = true;
  setTimeout(() => void pump(), 0);
}

function nextInQueue(): DiagramView | undefined {
  let first: DiagramView | undefined;
  for (const view of queue) {
    if (visible.has(view)) return view;
    first ??= view;
  }
  return first;
}

/** Rend un diagramme, rend la main (une tâche), puis le suivant. */
async function pump(): Promise<void> {
  const view = nextInQueue();
  if (!view) {
    running = false;
    resolveIdle?.();
    resolveIdle = null;
    return;
  }
  queue.delete(view);
  current = view;
  try {
    await view.renderNow();
  } finally {
    current = null;
  }
  setTimeout(() => void pump(), 0);
}

// --- Vue d'un bloc `mermaid` ----------------------------------------------------------

class DiagramView implements NodeView {
  readonly dom: HTMLElement;
  #node: Node;
  readonly #view: EditorView;
  readonly #getPos: () => number | undefined;
  #field: HTMLTextAreaElement | null = null;
  /** Source et thème du dernier affichage, pour ne pas refaire le même. */
  #shown: string | null = null;
  /**
   * 0.6.0 (étape 2) : image, message ou champ de source. Le bouton « Copier »
   * (copie de la source) est à côté, gardé quand ce contenu est remplacé.
   */
  readonly #body: HTMLElement;
  readonly #copy: CopyButton;

  constructor(node: Node, view: EditorView, getPos: () => number | undefined) {
    this.#node = node;
    this.#view = view;
    this.#getPos = getPos;
    this.dom = document.createElement("div");
    this.dom.className = "ml-diagram";
    this.dom.contentEditable = "false";
    this.dom.title = t.diagram.editHint;
    this.#body = document.createElement("div");
    this.#body.className = "ml-diagram__body";
    this.#copy = new CopyButton(view, () => this.#source);
    this.dom.append(this.#copy.tools, this.#body);
    this.#copy.attach(this.dom);
    this.dom.addEventListener("mousedown", (event) => {
      // Le bouton « Copier » n'ouvre pas la source.
      if (this.#field || this.#copy.contains(event.target)) return;
      event.preventDefault();
      this.open();
    });
    byDom.set(this.dom, this);
    liveViews.add(this);
    intersection?.observe(this.dom);
    watchTheme();
    this.refresh();
  }

  get #source(): string {
    return this.#node.textContent;
  }

  /** Affiche le résultat en cache, sinon le message d'attente et demande le rendu. */
  refresh(): void {
    if (this.#field) return;
    const source = this.#source;
    const theme = currentDiagramTheme();
    const key = cacheKey(source, theme);
    if (key === this.#shown) return;
    if (source.trim() === "") {
      queue.delete(this);
      this.#shown = key;
      this.#message(t.diagram.empty, "ml-diagram--empty");
      return;
    }
    const hit = cached(source, theme);
    if (hit) {
      queue.delete(this);
      this.#show(hit, key);
      return;
    }
    if (this.#shown === null) this.#message(t.diagram.loading, "ml-diagram--pending");
    else this.dom.classList.add("ml-diagram--pending"); // l'ancien reste visible
    enqueue(this);
  }

  /** Rendu effectif (file de rendu). */
  async renderNow(): Promise<void> {
    if (this.#field || !this.dom.isConnected) return;
    const source = this.#source;
    const theme = currentDiagramTheme();
    if (source.trim() === "") return;
    let result = cached(source, theme);
    if (!result) {
      try {
        const module = renderer ?? (await loadRenderer());
        result = await module.renderDiagram(source, theme);
        remember(source, theme, result);
      } catch {
        this.#showLoadError(source);
        return;
      }
    }
    // Le bloc a pu changer ou s'ouvrir pendant le rendu : ne pas afficher l'ancien.
    if (this.#editing() || source !== this.#source || theme !== currentDiagramTheme()) {
      if (!this.#editing()) enqueue(this);
      return;
    }
    this.#show(result, cacheKey(source, theme));
  }

  /** Méthode (et non `#field` directement) : l'état change pendant un `await`. */
  #editing(): boolean {
    return this.#field !== null;
  }

  #message(text: string, modifier: string): void {
    this.dom.className = `ml-diagram ${modifier}`;
    const note = document.createElement("p");
    note.className = "ml-diagram__note";
    note.textContent = text;
    this.#setBody(note);
  }

  /** Remplace le contenu affiché ; bouton masqué pendant l'édition ou si vide. */
  #setBody(...children: HTMLElement[]): void {
    this.#body.replaceChildren(...children);
    this.#copy.tools.hidden = this.#field !== null || this.#source.trim() === "";
  }

  #show(result: DiagramResult, key: string): void {
    this.#shown = key;
    if (!result.ok) {
      this.#showError(this.#source, errorText(result), result.detail);
      return;
    }
    this.dom.className = "ml-diagram";
    const image = document.createElement("img");
    image.className = "ml-diagram__image";
    image.src = result.src;
    image.alt = result.title ?? t.diagram.alt(t.diagram.types[result.type] ?? result.type);
    image.width = Math.round(result.width);
    image.height = Math.round(result.height);
    image.draggable = false;
    this.#setBody(image);
  }

  /** Source et message court ; le document n'est jamais bloqué. */
  #showError(source: string, message: string, detail: string | null): void {
    this.dom.className = "ml-diagram ml-diagram--error";
    const code = document.createElement("pre");
    code.className = "ml-diagram__source";
    code.textContent = source;
    const note = document.createElement("p");
    note.className = "ml-diagram__error";
    note.textContent = message;
    if (detail) note.title = detail;
    this.#setBody(code, note);
  }

  #showLoadError(source: string): void {
    this.#shown = null;
    this.#showError(source, t.diagram.error.load, null);
  }

  update(node: Node): boolean {
    if (!isMermaidBlock(node)) return false;
    this.#node = node;
    this.refresh();
    return true;
  }

  selectNode(): void {
    this.dom.classList.add("ProseMirror-selectednode");
  }

  deselectNode(): void {
    this.dom.classList.remove("ProseMirror-selectednode");
  }

  /**
   * Les événements du champ de source ne concernent pas ProseMirror, ni le clic qui
   * ouvre la source (géré par la vue : ProseMirror ne doit pas le traiter aussi).
   */
  stopEvent(event: Event): boolean {
    if (event.type === "mousedown" || this.#copy.contains(event.target)) return true;
    return (
      this.#field !== null &&
      event.target instanceof globalThis.Node &&
      this.#field.contains(event.target)
    );
  }

  ignoreMutation(): boolean {
    return true;
  }

  /** Ouvre le champ d'édition de la source. */
  open(): void {
    if (this.#field) return;
    queue.delete(this);
    const field = document.createElement("textarea");
    field.className = "ml-diagram__field";
    field.value = this.#source;
    field.spellcheck = false;
    field.rows = Math.max(3, this.#source.split("\n").length + 1);
    field.setAttribute("aria-label", t.diagram.source);
    field.addEventListener("keydown", (event: Event) => {
      if (!(event instanceof KeyboardEvent)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation(); // pas de sortie du mode concentration, etc.
        this.#close(false);
        return;
      }
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        event.stopPropagation();
        this.#close(true);
      }
    });
    field.addEventListener("blur", () => {
      this.#close(true);
    });
    this.#field = field;
    this.dom.className = "ml-diagram ml-diagram--editing";
    this.#setBody(field);
    field.focus();
  }

  #close(commit: boolean): void {
    const field = this.#field;
    if (!field) return;
    this.#field = null; // avant tout : le `blur` provoqué ci-dessous ne refait rien
    const next = field.value;
    const previous = this.#source;
    const pos = this.#getPos();
    this.#shown = null;
    this.refresh();
    if (pos === undefined) return;
    const { state } = this.#view;
    if (!commit || next === previous) {
      // Aucune édition : aucune transaction qui modifie le document (fidélité).
      if (previous.trim() === "" && commit) {
        this.#view.dispatch(state.tr.delete(pos, pos + this.#node.nodeSize));
      } else {
        this.#view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)));
      }
      this.#view.focus();
      return;
    }
    let tr: Transaction;
    if (next.trim() === "") {
      // Vidé : le bloc est retiré (comme une formule vidée).
      tr = state.tr.delete(pos, pos + this.#node.nodeSize);
    } else {
      // Source remplacée telle quelle (espaces, lignes vides, commentaires compris).
      tr = state.tr.replaceWith(pos + 1, pos + this.#node.nodeSize - 1, state.schema.text(next));
      tr.setSelection(NodeSelection.create(tr.doc, pos));
    }
    this.#view.dispatch(tr.scrollIntoView());
    this.#view.focus();
  }

  destroy(): void {
    this.#copy.destroy();
    queue.delete(this);
    liveViews.delete(this);
    intersection?.unobserve(this.dom);
  }
}

function errorText(result: Extract<DiagramResult, { ok: false }>): string {
  switch (result.code) {
    case "SYNTAX":
    case "SEMANTIC":
      return t.diagram.error.syntax(result.line, result.column);
    case "LIMIT":
      return t.diagram.error.limit;
    case "UNSUPPORTED_DIAGRAM":
      return t.diagram.error.unsupported;
    default:
      return t.diagram.error.other;
  }
}

/**
 * Vue de tous les blocs de code : le rendu habituel (`toDOM` du schéma, avec
 * `contentDOM` : coloration et saisie inchangées) sauf pour les blocs `mermaid`.
 *
 * 0.6.0 (étape 2) : le `<pre>` est placé dans un conteneur `div.ml-code`, à côté
 * du bouton « Copier » (hors de `contentDOM`, `contenteditable="false"`). Le
 * `<pre>` et son contenu ne changent pas.
 */
function codeBlockView(node: Node, view: EditorView, getPos: () => number | undefined): NodeView {
  if (isMermaidBlock(node)) return new DiagramView(node, view, getPos);
  const spec = node.type.spec.toDOM?.(node);
  if (!spec) throw new Error("code_block sans toDOM");
  const { dom: pre, contentDOM } = DOMSerializer.renderSpec(document, spec);
  const language = node.attrs.language as unknown;
  let current = node;
  const copy = new CopyButton(view, () => current.textContent);
  const dom = document.createElement("div");
  dom.className = "ml-code";
  dom.append(copy.tools, pre);
  copy.attach(dom);
  return {
    dom,
    ...(contentDOM ? { contentDOM } : {}),
    // Langage changé (vers `mermaid` notamment) : la vue est recréée.
    update: (next: Node) => {
      if (next.type !== node.type || next.attrs.language !== language) return false;
      current = next;
      return true;
    },
    // Le bouton n'est pas du contenu : ProseMirror n'en traite ni les événements
    // ni les changements (texte « Copié »).
    stopEvent: (event: Event) => copy.contains(event.target),
    ignoreMutation: (mutation) => copy.contains(mutation.target),
    destroy: () => {
      copy.destroy();
    },
  };
}

const diagramView = $view(codeBlockWithMeta.node, () => codeBlockView);

/** Ouvre l'édition du diagramme à `pos`, si c'en est un. */
export function openDiagramEditor(view: EditorView, pos: number): boolean {
  const dom = view.nodeDOM(pos);
  const diagram = dom instanceof Element ? byDom.get(dom) : undefined;
  if (!diagram) return false;
  diagram.open();
  return true;
}

/** Position du bloc `mermaid` qui contient `pos`, sinon `null`. */
function mermaidBlockAt(state: EditorState, pos: number): number | null {
  const $pos = state.doc.resolve(pos);
  for (let depth = $pos.depth; depth > 0; depth--) {
    if (isMermaidBlock($pos.node(depth))) return $pos.before(depth);
  }
  return null;
}

const selectionKey = new PluginKey("marklite-mermaid-selection");

/**
 * Le texte d'un bloc `mermaid` n'est pas affiché : un curseur ou une sélection qui
 * y tomberait (flèches, recherche) sélectionne le bloc entier ; Entrée l'ouvre.
 */
const mermaidSelection = $prose(
  () =>
    new Plugin({
      key: selectionKey,
      appendTransaction(_transactions, _old, state) {
        const { selection } = state;
        if (!(selection instanceof TextSelection)) return null;
        const from = mermaidBlockAt(state, selection.from);
        if (from === null || mermaidBlockAt(state, selection.to) !== from) return null;
        return state.tr.setSelection(NodeSelection.create(state.doc, from));
      },
      props: {
        handleKeyDown(view, event) {
          if (event.key !== "Enter" || event.ctrlKey || event.metaKey || event.altKey) return false;
          const selection = view.state.selection;
          if (!(selection instanceof NodeSelection) || !isMermaidBlock(selection.node))
            return false;
          return openDiagramEditor(view, selection.from);
        },
      },
    }),
);

/** Ce que l'éditeur ajoute pour les diagrammes. */
export const mermaidEditing = [diagramView, mermaidSelection].flat();
