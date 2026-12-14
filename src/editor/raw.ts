/**
 * Mode brut : CodeMirror 6 avec la grammaire Markdown (GFM).
 *
 * CodeMirror ne rend dans le DOM que les lignes visibles (« viewport ») et
 * stocke le texte dans un arbre de blocs : c'est ce qui permet d'éditer des
 * fichiers de plusieurs Mo sans ralentissement.
 */
import { EditorState, Text, type Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightSpecialChars,
  keymap,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { HighlightStyle, bracketMatching, syntaxHighlighting } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { tags } from "@lezer/highlight";
import type { EditorAdapter, EditorSnapshot } from "./types";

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
  /** Raccourcis supplémentaires, prioritaires sur ceux de CodeMirror. */
  extraExtensions?: Extension[];
}

export function createRawEditor(
  parent: HTMLElement,
  options: RawEditorOptions = {},
): EditorAdapter {
  let savedDoc: Text = Text.empty;
  let lastModified = false;
  let onModified: (modified: boolean) => void = () => undefined;

  const notifyIfChanged = (doc: Text): void => {
    const modified = isModified(doc, savedDoc);
    if (modified !== lastModified) {
      lastModified = modified;
      onModified(modified);
    }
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
        EditorView.contentAttributes.of({ "aria-label": "Éditeur Markdown", spellcheck: "true" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) notifyIfChanged(update.state.doc);
        }),
      ],
    });

  const view = new EditorView({ state: makeState(""), parent });

  return {
    snapshot(): EditorSnapshot {
      const doc = view.state.doc;
      return { content: doc.toString(), marker: doc };
    },
    load(content) {
      // Un nouvel EditorState repart avec un historique d'annulation vide :
      // Ctrl+Z ne doit pas faire revenir au fichier précédent.
      view.setState(makeState(content));
      savedDoc = view.state.doc;
      notifyIfChanged(savedDoc);
    },
    markSaved(marker) {
      if (marker instanceof Text) {
        savedDoc = marker;
        notifyIfChanged(view.state.doc);
      }
    },
    onModifiedChange(callback) {
      onModified = callback;
    },
    focus() {
      view.focus();
    },
    destroy() {
      view.destroy();
    },
  };
}
