/**
 * Coloration des blocs de code en mode formaté (phase 5, 5.1).
 *
 * - lowlight (grammaires highlight.js) produit un ARBRE de jetons, jamais du HTML :
 *   la coloration est faite par des décorations ProseMirror (classes CSS sur des
 *   plages de texte). Aucun `innerHTML`, rien qui puisse exécuter un script, et le
 *   document n'est jamais modifié (pas de transaction sur le contenu).
 * - Chargé à la demande : lowlight au premier bloc dont le langage est connu, et
 *   chaque grammaire seulement si un bloc du document l'utilise
 *   (`code-languages.ts`). Le temps du chargement, le bloc s'affiche sans couleurs ;
 *   la saisie n'attend jamais.
 * - Les jetons d'un bloc sont mis en cache par nœud (les nœuds ProseMirror sont
 *   immuables) : une frappe ne recolore que le bloc modifié.
 * - Le mode brut (CodeMirror) n'est pas concerné.
 */
import { $prose } from "@milkdown/kit/utils";
import { codeBlockSchema } from "@milkdown/kit/preset/commonmark";
import type { Node } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet, type EditorView } from "@milkdown/kit/prose/view";
import type { ElementContent, Root as HastRoot } from "hast";
import { LANGUAGE_LOADERS, languageId } from "./code-languages";

/**
 * Bloc de code qui garde TOUTE son info (` ```json title="a.json" `) : Milkdown
 * ne gardait que le langage, le reste était perdu après une édition. Remplace
 * `codeBlockSchema` à la même place dans le preset (voir `rich.ts`).
 */
export const codeBlockWithMeta = codeBlockSchema.extendSchema((previous) => (ctx) => {
  const base = previous(ctx);
  return {
    ...base,
    attrs: { ...base.attrs, meta: { default: null } },
    parseMarkdown: {
      match: base.parseMarkdown.match,
      runner: (state, node, type) => {
        const md = node as { lang?: string | null; meta?: string | null; value?: string };
        state.openNode(type, { language: md.lang ?? "", meta: md.meta ?? null });
        if (md.value) state.addText(md.value);
        state.closeNode();
      },
    },
    toMarkdown: {
      match: base.toMarkdown.match,
      runner: (state, node) => {
        state.addNode("code", undefined, node.content.firstChild?.text ?? "", {
          lang: node.attrs.language as string,
          meta: node.attrs.meta as string | null,
        });
      },
    },
  };
});

type Lowlight = ReturnType<(typeof import("./lowlight-core"))["createLowlight"]>;

/** Plage colorée d'un bloc : début, fin (dans le texte du bloc) et classes. */
type Span = readonly [from: number, to: number, className: string];

let lowlight: Lowlight | null = null;
let lowlightLoad: Promise<Lowlight> | null = null;
const loaded = new Set<string>();
const loading = new Map<string, Promise<void>>();
/** Grammaires demandées (tests : vérifier que seules les utiles le sont). */
export const requestedLanguages = new Set<string>();

/** Charge (une fois) lowlight et la grammaire `id`. */
export function ensureLanguage(id: string): Promise<void> {
  const existing = loading.get(id);
  if (existing) return existing;
  const loader = LANGUAGE_LOADERS[id];
  if (!loader) return Promise.resolve();
  requestedLanguages.add(id);
  lowlightLoad ??= import("./lowlight-core").then(({ createLowlight }) => {
    lowlight = createLowlight();
    return lowlight;
  });
  const promise = Promise.all([lowlightLoad, loader()]).then(([core, grammar]) => {
    core.register(id, grammar.default);
    loaded.add(id);
  });
  loading.set(id, promise);
  return promise;
}

/** Jetons d'un code : plages de texte et classes `hljs-*` (aucun HTML). */
export function highlightSpans(core: Lowlight, id: string, code: string): Span[] {
  const tree: HastRoot = core.highlight(id, code);
  const spans: Span[] = [];
  let offset = 0;
  const walk = (nodes: readonly ElementContent[], classes: readonly string[]): void => {
    for (const node of nodes) {
      if (node.type === "text") {
        const end = offset + node.value.length;
        if (classes.length > 0 && end > offset) spans.push([offset, end, classes.join(" ")]);
        offset = end;
      } else if (node.type === "element") {
        const own = node.properties.className;
        const names = Array.isArray(own) ? own.map(String) : [];
        walk(node.children, names.length > 0 ? [...classes, ...names] : classes);
      }
    }
  };
  walk(tree.children as ElementContent[], []);
  return spans;
}

const cache = new WeakMap<Node, { id: string; spans: Span[] }>();

function spansOf(node: Node, id: string): Span[] {
  const hit = cache.get(node);
  if (hit?.id === id) return hit.spans;
  if (!lowlight) return [];
  const spans = highlightSpans(lowlight, id, node.textContent);
  cache.set(node, { id, spans });
  return spans;
}

export const codeHighlightKey = new PluginKey<DecorationSet>("marklite-code-highlight");
const views = new Set<EditorView>();

function decorate(doc: Node): DecorationSet {
  const decorations: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "code_block") return true;
    const id = languageId(node.attrs.language as string | null);
    if (id === null) return false;
    if (!loaded.has(id)) {
      // Pas encore chargée : le bloc reste sans couleurs, on redessine après
      // (une seule fois par grammaire).
      if (!loading.has(id)) {
        void ensureLanguage(id).then(() => {
          for (const view of views)
            view.dispatch(view.state.tr.setMeta(codeHighlightKey, "loaded"));
        });
      }
      return false;
    }
    for (const [from, to, className] of spansOf(node, id)) {
      decorations.push(Decoration.inline(pos + 1 + from, pos + 1 + to, { class: className }));
    }
    return false;
  });
  return DecorationSet.create(doc, decorations);
}

/**
 * Greffon de coloration. La transaction « grammaire chargée » ne touche pas au
 * document (`setMeta` seul) : elle n'est ni une édition, ni dans l'historique.
 */
export const codeHighlight = $prose(
  () =>
    new Plugin<DecorationSet>({
      key: codeHighlightKey,
      state: {
        init: (_config, state) => decorate(state.doc),
        apply: (tr, previous) =>
          tr.docChanged || tr.getMeta(codeHighlightKey) !== undefined ? decorate(tr.doc) : previous,
      },
      props: {
        decorations: (state) => codeHighlightKey.getState(state),
      },
      view: (view) => {
        views.add(view);
        return {
          destroy: () => {
            views.delete(view);
          },
        };
      },
    }),
);
