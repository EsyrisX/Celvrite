/**
 * Formules en mode formaté (phase 5, 5.2) : schéma ProseMirror, affichage par
 * KaTeX chargé à la demande, édition de la source, commande « Formule ».
 *
 * - Deux nœuds atomiques : `math_inline` (`$...$`) et `math_block` (`$$` sur
 *   des lignes à part). Leur Markdown est géré par `math-markdown.ts` : source
 *   d'origine conservée tant qu'on ne modifie pas la formule.
 * - KaTeX (JavaScript, CSS et polices) n'est chargé qu'à la première formule
 *   affichée ; d'ici là la source est montrée telle quelle. Rien ne bloque la
 *   saisie. Options de sécurité : `trust: false` (pas de `\href`, `\url`,
 *   `\htmlClass`...), `throwOnError: false` (formule invalide montrée comme
 *   source en erreur), `maxExpand` et `maxSize` bornés (macro qui boucle).
 *   `katex.render` construit le DOM lui-même (pas de HTML analysé).
 * - Accessibilité : sortie `htmlAndMathml` (MathML lu par les lecteurs d'écran) ;
 *   infobulle d'aide ; la source s'édite dans un vrai champ étiqueté.
 * - Édition : clic sur la formule, ou Entrée quand elle est sélectionnée. Entrée
 *   (formule en ligne) ou Ctrl+Entrée (bloc) valide, Échap annule, quitter le
 *   champ valide. Une formule vidée est supprimée.
 */
import { $markSchema, $nodeSchema, $prose, $remark, $view } from "@milkdown/kit/utils";
import type { Node } from "@milkdown/kit/prose/model";
import { NodeSelection, Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import type { EditorState, Transaction } from "@milkdown/kit/prose/state";
import type { EditorView, NodeView } from "@milkdown/kit/prose/view";
import type { KatexOptions } from "katex";
import { t } from "../i18n";
import { remarkMarkliteMath } from "./math-markdown";

// --- KaTeX, chargé à la demande --------------------------------------------------

type Katex = (typeof import("katex"))["default"];

/** Options de rendu : voir l'en-tête (sécurité, limites). */
export const KATEX_OPTIONS: Readonly<KatexOptions> = {
  throwOnError: false,
  trust: false,
  strict: "ignore",
  output: "htmlAndMathml",
  // Une macro qui s'appelle elle-même s'arrête après ce nombre d'expansions.
  maxExpand: 1000,
  // Taille maximale (en em) d'un espace, d'une règle ou d'une boîte.
  maxSize: 20,
  errorColor: "var(--ml-danger-fg)",
};

let katexLoad: Promise<Katex> | null = null;
let katex: Katex | null = null;

/** Charge KaTeX et sa feuille de style (une seule fois). */
export function loadKatex(): Promise<Katex> {
  katexLoad ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")]).then(
    ([module]) => {
      katex = module.default;
      return module.default;
    },
  );
  return katexLoad;
}

/** Rendu d'une formule dans `element` (vidé avant). Ne lève jamais d'exception. */
export function renderFormula(
  lib: Katex,
  element: HTMLElement,
  source: string,
  displayMode: boolean,
): void {
  element.replaceChildren();
  try {
    lib.render(source, element, { ...KATEX_OPTIONS, displayMode });
  } catch {
    // `throwOnError: false` couvre les erreurs de syntaxe ; ceci couvre le reste.
    element.textContent = source;
    element.classList.add("ml-math--error");
  }
}

// --- Rendu par lots ---------------------------------------------------------------

/**
 * Les formules ne sont pas rendues pendant l'ouverture du document : chacune
 * montre d'abord sa source, puis le rendu se fait par lots d'au plus `SLICE_MS`,
 * entre lesquels la saisie et l'affichage reprennent la main. Ouvrir un document
 * de 200 formules coûte donc à peu près comme un document de texte.
 */
const SLICE_MS = 8;
const renderQueue = new Set<{ renderNow(): void }>();
let flushScheduled = false;

function scheduleFlush(): void {
  if (flushScheduled) return;
  flushScheduled = true;
  setTimeout(flushRenderQueue, 0);
}

function flushRenderQueue(): void {
  flushScheduled = false;
  const deadline = performance.now() + SLICE_MS;
  for (const item of renderQueue) {
    renderQueue.delete(item);
    item.renderNow();
    if (performance.now() > deadline) break;
  }
  if (renderQueue.size > 0) scheduleFlush();
}

/** Formules en attente de rendu (tests, mesures). */
export function pendingFormulas(): number {
  return renderQueue.size;
}

// --- Schéma ---------------------------------------------------------------------

interface InlineMathMd {
  value: string;
  data?: { raw?: string | null };
}
interface BlockMathMd {
  value: string;
  meta?: string | null;
  data?: { fence?: number };
}

export const mathInlineSchema = $nodeSchema("math_inline", () => ({
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  attrs: { value: { default: "" }, raw: { default: null } },
  parseDOM: [
    {
      tag: "span[data-type='math_inline']",
      getAttrs: (dom: HTMLElement) => ({ value: dom.dataset.value ?? "" }),
    },
  ],
  toDOM: (node: Node) => [
    "span",
    { "data-type": "math_inline", "data-value": String(node.attrs.value) },
    String(node.attrs.value),
  ],
  parseMarkdown: {
    match: (node) => node.type === "inlineMath",
    runner: (state, node, type) => {
      const md = node as unknown as InlineMathMd;
      state.addNode(type, { value: md.value, raw: md.data?.raw ?? null });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === "math_inline",
    runner: (state, node) => {
      state.addNode("inlineMath", undefined, String(node.attrs.value), {
        data: { raw: node.attrs.raw as string | null },
      });
    },
  },
}));

export const mathBlockSchema = $nodeSchema("math_block", () => ({
  group: "block",
  atom: true,
  selectable: true,
  defining: true,
  attrs: { value: { default: "" }, fence: { default: 2 }, meta: { default: null } },
  parseDOM: [
    {
      tag: "div[data-type='math_block']",
      getAttrs: (dom: HTMLElement) => ({ value: dom.dataset.value ?? "" }),
    },
  ],
  toDOM: (node: Node) => [
    "div",
    { "data-type": "math_block", "data-value": String(node.attrs.value) },
    String(node.attrs.value),
  ],
  parseMarkdown: {
    match: (node) => node.type === "math",
    runner: (state, node, type) => {
      const md = node as unknown as BlockMathMd;
      state.addNode(type, { value: md.value, fence: md.data?.fence ?? 2, meta: md.meta ?? null });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === "math_block",
    runner: (state, node) => {
      state.addNode("math", undefined, String(node.attrs.value), {
        meta: node.attrs.meta as string | null,
        data: { fence: node.attrs.fence as number },
      });
    },
  },
}));

/**
 * `$` du texte (I1, `dollar-text.ts`) : marque invisible qui retient comment
 * l'auteur l'avait écrit (`\$` ou `$`). Un `$` tapé n'en a pas. Non inclusive :
 * le texte tapé juste après ne la prend pas.
 */
export const dollarMarkSchema = $markSchema("marklite_dollar", () => ({
  attrs: { escaped: { default: false } },
  inclusive: false,
  parseDOM: [
    {
      tag: "span[data-dollar]",
      getAttrs: (dom: HTMLElement) => ({ escaped: dom.dataset.dollar === "escaped" }),
    },
  ],
  toDOM: (mark) => ["span", { "data-dollar": mark.attrs.escaped ? "escaped" : "plain" }],
  parseMarkdown: {
    match: (node) => node.type === "markliteDollar",
    runner: (state, node, markType) => {
      state.openMark(markType, { escaped: (node as { escaped?: boolean }).escaped === true });
      state.next(node.children);
      state.closeMark(markType);
    },
  },
  toMarkdown: {
    match: (mark) => mark.type.name === "marklite_dollar",
    runner: (state, mark) => {
      state.withMark(mark, "markliteDollar", undefined, {
        escaped: mark.attrs.escaped as boolean,
        authored: true,
      });
    },
  },
}));

const markliteMathRemark = $remark("marklite-math", () => remarkMarkliteMath);

/** Syntaxe et schéma : nécessaires à toute analyse / écriture (éditeur et tests). */
export const mathSyntax = [
  markliteMathRemark,
  mathInlineSchema,
  mathBlockSchema,
  dollarMarkSchema,
].flat();

// --- Affichage et édition -----------------------------------------------------------

const views = new WeakMap<HTMLElement, MathView>();

const isMath = (node: Node | null | undefined): boolean =>
  node?.type.name === "math_inline" || node?.type.name === "math_block";

/** Dans un tableau, `\|` est l'échappement de la barre : KaTeX doit voir `|`. */
function displaySource(view: EditorView, getPos: () => number | undefined, value: string): string {
  const pos = getPos();
  if (pos === undefined) return value;
  const $pos = view.state.doc.resolve(pos);
  for (let depth = $pos.depth; depth > 0; depth--) {
    const name = $pos.node(depth).type.name;
    if (name === "table_cell" || name === "table_header") return value.replaceAll("\\|", "|");
  }
  return value;
}

class MathView implements NodeView {
  readonly dom: HTMLElement;
  #node: Node;
  readonly #view: EditorView;
  readonly #getPos: () => number | undefined;
  readonly #block: boolean;
  #field: HTMLInputElement | HTMLTextAreaElement | null = null;

  constructor(node: Node, view: EditorView, getPos: () => number | undefined) {
    this.#node = node;
    this.#view = view;
    this.#getPos = getPos;
    this.#block = node.type.name === "math_block";
    this.dom = document.createElement(this.#block ? "div" : "span");
    this.dom.className = this.#block ? "ml-math ml-math--block" : "ml-math";
    this.dom.contentEditable = "false";
    this.dom.title = this.#block ? t.math.editHintBlock : t.math.editHintInline;
    this.dom.addEventListener("mousedown", (event) => {
      if (this.#field) return;
      event.preventDefault();
      this.open();
    });
    views.set(this.dom, this);
    this.#render();
  }

  get #value(): string {
    return String(this.#node.attrs.value);
  }

  /** Montre la source et demande le rendu (par lots, KaTeX chargé au besoin). */
  #render(): void {
    if (this.#field) return;
    const value = this.#value;
    this.dom.classList.remove("ml-math--error");
    this.dom.classList.add("ml-math--pending");
    if (value === "") {
      renderQueue.delete(this);
      this.dom.textContent = t.math.empty;
      return;
    }
    this.dom.textContent = displaySource(this.#view, this.#getPos, value);
    renderQueue.add(this);
    if (katex) scheduleFlush();
    else void loadKatex().then(scheduleFlush, () => undefined);
  }

  /** Rendu KaTeX effectif (appelé par la file de rendu). */
  renderNow(): void {
    if (this.#field || !katex || !this.dom.isConnected) return;
    const value = this.#value;
    if (value === "") return;
    this.dom.classList.remove("ml-math--pending");
    renderFormula(katex, this.dom, displaySource(this.#view, this.#getPos, value), this.#block);
  }

  update(node: Node): boolean {
    if (node.type !== this.#node.type) return false;
    const changed = node.attrs.value !== this.#node.attrs.value;
    this.#node = node;
    if (changed) this.#render();
    return true;
  }

  selectNode(): void {
    this.dom.classList.add("ProseMirror-selectednode");
  }

  deselectNode(): void {
    this.dom.classList.remove("ProseMirror-selectednode");
  }

  /** Les événements du champ de source ne concernent pas ProseMirror. */
  stopEvent(event: Event): boolean {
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
    const field = this.#block
      ? document.createElement("textarea")
      : document.createElement("input");
    field.className = "ml-math__source";
    field.value = this.#value;
    field.spellcheck = false;
    field.setAttribute("aria-label", this.#block ? t.math.sourceBlock : t.math.sourceInline);
    if (field instanceof HTMLTextAreaElement)
      field.rows = Math.max(2, this.#value.split("\n").length);
    field.addEventListener("keydown", (event: Event) => {
      if (!(event instanceof KeyboardEvent)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation(); // pas de sortie du mode concentration, etc.
        this.#close(false);
        return;
      }
      const validate = this.#block ? event.ctrlKey || event.metaKey : !event.shiftKey;
      if (event.key === "Enter" && validate) {
        event.preventDefault();
        event.stopPropagation();
        this.#close(true);
      }
    });
    field.addEventListener("blur", () => {
      this.#close(true);
    });
    this.#field = field;
    this.dom.classList.add("ml-math--editing");
    this.dom.replaceChildren(field);
    field.focus();
    field.select();
  }

  #close(commit: boolean): void {
    const field = this.#field;
    if (!field) return;
    this.#field = null; // avant tout : le `blur` provoqué ci-dessous ne refait rien
    this.dom.classList.remove("ml-math--editing");
    const next = this.#block
      ? field.value.replace(/^\s*\n|\n\s*$/gu, "").trimEnd()
      : field.value.trim();
    const pos = this.#getPos();
    const previous = this.#value;
    this.#render();
    if (pos === undefined) return;
    const { state } = this.#view;
    if (!commit || next === previous) {
      // Formule nouvelle laissée vide : on la retire.
      if (previous === "") this.#view.dispatch(state.tr.delete(pos, pos + this.#node.nodeSize));
      else this.#view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)));
      this.#view.focus();
      return;
    }
    let tr: Transaction;
    if (next === "") {
      tr = state.tr.delete(pos, pos + this.#node.nodeSize);
    } else {
      // Formule modifiée : son écriture d'origine ne vaut plus (`raw: null`).
      tr = state.tr.setNodeMarkup(pos, undefined, { ...this.#node.attrs, value: next, raw: null });
      tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
    }
    this.#view.dispatch(tr.scrollIntoView());
    this.#view.focus();
  }

  destroy(): void {
    renderQueue.delete(this);
    views.delete(this.dom);
  }
}

/** Ouvre l'édition de la formule à `pos`, si c'en est une. */
export function openMathEditor(view: EditorView, pos: number): boolean {
  const dom = view.nodeDOM(pos);
  const mathView = dom instanceof HTMLElement ? views.get(dom) : undefined;
  if (!mathView) return false;
  mathView.open();
  return true;
}

const mathKey = new PluginKey("marklite-math-keys");

/** Entrée sur une formule sélectionnée : édition de la source. */
const mathKeys = $prose(
  () =>
    new Plugin({
      key: mathKey,
      props: {
        handleKeyDown(view, event) {
          if (event.key !== "Enter" || event.ctrlKey || event.metaKey || event.altKey) return false;
          const selection = view.state.selection;
          if (!(selection instanceof NodeSelection) || !isMath(selection.node)) return false;
          return openMathEditor(view, selection.from);
        },
      },
    }),
);

const mathInlineView = $view(
  mathInlineSchema.node,
  () => (node, view, getPos) => new MathView(node, view, getPos),
);
const mathBlockView = $view(
  mathBlockSchema.node,
  () => (node, view, getPos) => new MathView(node, view, getPos),
);

/** Ce que l'éditeur ajoute : syntaxe, schéma, affichage, clavier. */
export const mathEditing = [mathSyntax, mathInlineView, mathBlockView, mathKeys].flat();

// --- Commande « Formule » --------------------------------------------------------------

/** Texte sélectionné s'il tient dans un seul bloc de texte (sinon rien). */
function selectedText(state: EditorState): string {
  const { from, to, $from, $to } = state.selection;
  if (from === to || !$from.sameParent($to)) return "";
  return state.doc.textBetween(from, to).trim();
}

/**
 * Insère une formule (texte sélectionné comme source, s'il y en a) et, si elle est
 * vide, ouvre aussitôt son édition. Renvoie `false` si rien n'a été inséré.
 */
export function insertMath(view: EditorView, display: "inline" | "block"): boolean {
  const { state } = view;
  const value = selectedText(state);
  const type = state.schema.nodes[display === "inline" ? "math_inline" : "math_block"];
  if (!type) return false;
  let tr = state.tr;
  let pos: number;
  if (display === "inline") {
    if (!state.selection.$from.parent.inlineContent) return false;
    pos = state.selection.from;
    tr = tr.replaceSelectionWith(type.create({ value }), false);
  } else {
    // Après le bloc de premier niveau du curseur (comme les autres blocs insérés).
    const $from = state.selection.$from;
    const blockEnd = $from.depth > 0 ? $from.after(1) : state.doc.content.size;
    if (value !== "") tr = tr.deleteSelection();
    pos = tr.mapping.map(blockEnd);
    tr = tr.insert(pos, type.create({ value }));
  }
  if (value !== "") tr.setSelection(NodeSelection.create(tr.doc, pos));
  view.dispatch(tr.scrollIntoView());
  if (value === "") openMathEditor(view, pos);
  return true;
}
