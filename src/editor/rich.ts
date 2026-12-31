/**
 * Mode formaté : Milkdown (`@milkdown/kit`, basé sur ProseMirror), presets
 * CommonMark + GFM.
 *
 * Ce module n'est JAMAIS importé statiquement : `main.ts` le charge par
 * `import()` au premier passage en mode formaté. Vite en fait donc un fichier
 * séparé, absent du paquet initial (vérifié par `scripts/check-bundle.mjs`).
 *
 * Fidélité : tant que l'utilisateur n'a rien modifié, `getMarkdown()` renvoie la
 * source reçue, à l'octet près. Le document n'est sérialisé (avec les
 * normalisations décrites dans `tests/fixtures/README.md`) qu'après une édition.
 */
import {
  Editor,
  defaultValueCtx,
  editorViewCtx,
  editorViewOptionsCtx,
  parserCtx,
  remarkStringifyOptionsCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import {
  codeBlockSchema,
  commonmark,
  remarkPreserveEmptyLinePlugin,
} from "@milkdown/kit/preset/commonmark";
import { gfm, tableRowSchema, tableSchema, taskCheckboxPlugin } from "@milkdown/kit/preset/gfm";
import { history } from "@milkdown/kit/plugin/history";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { $prose, $remark } from "@milkdown/kit/utils";
import {
  EditorState,
  Plugin,
  PluginKey,
  Selection,
  TextSelection,
} from "@milkdown/kit/prose/state";
import type { Node } from "@milkdown/kit/prose/model";
import type { EditorView } from "@milkdown/kit/prose/view";
import { t } from "../i18n";
import { BlockSignature, isWordStart } from "./cursor";
import { RICH_COMMANDS, richActiveState, runRichCommand } from "./rich-commands";
import {
  Listeners,
  isModifiedAgainst,
  isRevisionMarker,
  type CursorHint,
  type EditorAdapter,
  type EditorSnapshot,
  type ImageSource,
  type RevisionMarker,
} from "./types";
import { dropEmptyLines, dropEmptyParagraphs } from "./empty-lines";
import { createRichSearch, searchPlugin } from "./rich-search";
import { mathEditing, mathSyntax } from "./rich-math";
import { withDollarEscapeRules } from "./math-markdown";
import { codeBlockWithMeta, codeHighlight } from "./rich-code";
import { imageView } from "./rich-image";
import { mermaidEditing } from "./rich-mermaid";
import { codeBlockActive, copyCodeAtSelection, registerCopyFeedback } from "./rich-copy";
import { tableKeys, tableRowWithPlaceholder, tableWithPlaceholder } from "./rich-table";
import "@milkdown/kit/prose/view/style/prosemirror.css";
import "@milkdown/kit/prose/tables/style/tables.css";
import "@milkdown/kit/prose/gapcursor/style/gapcursor.css";
import "./rich.css";

/**
 * Attributs calculés automatiquement par des plugins Milkdown après le
 * chargement (pas par l'utilisateur) et jamais écrits dans le Markdown : on les
 * ignore pour décider si deux documents ont le même contenu.
 * - `id` des titres : ancre générée à partir du texte (plugin « heading id »).
 */
const DERIVED_ATTRS: Readonly<Record<string, readonly string[]>> = {
  heading: ["id"],
};

/** Égalité de contenu entre deux documents ProseMirror, sans les attributs dérivés. */
export function sameContent(a: Node, b: Node): boolean {
  if (a === b) return true;
  if (a.type !== b.type || a.childCount !== b.childCount) return false;
  if (a.isText) return a.text === b.text && a.sameMarkup(b);
  const ignored = DERIVED_ATTRS[a.type.name] ?? [];
  for (const key of new Set([...Object.keys(a.attrs), ...Object.keys(b.attrs)])) {
    if (ignored.includes(key)) continue;
    if (JSON.stringify(a.attrs[key]) !== JSON.stringify(b.attrs[key])) return false;
  }
  if (a.marks.length !== b.marks.length || !a.marks.every((m, i) => m.eq(b.marks[i] ?? m))) {
    return false;
  }
  for (let i = 0; i < a.childCount; i++) {
    if (!sameContent(a.child(i), b.child(i))) return false;
  }
  return true;
}

/**
 * Lettres et chiffres visibles d'un bloc de premier niveau commençant à `start`
 * (position du bloc dans le document), jusqu'à `limit`. Les nœuds sans texte
 * (images, HTML brut, renvois de notes) ne comptent pas, comme en mode brut.
 */
function richSignature(block: Node, start: number, limit = Infinity): BlockSignature {
  const signature = new BlockSignature();
  block.descendants((node, offset) => {
    const at = start + 1 + offset;
    if (at >= limit) return false;
    if (node.isText) signature.push(node.text ?? "", at, limit);
    return true;
  });
  return signature;
}

/** Une transaction est-elle une modification réelle (et non une normalisation automatique) ? */
const editKey = new PluginKey<number>("MARKLITE_EDIT_COUNTER");

/**
 * Compte les modifications réelles. Les plugins Milkdown qui normalisent le
 * document après coup (identifiants de titres, numéros de liste) marquent leurs
 * transactions `addToHistory: false` : elles ne sont pas comptées.
 */
function editCounter(onEdit: () => void, onSelection: () => void) {
  return $prose(
    () =>
      new Plugin<number>({
        key: editKey,
        state: {
          init: () => 0,
          apply: (tr, count) =>
            tr.docChanged && tr.getMeta("addToHistory") !== false ? count + 1 : count,
        },
        view: () => ({
          update: (view: EditorView, prev: EditorState) => {
            if (editKey.getState(view.state) !== editKey.getState(prev)) onEdit();
            // Sélection ou contenu changé : l'état actif de la barre d'outils est à recalculer.
            if (view.state.selection !== prev.selection || view.state.doc !== prev.doc) {
              onSelection();
            }
          },
        }),
      }),
  );
}

export interface RichEditorOptions {
  /**
   * Donne accès à la vue ProseMirror une fois créée. Utilisé par les tests pour
   * simuler des éditions ; la barre d'outils (phase 3) s'appuiera dessus.
   */
  onView?: (view: EditorView) => void;
  /**
   * 5.5 : source des images locales du document affiché (commande Rust
   * `read_image` via le cache du document). Absente : les images locales sont
   * remplacées par un cadre.
   */
  images?: ImageSource;
  /**
   * 0.6.0 (étape 2) : la copie d'un bloc de code a échoué (presse-papiers absent ou
   * refusé). `reason` ne contient jamais le texte copié. Absent : rien n'est affiché.
   */
  onCopyFailed?: (reason: string) => void;
}

/** Curseur (ou sélection) dans un titre ou une cellule de tableau. */
export function hardBreakForbidden(state: EditorState): boolean {
  const { $from, $to } = state.selection;
  for (const $pos of [$from, $to]) {
    for (let depth = $pos.depth; depth > 0; depth--) {
      const name = $pos.node(depth).type.name;
      if (name === "heading" || name === "table_cell" || name === "table_header") return true;
    }
  }
  return false;
}

/**
 * Preset CommonMark de Milkdown SANS `remarkPreserveEmptyLinePlugin` (F1).
 *
 * Ce module (preset-commonmark 7.25) écrit chaque paragraphe vide (Entrée deux
 * fois) sous la forme d'une ligne `<br />`, et relit ces lignes comme des
 * paragraphes vides : du HTML dans le fichier, puis l'avertissement « HTML brut »
 * à chaque passage en mode formaté. Décision : comportement Markdown standard.
 *
 * Méthode : `commonmark` est un tableau aplati de greffons ; `$remark` renvoie la
 * paire `[options, plugin]`, toutes deux présentes dans ce tableau. On retire les
 * deux. Sans son contexte d'options, `preservesEmptyLine(ctx)` est faux et le
 * paragraphe vide est sérialisé comme un paragraphe sans contenu, que
 * `dropEmptyParagraphs` retire avant la sérialisation.
 */
const markliteCommonmark = commonmark
  .filter(
    (plugin) =>
      plugin !== remarkPreserveEmptyLinePlugin.plugin &&
      plugin !== remarkPreserveEmptyLinePlugin.options,
  )
  // Phase 5 : bloc de code qui garde son info complète (`rich-code.ts`), à la
  // même place dans le schéma.
  .map((plugin) =>
    plugin === codeBlockSchema.ctx
      ? codeBlockWithMeta.ctx
      : plugin === codeBlockSchema.node
        ? codeBlockWithMeta.node
        : plugin,
  );

/**
 * Phase 5 (5.4) : tableau d'en-tête seul gardé tel quel (ligne d'attente, voir
 * `rich-table.ts`), schémas remplacés à la même place dans le preset GFM.
 */
const markliteGfm = gfm.map((plugin) => {
  if (plugin === tableSchema.ctx) return tableWithPlaceholder.ctx;
  if (plugin === tableSchema.node) return tableWithPlaceholder.node;
  if (plugin === tableRowSchema.ctx) return tableRowWithPlaceholder.ctx;
  if (plugin === tableRowSchema.node) return tableRowWithPlaceholder.node;
  return plugin;
});

/**
 * Transformation remark appliquée à l'analyse : supprime les lignes `<br />`
 * seules. Les paragraphes vides sont retirés avant la sérialisation par
 * `dropEmptyParagraphs` (voir `empty-lines.ts`).
 */
const markliteDropEmptyLines = $remark("marklite-drop-empty-lines", () => () => dropEmptyLines);

export async function createRichEditor(
  parent: HTMLElement,
  options: RichEditorOptions = {},
): Promise<EditorAdapter> {
  const pane = document.createElement("div");
  pane.className = "ml-pane ml-pane--rich";
  parent.append(pane);

  const listeners = new Listeners();
  const selectionListeners = new Listeners();
  let revision = 0;
  let replacing = false;
  let saved: RevisionMarker = { markdown: "", revision: 0 };
  /** Source reçue par `setMarkdown` et document correspondant, une fois stabilisé. */
  let source: { markdown: string; doc: Node } | null = null;
  /** Caches : dernière sérialisation, et dernier Markdown analysé pour `matches`. */
  let serialized: { doc: Node; markdown: string } | null = null;
  let parsed: { markdown: string; doc: Node } | null = null;

  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, pane);
      ctx.set(defaultValueCtx, "");
      ctx.update(editorViewOptionsCtx, (prev) => ({
        ...prev,
        attributes: { class: "ml-rich", "aria-label": t.editor.richLabel, spellcheck: "true" },
      }));
      // Nouvelles listes à puces écrites avec `-` (défaut de remark : `*`). Une
      // liste lue dans le fichier garde son propre marqueur (Milkdown le retient).
      ctx.update(remarkStringifyOptionsCtx, (prev) => {
        const options = { ...prev, bullet: "-" as const };
        return withDollarEscapeRules(options);
      });
    })
    .use(markliteCommonmark)
    .use(markliteDropEmptyLines)
    // 5.4 : avant le clavier de Milkdown (Tab dans la dernière cellule).
    .use(tableKeys)
    .use(markliteGfm)
    // Phase 5 : formules (KaTeX à la demande) et coloration du code (à la demande).
    .use(mathEditing)
    .use(codeHighlight)
    .use(mermaidEditing)
    // 0.6.0 (étape 2) : bouton « Copier » visible dans le bloc du curseur.
    .use(codeBlockActive)
    .use(imageView(options.images))
    // Cases à cocher cliquables pour les listes de tâches (hors du preset gfm par défaut).
    .use(taskCheckboxPlugin)
    // Collage : le texte brut collé est interprété comme du Markdown (sinon il
    // devient du texte ordinaire, échappé à l'enregistrement : `\# Titre`).
    // Dans un bloc de code, il reste littéral. Le HTML collé est filtré par le
    // schéma ProseMirror : seuls les éléments connus sont gardés.
    .use(clipboard)
    .use(history)
    .use($prose(() => searchPlugin))
    .use(
      editCounter(
        () => {
          if (replacing) return;
          revision++;
          listeners.emit();
        },
        () => {
          selectionListeners.emit();
        },
      ),
    )
    .create();

  const view = editor.action((ctx) => ctx.get(editorViewCtx));
  const parse = (markdown: string): Node => editor.action((ctx) => ctx.get(parserCtx)(markdown));
  const serialize = (doc: Node): string =>
    editor.action((ctx) => ctx.get(serializerCtx)(dropEmptyParagraphs(doc)));
  options.onView?.(view);

  // 0.6.0 (étape 2) : « Copié » annoncé poliment (le texte du bouton change aussi,
  // mais un changement de texte n'est pas toujours lu). Zone hors de l'éditeur.
  const live = document.createElement("div");
  live.className = "ml-sr-only";
  live.setAttribute("aria-live", "polite");
  live.setAttribute("role", "status");
  pane.append(live);
  registerCopyFeedback(view, {
    announce: (message) => {
      // Vidée puis remplie : deux copies de suite sont annoncées deux fois.
      live.textContent = "";
      setTimeout(() => {
        live.textContent = message;
      }, 50);
    },
    failed: (reason) => {
      options.onCopyFailed?.(reason);
    },
  });

  // F2 : Maj+Entrée (saut de ligne « \\ ») n'a pas d'équivalent Markdown dans un
  // titre ni dans une cellule de tableau. Milkdown changeait le titre en titre
  // souligné (« Titre\\ » puis « ===== »), et perdait le saut dans une cellule.
  // On ne fait rien (ni action, ni erreur). Écouteur en phase de capture sur le
  // conteneur : il passe avant le raccourci de Milkdown, posé sur l'éditeur.
  pane.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter" || !event.shiftKey || event.ctrlKey || event.metaKey) return;
      if (!hardBreakForbidden(view.state)) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true },
  );

  // Un clic sur un lien ne doit jamais faire naviguer la fenêtre de l'application.
  pane.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
  });

  const unchangedSinceSource = (): boolean => source !== null && view.state.doc.eq(source.doc);

  const setMarkdown = (markdown: string, resetHistory: boolean): void => {
    const doc = parse(markdown);
    replacing = true;
    try {
      if (resetHistory) {
        // Nouvel état = historique d'annulation vide. Les plugins de
        // normalisation (identifiants de titres) s'exécutent ici, de façon synchrone.
        view.updateState(
          EditorState.create({ schema: view.state.schema, doc, plugins: view.state.plugins }),
        );
      } else {
        view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content));
      }
    } finally {
      replacing = false;
    }
    // Document stabilisé (après normalisation) : c'est lui qui représente « la source ».
    source = { markdown, doc: view.state.doc };
    revision++;
    listeners.emit();
  };

  const getMarkdown = (): string => {
    if (source !== null && unchangedSinceSource()) return source.markdown;
    const doc = view.state.doc;
    if (serialized?.doc !== doc) serialized = { doc, markdown: serialize(doc) };
    return serialized.markdown;
  };

  const adapter: EditorAdapter = {
    mode: "rich",
    search: createRichSearch(view),
    get revision() {
      return revision;
    },
    getMarkdown,
    setMarkdown(markdown, { resetHistory }) {
      setMarkdown(markdown, resetHistory);
    },
    matches(markdown) {
      // Appelé à chaque frappe (état « modifié ») : on compare d'abord aux
      // documents déjà en mémoire (O(n), quelques ms), et on n'analyse le
      // Markdown (coûteux : ~1 s pour 100 Ko) que s'il est inconnu, une seule fois.
      const doc = view.state.doc;
      if (source?.markdown === markdown) return sameContent(doc, source.doc);
      if (serialized?.markdown === markdown) return sameContent(doc, serialized.doc);
      if (parsed?.markdown !== markdown) parsed = { markdown, doc: parse(markdown) };
      return sameContent(doc, parsed.doc);
    },
    snapshot(): EditorSnapshot {
      const markdown = getMarkdown();
      const marker: RevisionMarker = { markdown, revision };
      return { content: markdown, marker };
    },
    load(content) {
      setMarkdown(content, true);
      saved = { markdown: content, revision };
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
    commands: RICH_COMMANDS,
    execute(command) {
      return runRichCommand(view, (fn) => editor.action(fn), command);
    },
    getActiveState() {
      return richActiveState(view.state);
    },
    copyCodeBlock() {
      return copyCodeAtSelection(view);
    },
    onSelectionChange(listener) {
      return selectionListeners.add(listener);
    },
    statsText(): string {
      const { doc } = view.state;
      return doc.textBetween(0, doc.content.size, "\n", "\n");
    },
    // Pas de lignes au sens du fichier en mode formaté : la barre d'état n'affiche
    // pas de position (une position de paragraphe ne correspondrait pas au fichier).
    cursorPosition: () => null,
    getCursorHint(): CursorHint {
      const { selection, doc } = view.state;
      const size = Math.max(doc.content.size, 1);
      const fraction = selection.from / size;
      if (doc.childCount === 0) return { block: -1, fraction };
      const block = selection.$from.index(0);
      const start = selection.$from.before(1);
      const node = doc.child(block);
      // Texte visible du début du bloc jusqu'au curseur (seulement ce bloc).
      const at = selection.from;
      const atWordStart = isWordStart(
        doc.textBetween(Math.max(at - 1, 0), at, "\n", "\n"),
        doc.textBetween(at, Math.min(at + 1, doc.content.size), "\n", "\n"),
      );
      const inline = richSignature(node, start, at).anchor(atWordStart);
      return { block, fraction, inline };
    },
    setCursorHint(hint) {
      const { doc } = view.state;
      let pos: number;
      if (hint.block >= 0 && hint.block < doc.childCount) {
        let start = 0;
        for (let i = 0; i < hint.block; i++) start += doc.child(i).nodeSize;
        const node = doc.child(hint.block);
        // Dans le bloc : position de l'ancre, sinon repli sur le début du bloc.
        const inBlock = hint.inline ? richSignature(node, start).resolve(hint.inline) : null;
        pos = inBlock ?? start + 1;
      } else {
        pos = Math.round(Math.min(Math.max(hint.fraction, 0), 1) * doc.content.size);
      }
      const selection = Selection.near(doc.resolve(Math.min(pos, doc.content.size)));
      view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
    },
    setVisible(visible) {
      pane.hidden = !visible;
    },
    focus() {
      view.focus();
    },
    placeCursorAt(x, y) {
      let found: { pos: number } | null;
      try {
        found = view.posAtCoords({ left: x, top: y });
      } catch {
        found = null; // point hors du texte, ou mise en page indisponible
      }
      if (!found) return false;
      view.dispatch(
        view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(found.pos))),
      );
      return true;
    },
    destroy() {
      void editor.destroy();
      pane.remove();
    },
  };
  return adapter;
}

/**
 * Ce que deviendrait ce Markdown après un passage par le mode formaté avec
 * édition (analyse puis sérialisation). Sert aux tests de normalisation du
 * corpus `tests/fixtures/` et à la mesure des performances.
 */
export async function richRoundTrip(markdown: string): Promise<string> {
  const host = document.createElement("div");
  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, host);
      ctx.update(remarkStringifyOptionsCtx, (prev) => {
        const options = { ...prev, bullet: "-" as const };
        return withDollarEscapeRules(options);
      });
    })
    .use(markliteCommonmark)
    .use(markliteDropEmptyLines)
    .use(markliteGfm)
    .use(mathSyntax)
    .create();
  try {
    return editor.action((ctx) =>
      ctx.get(serializerCtx)(dropEmptyParagraphs(ctx.get(parserCtx)(markdown))),
    );
  } finally {
    await editor.destroy();
  }
}
