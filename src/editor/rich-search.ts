/**
 * Rechercher / remplacer en mode formaté (4.10), sur ProseMirror.
 *
 * - Sans expression régulière (cahier des charges : « regex en mode brut »).
 * - On cherche dans le texte de chaque bloc de texte (paragraphe, titre,
 *   cellule, bloc de code) : pas de correspondance à cheval sur deux blocs.
 *   Un nœud en ligne qui n'est pas du texte (image, saut de ligne) compte pour
 *   un caractère « ￼ », ce qui garde les positions exactes.
 * - Surlignage : décorations d'un greffon (`searchPlugin`), jamais une
 *   modification du document : rechercher puis basculer et enregistrer sans
 *   remplacer laisse le fichier identique à l'octet près.
 * - Remplacer est une édition ordinaire (sérialisation et normalisations
 *   habituelles) ; tout remplacer : une seule transaction (un seul Ctrl+Z).
 */
import type { Node } from "@milkdown/kit/prose/model";
import {
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
  type Transaction,
} from "@milkdown/kit/prose/state";
import { closeHistory } from "@milkdown/kit/prose/history";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import {
  compileQuery,
  findMatches,
  MAX_COUNT,
  nextIndex,
  type Match,
  type SearchQuery,
} from "./find";
import type { EditorSearch, SearchStatus } from "./types";

export const MAX_HIGHLIGHTS = 1000;

const searchKey = new PluginKey<DecorationSet>("marklite-search");

/** Greffon des surlignages (ajouté à Milkdown par `rich.ts`). */
export const searchPlugin = new Plugin<DecorationSet>({
  key: searchKey,
  state: {
    init: () => DecorationSet.empty,
    apply(tr, set) {
      const next = tr.getMeta(searchKey) as DecorationSet | undefined;
      if (next) return next;
      return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
    },
  },
  props: {
    decorations: (state) => searchKey.getState(state),
  },
});

const EMPTY: SearchStatus = { total: 0, current: null, capped: false, error: null };

/** Requête sans regex : le mode formaté ne les prend pas en charge. */
const literal = (query: SearchQuery): SearchQuery => ({ ...query, regex: false });

/** Correspondances dans le texte de chaque bloc, positions du document. */
export function richMatches(doc: Node, query: SearchQuery, limit = MAX_COUNT) {
  const q = literal(query);
  const compiled = compileQuery(q);
  const matches: Match[] = [];
  let capped = false;
  if (!compiled.ok || q.text === "") return { matches, capped };
  doc.descendants((node, pos) => {
    if (capped) return false;
    if (!node.isTextblock) return true;
    let text = "";
    node.forEach((child) => {
      text += child.isText ? (child.text ?? "") : "￼";
    });
    const list = findMatches(text, q, compiled.regexp, limit - matches.length, pos + 1);
    matches.push(...list.matches);
    if (list.capped) capped = true;
    return false;
  });
  return { matches, capped };
}

/**
 * Remplace [from, to] par `text` avec la mise en forme du premier caractère
 * remplacé (gras, lien...). `insertText` de ProseMirror perdrait un lien dont la
 * correspondance touche la fin (marque non « inclusive »).
 */
function replaceRange(tr: Transaction, from: number, to: number, text: string): void {
  if (text === "") {
    tr.delete(from, to);
    return;
  }
  const marks = tr.doc.nodeAt(from)?.marks ?? [];
  tr.replaceWith(from, to, tr.doc.type.schema.text(text, marks));
}

export function createRichSearch(view: EditorView): EditorSearch {
  const draw = (state: EditorState, matches: readonly Match[], current: number): void => {
    const start = Math.max(
      0,
      Math.min(current - MAX_HIGHLIGHTS / 2, matches.length - MAX_HIGHLIGHTS),
    );
    const decorations = [];
    for (let i = start; i < Math.min(matches.length, start + MAX_HIGHLIGHTS); i++) {
      const m = matches[i];
      if (!m) continue;
      decorations.push(
        Decoration.inline(m.from, m.to, {
          class: i === current ? "ml-search-match ml-search-match--current" : "ml-search-match",
        }),
      );
    }
    // Métadonnée seulement : aucune étape, le document ne change pas.
    view.dispatch(state.tr.setMeta(searchKey, DecorationSet.create(state.doc, decorations)));
  };

  const clear = (): void => {
    view.dispatch(view.state.tr.setMeta(searchKey, DecorationSet.empty));
  };

  const currentIndex = (matches: readonly Match[]): number => {
    const { from, to } = view.state.selection;
    return matches.findIndex((m) => m.from === from && m.to === to);
  };

  const status = (
    list: { matches: readonly Match[]; capped: boolean },
    current: number,
  ): SearchStatus => ({
    total: list.matches.length,
    current: current >= 0 ? current + 1 : null,
    capped: list.capped,
    error: null,
  });

  const search: EditorSearch = {
    regexSupported: false,

    highlight(query) {
      if (query === null || query.text === "") {
        clear();
        return EMPTY;
      }
      const list = richMatches(view.state.doc, query);
      const current = currentIndex(list.matches);
      draw(view.state, list.matches, current);
      return status(list, current);
    },

    find(query, direction) {
      const list = richMatches(view.state.doc, query);
      const { from, to } = view.state.selection;
      const index = nextIndex(list.matches, from, to, direction);
      const match = list.matches[index];
      if (match) {
        view.dispatch(
          view.state.tr
            .setSelection(TextSelection.create(view.state.doc, match.from, match.to))
            .scrollIntoView(),
        );
      }
      draw(view.state, list.matches, match ? index : -1);
      return status(list, match ? index : -1);
    },

    replace(query, replacement) {
      const list = richMatches(view.state.doc, query);
      const match = list.matches[currentIndex(list.matches)];
      if (!match) return search.find(query, 1);
      const tr = closeHistory(view.state.tr);
      replaceRange(tr, match.from, match.to, replacement);
      tr.setSelection(TextSelection.create(tr.doc, match.from + replacement.length));
      view.dispatch(closeHistory(tr.scrollIntoView()));
      return search.find(query, 1);
    },

    replaceAll(query, replacement) {
      const { matches } = richMatches(view.state.doc, query, Number.POSITIVE_INFINITY);
      if (matches.length === 0) return 0;
      const tr = closeHistory(view.state.tr);
      // De la fin vers le début : les positions des correspondances restantes ne bougent pas.
      for (let i = matches.length - 1; i >= 0; i--) {
        const m = matches[i];
        if (m) replaceRange(tr, m.from, m.to, replacement);
      }
      tr.setMeta(searchKey, DecorationSet.empty);
      view.dispatch(closeHistory(tr));
      return matches.length;
    },
  };
  return search;
}
