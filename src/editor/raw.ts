/**
 * Mode brut : CodeMirror 6 avec la grammaire Markdown (GFM).
 *
 * CodeMirror ne rend dans le DOM que les lignes visibles (« viewport ») et
 * stocke le texte dans un arbre de blocs : c'est ce qui permet d'éditer des
 * fichiers de plusieurs Mo sans ralentissement.
 */
import { Compartment, EditorSelection, EditorState, Text, type Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightSpecialChars,
  keymap,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  isolateHistory,
  redo,
  undo,
} from "@codemirror/commands";
import {
  HighlightStyle,
  bracketMatching,
  ensureSyntaxTree,
  syntaxHighlighting,
} from "@codemirror/language";
import { tags } from "@lezer/highlight";
import type { Tree } from "@lezer/common";
import { BlockSignature, isWordStart } from "./cursor";
import { rawActiveState, rawCommand } from "./raw-commands";
import { t } from "../i18n";
import { createRawSearch, rawSearchExtension } from "./raw-search";
import { currentRawLanguage } from "./raw-language-loader";
import {
  Listeners,
  isModifiedAgainst,
  isRevisionMarker,
  type CommandId,
  type CursorHint,
  type EditorAdapter,
  type EditorSnapshot,
  type RevisionMarker,
} from "./types";

/**
 * Le document est-il différent de la version enregistrée ?
 * Comparer les longueurs est en O(1) ; la comparaison complète (O(n)) n'a lieu
 * que si les longueurs sont égales, ce qui est rare pendant la frappe.
 */
export function isModified(doc: Text, saved: Text): boolean {
  if (doc === saved) return false;
  if (doc.length !== saved.length) return true;
  return !doc.eq(saved);
}

/**
 * Plus petite modification transformant `from` en `to` : préfixe et suffixe
 * communs conservés. Remplacer tout le texte ferait perdre la position du
 * curseur et donnerait un pas d'annulation énorme ; là, seule la partie
 * réellement modifiée (par exemple en mode formaté) est remplacée.
 */
export function minimalChange(
  from: string,
  to: string,
): { from: number; to: number; insert: string } | null {
  if (from === to) return null;
  const max = Math.min(from.length, to.length);
  let start = 0;
  while (start < max && from.charCodeAt(start) === to.charCodeAt(start)) start++;
  let endFrom = from.length;
  let endTo = to.length;
  while (
    endFrom > start &&
    endTo > start &&
    from.charCodeAt(endFrom - 1) === to.charCodeAt(endTo - 1)
  ) {
    endFrom--;
    endTo--;
  }
  return { from: start, to: endFrom, insert: to.slice(start, endTo) };
}

/** Nœuds de premier niveau sans équivalent en mode formaté (ignorés pour le curseur). */
const NON_BLOCK_NODES = new Set(["LinkReference"]);

/**
 * Éléments de syntaxe à exclure du texte visible pour l'ancre du curseur
 * (`cursor.ts`) : marques Markdown et parties qui ne s'affichent pas en mode
 * formaté. Seules comptent celles qui peuvent contenir des lettres ou des chiffres
 * (numéro de liste, case `[x]`, langage d'un bloc de code, URL...), mais on exclut
 * aussi les autres marques par clarté.
 */
const HIDDEN_SYNTAX = new Set([
  "HeaderMark",
  "ListMark",
  "QuoteMark",
  "EmphasisMark",
  "StrikethroughMark",
  "CodeMark",
  "CodeInfo",
  "LinkMark",
  "LinkTitle",
  "LinkLabel",
  "TaskMarker",
  "TableDelimiter",
  "Image",
  "HTMLTag",
  "HTMLBlock",
  "Comment",
  "CommentBlock",
  "ProcessingInstruction",
  "Entity",
]);

interface BlockRange {
  readonly from: number;
  readonly to: number;
}

/** Blocs de premier niveau, si l'analyse syntaxique aboutit vite. */
function topLevelBlocks(state: EditorState): { tree: Tree; blocks: BlockRange[] } | null {
  // 50 ms max : sur un très gros fichier, on se contente de la position relative.
  const tree = ensureSyntaxTree(state, state.doc.length, 50);
  if (!tree) return null;
  const blocks: BlockRange[] = [];
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    if (!NON_BLOCK_NODES.has(node.name)) blocks.push({ from: node.from, to: node.to });
  }
  return { tree, blocks };
}

/**
 * Lettres et chiffres visibles entre `from` et `to` (syntaxe Markdown exclue),
 * avec leur position dans le document. Coût limité à cette plage.
 */
function rawSignature(state: EditorState, tree: Tree, from: number, to: number): BlockSignature {
  const hidden: BlockRange[] = [];
  tree.iterate({
    from,
    to,
    enter: (node) => {
      const isLinkUrl = node.name === "URL" && node.node.parent?.name !== "Autolink";
      if (HIDDEN_SYNTAX.has(node.name) || isLinkUrl) {
        hidden.push({ from: node.from, to: node.to });
        return false;
      }
      return true;
    },
  });
  const signature = new BlockSignature();
  let cursor = from;
  for (const range of hidden) {
    if (range.from > cursor) signature.push(state.doc.sliceString(cursor, range.from), cursor, to);
    cursor = Math.max(cursor, range.to);
  }
  if (cursor < to) signature.push(state.doc.sliceString(cursor, to), cursor, to);
  return signature;
}

/** Coloration du Markdown. Les couleurs viennent des variables CSS (thèmes). */
const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading1, fontSize: "1.6em", fontWeight: "700" },
  { tag: tags.heading2, fontSize: "1.35em", fontWeight: "700" },
  { tag: tags.heading3, fontSize: "1.15em", fontWeight: "700" },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: "700" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: [tags.link, tags.url], color: "var(--ml-link)" },
  { tag: tags.monospace, fontFamily: "var(--ml-font-mono)", color: "var(--ml-code)" },
  { tag: tags.quote, color: "var(--ml-muted)", fontStyle: "italic" },
  { tag: [tags.processingInstruction, tags.contentSeparator], color: "var(--ml-markup)" },
  { tag: tags.list, color: "var(--ml-markup)" },
]);

const baseTheme = EditorView.theme({
  "&": { height: "100%", fontSize: "var(--ml-font-size)" },
  ".cm-scroller": { fontFamily: "var(--ml-font-editor)", lineHeight: "1.6" },
  ".cm-content": { padding: "24px 0", maxWidth: "860px", margin: "0 auto" },
  ".cm-line": { padding: "0 32px" },
  "&.cm-focused": { outline: "none" },
});

/** Commandes implémentées en mode brut (phase 3, étape 1). */
const RAW_COMMANDS: ReadonlySet<CommandId> = new Set<CommandId>([
  "undo",
  "redo",
  "paragraph",
  "heading",
  "bold",
  "italic",
  "strikethrough",
  "inlineCode",
  "bulletList",
  "orderedList",
  "taskList",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "link",
  "image",
  "table",
  "math",
  "mermaid",
]);

export interface RawEditorOptions {
  /** Extensions supplémentaires, prioritaires sur celles de base. */
  extraExtensions?: Extension[];
}

export function createRawEditor(
  parent: HTMLElement,
  options: RawEditorOptions = {},
): EditorAdapter {
  const pane = document.createElement("div");
  pane.className = "ml-pane ml-pane--raw";
  parent.append(pane);

  const listeners = new Listeners();
  const selectionListeners = new Listeners();
  // 0.4.0 (V2) : lecture seule (corps d'un PMD), gardée d'un `EditorState` à l'autre.
  const readOnlyConf = new Compartment();
  let readOnly = false;
  const readOnlyExtension = (): Extension =>
    readOnly
      ? [
          EditorState.readOnly.of(true),
          EditorView.contentAttributes.of({ "aria-readonly": "true" }),
        ]
      : [];
  let revision = 0;
  let saved: RevisionMarker = { markdown: "", revision: 0 };
  // Cache « chaîne -> Text » : comparer à la version enregistrée sans reconstruire
  // un `Text` à chaque frappe.
  let cache: { str: string; text: Text } = { str: "", text: Text.empty };

  const textOf = (markdown: string): Text => {
    if (markdown !== cache.str) cache = { str: markdown, text: Text.of(markdown.split("\n")) };
    return cache.text;
  };

  const changed = (): void => {
    revision++;
    listeners.emit();
  };

  const makeState = (content: string): EditorState =>
    EditorState.create({
      doc: content,
      extensions: [
        ...(options.extraExtensions ?? []),
        readOnlyConf.of(readOnlyExtension()),
        highlightSpecialChars(),
        history(),
        drawSelection(),
        highlightActiveLine(),
        bracketMatching(),
        EditorView.lineWrapping,
        // P4 : langage Markdown chargé par `loadRawLanguage` avant la création des
        // éditeurs (`raw-language.ts`) ; sans lui (échec du chargement), texte sans
        // coloration, l'éditeur reste utilisable.
        currentRawLanguage() ?? [],
        syntaxHighlighting(markdownHighlight),
        rawSearchExtension,
        baseTheme,
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.contentAttributes.of({ "aria-label": t.editor.rawLabel, spellcheck: "true" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changed();
          // Sélection ou contenu changé : l'état actif de la barre d'outils est à recalculer.
          if (update.docChanged || update.selectionSet) selectionListeners.emit();
        }),
      ],
    });

  const view = new EditorView({ state: makeState(""), parent: pane });

  const adapter: EditorAdapter = {
    mode: "raw",
    search: createRawSearch(view),
    get revision() {
      return revision;
    },
    getMarkdown() {
      return view.state.doc.toString();
    },
    setMarkdown(markdown, { resetHistory }) {
      if (resetHistory) {
        // Un nouvel EditorState repart avec un historique d'annulation vide.
        view.setState(makeState(markdown));
        changed();
        selectionListeners.emit();
        return;
      }
      const change = minimalChange(view.state.doc.toString(), markdown);
      if (change) view.dispatch({ changes: change, userEvent: "input.replace" });
    },
    matches(markdown) {
      const doc = view.state.doc;
      if (doc.length !== markdown.length) return false;
      return !isModified(doc, textOf(markdown));
    },
    snapshot(): EditorSnapshot {
      const doc = view.state.doc;
      const content = doc.toString();
      cache = { str: content, text: doc };
      const marker: RevisionMarker = { markdown: content, revision };
      return { content, marker };
    },
    load(content) {
      // Ctrl+Z ne doit pas faire revenir au fichier précédent : nouvel historique.
      view.setState(makeState(content));
      revision++;
      saved = { markdown: content, revision };
      cache = { str: content, text: view.state.doc };
      listeners.emit();
      selectionListeners.emit();
    },
    markSaved(marker) {
      if (!isRevisionMarker(marker)) return;
      saved = marker;
      listeners.emit();
    },
    isModified() {
      return isModifiedAgainst(adapter, saved);
    },
    onChange(listener) {
      return listeners.add(listener);
    },
    commands: RAW_COMMANDS,
    execute(command) {
      // `EditorState.readOnly` n'arrête que la saisie : une commande s'écrit par
      // `dispatch`, elle est donc refusée ici.
      if (readOnly) return false;
      if (command.id === "undo") return undo(view);
      if (command.id === "redo") return redo(view);
      const spec = rawCommand(view.state, command);
      if (!spec) return false;
      // Une commande = une transaction isolée dans l'historique : un seul Ctrl+Z.
      view.dispatch({
        ...spec,
        annotations: isolateHistory.of("full"),
        userEvent: "input.format",
        scrollIntoView: true,
      });
      return true;
    },
    getActiveState() {
      return rawActiveState(view.state);
    },
    onSelectionChange(listener) {
      return selectionListeners.add(listener);
    },
    statsText(): string {
      return view.state.doc.toString();
    },
    cursorPosition() {
      const { doc, selection } = view.state;
      const head = selection.main.head;
      const line = doc.lineAt(head);
      return { line: line.number, column: head - line.from + 1 };
    },
    getCursorHint(): CursorHint {
      const { state } = view;
      const head = state.selection.main.head;
      const fraction = state.doc.length === 0 ? 0 : head / state.doc.length;
      const parsed = topLevelBlocks(state);
      if (!parsed) return { block: -1, fraction };
      let block = -1;
      for (const [i, range] of parsed.blocks.entries()) {
        if (range.from <= head) block = i;
        else break;
      }
      const range = parsed.blocks[block];
      if (!range) return { block: Math.max(block, 0), fraction };
      // Texte visible du début du bloc jusqu'au curseur (seulement ce bloc).
      const inline = rawSignature(state, parsed.tree, range.from, Math.min(head, range.to)).anchor(
        isWordStart(
          state.doc.sliceString(Math.max(head - 1, 0), head),
          state.doc.sliceString(head, head + 1),
        ),
      );
      return { block, fraction, inline };
    },
    setCursorHint(hint) {
      const { state } = view;
      const parsed = hint.block >= 0 ? topLevelBlocks(state) : null;
      const range = parsed?.blocks[hint.block];
      let pos: number;
      if (parsed && range) {
        // Dans le bloc : position de l'ancre, sinon repli sur le début du bloc.
        const inBlock = hint.inline
          ? rawSignature(state, parsed.tree, range.from, range.to).resolve(hint.inline)
          : null;
        pos = inBlock ?? range.from;
      } else {
        const approx = Math.round(Math.min(Math.max(hint.fraction, 0), 1) * state.doc.length);
        pos = state.doc.lineAt(approx).from;
      }
      view.dispatch({
        selection: EditorSelection.cursor(pos),
        effects: EditorView.scrollIntoView(pos, { y: "center" }),
      });
    },
    setReadOnly(next) {
      if (next === readOnly) return;
      readOnly = next;
      view.dispatch({ effects: readOnlyConf.reconfigure(readOnlyExtension()) });
    },
    setVisible(visible) {
      pane.hidden = !visible;
      // Masqué, CodeMirror n'a pas pu mesurer ses lignes : on le lui redemande.
      if (visible) view.requestMeasure();
    },
    focus() {
      view.focus();
    },
    placeCursorAt(x, y) {
      let pos: number | null;
      try {
        pos = view.posAtCoords({ x, y });
      } catch {
        pos = null; // point hors du texte, ou mise en page indisponible
      }
      if (pos === null) return false;
      view.dispatch({ selection: { anchor: pos } });
      return true;
    },
    destroy() {
      view.destroy();
      pane.remove();
    },
  };
  return adapter;
}
