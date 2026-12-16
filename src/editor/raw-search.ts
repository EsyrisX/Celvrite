/**
 * Rechercher / remplacer en mode brut (4.9), sur CodeMirror.
 *
 * Surlignage : décorations uniquement (StateField), jamais une modification du
 * document. Au plus `MAX_HIGHLIGHTS` correspondances surlignées.
 * Remplacer : une transaction ; tout remplacer : UNE transaction pour toutes les
 * correspondances (un seul Ctrl+Z).
 */
import { EditorSelection, StateEffect, StateField, type Extension } from "@codemirror/state";
import { isolateHistory } from "@codemirror/commands";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import {
  compileQuery,
  expandReplacement,
  findMatches,
  nextIndex,
  type Match,
  type SearchQuery,
} from "./find";
import type { EditorSearch, SearchStatus } from "./types";

export const MAX_HIGHLIGHTS = 1000;

const setHighlights = StateEffect.define<DecorationSet>();

const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setHighlights)) return effect.value;
    // Après une frappe, les surlignages suivent le texte (recalcul à la prochaine recherche).
    return tr.docChanged ? value.map(tr.changes) : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const matchMark = Decoration.mark({ class: "ml-search-match" });
const currentMark = Decoration.mark({ class: "ml-search-match ml-search-match--current" });

/** Extension à ajouter à l'état CodeMirror. */
export const rawSearchExtension: Extension = [
  highlightField,
  EditorView.baseTheme({
    ".ml-search-match": { backgroundColor: "rgba(255, 200, 0, 0.35)" },
    ".ml-search-match--current": { backgroundColor: "rgba(255, 140, 0, 0.6)" },
  }),
];

const EMPTY: SearchStatus = { total: 0, current: null, capped: false, error: null };

export function createRawSearch(view: EditorView): EditorSearch {
  /** Correspondances de la dernière recherche, valables pour ce document. */
  let cache: { key: string; doc: unknown; matches: readonly Match[]; capped: boolean } | null =
    null;

  const run = (
    query: SearchQuery,
  ): { matches: readonly Match[]; capped: boolean } | { error: string } => {
    const doc = view.state.doc;
    const key = JSON.stringify(query);
    if (cache?.key === key && cache.doc === doc) return cache;
    const compiled = compileQuery(query);
    if (!compiled.ok) return { error: compiled.error };
    const list = findMatches(doc.toString(), query, compiled.regexp);
    cache = { key, doc, ...list };
    return list;
  };

  const status = (
    matches: readonly Match[],
    capped: boolean,
    current: number | null,
  ): SearchStatus => ({ total: matches.length, current, capped, error: null });

  const draw = (matches: readonly Match[], current: number): void => {
    const marks = [];
    // Correspondances proches de la courante d'abord, puis les premières.
    const start = Math.max(
      0,
      Math.min(current - MAX_HIGHLIGHTS / 2, matches.length - MAX_HIGHLIGHTS),
    );
    for (let i = start; i < Math.min(matches.length, start + MAX_HIGHLIGHTS); i++) {
      const m = matches[i];
      if (m) marks.push((i === current ? currentMark : matchMark).range(m.from, m.to));
    }
    view.dispatch({ effects: setHighlights.of(Decoration.set(marks)) });
  };

  const currentIndex = (matches: readonly Match[]): number => {
    const { from, to } = view.state.selection.main;
    return matches.findIndex((m) => m.from === from && m.to === to);
  };

  return {
    regexSupported: true,

    highlight(query) {
      if (query === null || query.text === "") {
        cache = null;
        view.dispatch({ effects: setHighlights.of(Decoration.none) });
        return EMPTY;
      }
      const result = run(query);
      if ("error" in result) {
        view.dispatch({ effects: setHighlights.of(Decoration.none) });
        return { ...EMPTY, error: result.error };
      }
      const current = currentIndex(result.matches);
      draw(result.matches, current);
      return status(result.matches, result.capped, current >= 0 ? current + 1 : null);
    },

    find(query, direction) {
      const result = run(query);
      if ("error" in result) return { ...EMPTY, error: result.error };
      const { from, to } = view.state.selection.main;
      const index = nextIndex(result.matches, from, to, direction);
      const match = result.matches[index];
      if (!match) {
        draw(result.matches, -1);
        return status(result.matches, result.capped, null);
      }
      view.dispatch({
        selection: EditorSelection.single(match.from, match.to),
        scrollIntoView: true,
      });
      draw(result.matches, index);
      return status(result.matches, result.capped, index + 1);
    },

    replace(query, replacement) {
      const result = run(query);
      if ("error" in result) return { ...EMPTY, error: result.error };
      const index = currentIndex(result.matches);
      const match = result.matches[index];
      if (!match) return this.find(query, 1); // rien de sélectionné : on va au suivant
      const insert = expandReplacement(replacement, match, query.regex);
      view.dispatch({
        changes: { from: match.from, to: match.to, insert },
        selection: EditorSelection.cursor(match.from + insert.length),
        userEvent: "input.replace",
        annotations: isolateHistory.of("full"),
        scrollIntoView: true,
      });
      return this.find(query, 1);
    },

    replaceAll(query, replacement) {
      const compiled = compileQuery(query);
      if (!compiled.ok) return 0;
      // Toutes les correspondances (sans limite) : une seule transaction.
      const { matches } = findMatches(
        view.state.doc.toString(),
        query,
        compiled.regexp,
        Number.POSITIVE_INFINITY,
      );
      if (matches.length === 0) return 0;
      view.dispatch({
        changes: matches.map((m) => ({
          from: m.from,
          to: m.to,
          insert: expandReplacement(replacement, m, query.regex),
        })),
        userEvent: "input.replace",
        annotations: isolateHistory.of("full"),
      });
      cache = null;
      view.dispatch({ effects: setHighlights.of(Decoration.none) });
      return matches.length;
    },
  };
}
