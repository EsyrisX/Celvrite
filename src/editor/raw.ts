/**
 * Mode brut : CodeMirror 6 avec la grammaire Markdown (GFM).
 *
 * CodeMirror ne rend dans le DOM que les lignes visibles (« viewport ») et
 * stocke le texte dans un arbre de blocs : c'est ce qui permet d'éditer des
 * fichiers de plusieurs Mo sans ralentissement.
 */
import { EditorSelection, EditorState, Text, type Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightSpecialChars,
  keymap,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  HighlightStyle,
  bracketMatching,
  ensureSyntaxTree,
  syntaxHighlighting,
} from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { tags } from "@lezer/highlight";
import { t } from "../i18n";
import {
  Listeners,
  isModifiedAgainst,
  isRevisionMarker,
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

/** Débuts des blocs de premier niveau, si l'analyse syntaxique aboutit vite. */
function topLevelBlockStarts(state: EditorState): number[] | null {
  // 50 ms max : sur un très gros fichier, on se contente de la position relative.
  const tree = ensureSyntaxTree(state, state.doc.length, 50);
  if (!tree) return null;
  const starts: number[] = [];
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    if (!NON_BLOCK_NODES.has(node.name)) starts.push(node.from);
  }
  return starts;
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
  ".cm-scroller": { fontFamily: "var(--ml-font-text)", lineHeight: "1.6" },
  ".cm-content": { padding: "24px 0", maxWidth: "860px", margin: "0 auto" },
  ".cm-line": { padding: "0 32px" },
  "&.cm-focused": { outline: "none" },
});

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
        highlightSpecialChars(),
        history(),
        drawSelection(),
        highlightActiveLine(),
        bracketMatching(),
        EditorView.lineWrapping,
        // `markdownLanguage` = CommonMark + extensions GFM (tableaux, barré, tâches...).
        markdown({ base: markdownLanguage }),
        syntaxHighlighting(markdownHighlight),
        baseTheme,
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.contentAttributes.of({ "aria-label": t.editor.rawLabel, spellcheck: "true" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changed();
        }),
      ],
    });

  const view = new EditorView({ state: makeState(""), parent: pane });

  const adapter: EditorAdapter = {
    mode: "raw",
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
    getCursorHint(): CursorHint {
      const { state } = view;
      const head = state.selection.main.head;
      const fraction = state.doc.length === 0 ? 0 : head / state.doc.length;
      const starts = topLevelBlockStarts(state);
      if (!starts) return { block: -1, fraction };
      let block = -1;
      for (const [i, start] of starts.entries()) {
        if (start <= head) block = i;
        else break;
      }
      return { block: Math.max(block, 0), fraction };
    },
    setCursorHint(hint) {
      const { state } = view;
      const starts = hint.block >= 0 ? topLevelBlockStarts(state) : null;
      let pos = starts?.[hint.block];
      if (pos === undefined) {
        const approx = Math.round(Math.min(Math.max(hint.fraction, 0), 1) * state.doc.length);
        pos = state.doc.lineAt(approx).from;
      }
      view.dispatch({
        selection: EditorSelection.cursor(pos),
        effects: EditorView.scrollIntoView(pos, { y: "center" }),
      });
    },
    setVisible(visible) {
      pane.hidden = !visible;
      // Masqué, CodeMirror n'a pas pu mesurer ses lignes : on le lui redemande.
      if (visible) view.requestMeasure();
    },
    focus() {
      view.focus();
    },
    destroy() {
      view.destroy();
      pane.remove();
    },
  };
  return adapter;
}
