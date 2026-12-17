/**
 * Commandes d'édition du mode formaté (Milkdown / ProseMirror).
 *
 * Importé uniquement par `rich.ts`, donc chargé à la demande avec Milkdown.
 *
 * Les commandes s'appuient sur celles des presets de Milkdown (CommonMark, GFM,
 * historique), qui gèrent déjà la bascule (retirer le gras, sortir d'une liste...).
 * Chaque exécution est encadrée par `closeHistory` : l'historique de ProseMirror
 * regroupe sinon les transactions rapprochées (moins de 500 ms) en un seul pas
 * d'annulation ; ainsi une commande = un Ctrl+Z, jamais fusionnée avec la frappe.
 */
import type { Ctx } from "@milkdown/kit/ctx";
import {
  createCodeBlockCommand,
  insertHrCommand,
  toggleBlockquoteCommand,
  toggleBulletListCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleOrderedListCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInHeadingCommand,
} from "@milkdown/kit/preset/commonmark";
import {
  addRowAfterCommand,
  toggleStrikethroughCommand,
  toggleTaskListCommand,
} from "@milkdown/kit/preset/gfm";
import {
  TableMap,
  addColumn,
  deleteColumn,
  deleteRow,
  isInTable,
  selectedRect,
} from "@milkdown/kit/prose/tables";
import { redoCommand, undoCommand } from "@milkdown/kit/plugin/history";
import { callCommand } from "@milkdown/kit/utils";
import { closeHistory, redoDepth, undoDepth } from "@milkdown/kit/prose/history";
import type { MarkType, Node } from "@milkdown/kit/prose/model";
import { NodeSelection, TextSelection } from "@milkdown/kit/prose/state";
import type { EditorState, Transaction } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import type { ActiveState, CommandId, EditCommand, HeadingLevel, ToggleId } from "./types";
import { insertMath } from "./rich-math";
import { isMermaidBlock, openDiagramEditor } from "./rich-mermaid";

/**
 * Commandes implémentées en mode formaté. `math` y est depuis la phase 5 (5.2) :
 * les formules ont leurs propres nœuds (`rich-math.ts`) et ne sont plus écrites
 * `\$` (dollar échappé).
 */
export const RICH_COMMANDS: ReadonlySet<CommandId> = new Set<CommandId>([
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
  "tableAddRow",
  "tableAddColumn",
  "tableDeleteRow",
  "tableDeleteColumn",
  "mermaid",
  "math",
]);

/** Marques du schéma Milkdown -> mises en forme de la barre. */
const MARKS: Readonly<Record<string, ToggleId>> = {
  strong: "bold",
  emphasis: "italic",
  strike_through: "strikethrough",
  inlineCode: "inlineCode",
  link: "link",
};

/**
 * État actif au curseur. Local : marques au curseur (ou dans la sélection) et
 * nœuds ancêtres du curseur, sans parcourir le document.
 */
export function richActiveState(state: EditorState): ActiveState {
  const { selection, schema } = state;
  const { $from, from, to, empty } = selection;
  const active = new Set<ToggleId>();

  if (empty) {
    for (const mark of state.storedMarks ?? $from.marks()) {
      const toggle = MARKS[mark.type.name];
      if (toggle) active.add(toggle);
    }
  } else {
    for (const [name, toggle] of Object.entries(MARKS)) {
      const type = schema.marks[name];
      if (type && state.doc.rangeHasMark(from, to, type)) active.add(toggle);
    }
  }

  let headingLevel: HeadingLevel | 0 = 0;
  let listSeen = false;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    switch (node.type.name) {
      case "heading": {
        const level = Number(node.attrs.level);
        if (!headingLevel && level >= 1 && level <= 6) headingLevel = level as HeadingLevel;
        break;
      }
      case "code_block":
        active.add("codeBlock");
        break;
      case "blockquote":
        active.add("blockquote");
        break;
      case "list_item": {
        // Seule la liste la plus proche du curseur compte.
        if (listSeen) break;
        listSeen = true;
        const list = $from.node(depth - 1).type.name;
        if (node.attrs.checked != null) active.add("taskList");
        else if (list === "bullet_list") active.add("bulletList");
        else if (list === "ordered_list") active.add("orderedList");
        break;
      }
      default:
        break;
    }
  }

  return {
    active,
    headingLevel,
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
    inTable: isInTable(state),
  };
}

/** Marques de la barre -> noms dans le schéma Milkdown. */
const MARK_OF: Readonly<Partial<Record<CommandId, string>>> = {
  bold: "strong",
  italic: "emphasis",
  strikethrough: "strike_through",
  inlineCode: "inlineCode",
};

/**
 * Curseur (sans sélection) dans un mot en gras : `toggleMark` de ProseMirror ne
 * changerait que la mise en forme de la PROCHAINE frappe. Pour se comporter comme
 * le mode brut (qui retire les marques autour du curseur), on retire la marque sur
 * toute l'étendue continue qui l'entoure, dans le bloc courant (coût local).
 */
function removeMarkAroundCursor(state: EditorState, type: MarkType): Transaction | null {
  const { $from, empty } = state.selection;
  if (!empty || !type.isInSet(state.storedMarks ?? $from.marks())) return null;
  const parent = $from.parent;
  const start = $from.start();
  let from = -1;
  let to = -1;
  let offset = 0;
  // Parcourt les enfants du bloc ; garde la suite continue de nœuds marqués
  // qui contient le curseur.
  for (let i = 0; i < parent.childCount; i++) {
    const child = parent.child(i);
    const childFrom = start + offset;
    const childTo = childFrom + child.nodeSize;
    if (type.isInSet(child.marks)) {
      if (from === -1) from = childFrom;
      to = childTo;
    } else if (childFrom >= $from.pos) {
      break;
    } else {
      from = -1;
      to = -1;
    }
    offset += child.nodeSize;
  }
  if (from === -1 || $from.pos < from || $from.pos > to) return null;
  return state.tr.removeMark(from, to, type);
}

/**
 * Lien. Texte saisi : il remplace la sélection. Texte vide : la sélection devient
 * le lien (sa mise en forme est gardée) ; sans sélection, l'adresse sert de texte.
 */
function insertLink(state: EditorState, href: string, text: string): Transaction | null {
  const link = state.schema.marks.link;
  if (!link) return null;
  const { from, to, empty } = state.selection;
  if (text === "" && !empty) return state.tr.addMark(from, to, link.create({ href }));
  const node = state.schema.text(text === "" ? href : text, [link.create({ href })]);
  return state.tr.replaceSelectionWith(node, false).scrollIntoView();
}

function insertImage(state: EditorState, src: string, alt: string): Transaction | null {
  const image = state.schema.nodes.image;
  if (!image) return null;
  return state.tr.replaceSelectionWith(image.create({ src, alt }), false).scrollIntoView();
}

/**
 * Suppression d'une ligne de tableau. Refusée sur la ligne d'en-tête : un
 * tableau GFM sans en-tête n'existe pas (le Markdown deviendrait du texte).
 */
function deleteTableRow(state: EditorState, dispatch: (tr: Transaction) => void): boolean {
  if (!isInTable(state)) return false;
  const rect = selectedRect(state);
  // Le schéma Milkdown exige au moins une ligne de données sous l'en-tête.
  if (rect.top === 0 || rect.map.height <= 2) return false;
  return deleteRow(state, dispatch);
}

/**
 * Ajout d'une colonne à droite de celle du curseur. Les cellules créées n'ont
 * aucun alignement (`---`) : la commande de base leur donnerait celui par défaut
 * du schéma (`:-`). Les colonnes existantes gardent le leur.
 */
function addTableColumn(state: EditorState): Transaction | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const tr = addColumn(state.tr, rect, rect.right);
  const table = tr.doc.nodeAt(rect.tableStart - 1);
  if (!table) return null;
  const map = TableMap.get(table);
  for (let row = 0; row < map.height; row++) {
    const pos = rect.tableStart + (map.map[row * map.width + rect.right] ?? -1);
    const cell = tr.doc.nodeAt(pos);
    if (cell) tr.setNodeMarkup(pos, undefined, { ...cell.attrs, alignment: null });
  }
  return tr;
}

/** Suppression d'une colonne. Refusée s'il n'en reste qu'une (tableau vide). */
function deleteTableColumn(state: EditorState, dispatch: (tr: Transaction) => void): boolean {
  if (!isInTable(state)) return false;
  if (selectedRect(state).map.width <= 1) return false;
  return deleteColumn(state, dispatch);
}

/**
 * Nouveau tableau : en-tête + `rows` lignes de données, cellules vides, sans
 * alignement (`---`, comme en mode brut). Inséré APRÈS le bloc du curseur (ou à
 * la place d'un paragraphe vide), jamais au milieu d'un paragraphe, que la
 * commande de Milkdown couperait en deux.
 */
function insertTable(state: EditorState, rows: number, columns: number): Transaction | null {
  const { table, table_header_row, table_row, table_header, table_cell } = state.schema.nodes;
  if (!table || !table_header_row || !table_row || !table_header || !table_cell) return null;
  const cells = (type: typeof table_cell): Node[] =>
    Array.from({ length: columns }, () => type.createAndFill({ alignment: null })).filter(
      (n): n is Node => n !== null,
    );
  const node = table.create(null, [
    table_header_row.create(null, cells(table_header)),
    ...Array.from({ length: rows }, () => table_row.create(null, cells(table_cell))),
  ]);
  const { $from } = state.selection;
  const block = $from.depth >= 1 ? $from.node(1) : null;
  const tr = state.tr;
  let at: number;
  if (block?.type.name === "paragraph" && block.content.size === 0) {
    at = $from.before(1);
    tr.replaceWith(at, $from.after(1), node);
  } else {
    at = $from.depth >= 1 ? $from.after(1) : $from.pos;
    tr.insert(at, node);
  }
  // Curseur dans la première cellule de l'en-tête.
  return tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1)));
}

/** Diagramme Mermaid : bloc de code de langage `mermaid` (change le langage d'un bloc existant). */
function setCodeLanguage(state: EditorState, language: string): Transaction | null {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (node.type.name === "code_block") {
      return state.tr.setNodeMarkup($from.before(depth), undefined, { ...node.attrs, language });
    }
  }
  return null;
}

/**
 * Commandes réalisées directement par une transaction ProseMirror. `undefined` :
 * la commande passe par Milkdown ; `null` : elle ne s'applique pas.
 */
function directTransaction(
  view: EditorView,
  command: EditCommand,
  current: ActiveState,
): Transaction | null | undefined {
  switch (command.id) {
    case "link":
      return insertLink(view.state, command.href, command.text);
    case "image":
      return insertImage(view.state, command.src, command.alt);
    case "table":
      return insertTable(view.state, command.rows, command.columns);
    case "tableAddColumn":
      return addTableColumn(view.state);
    case "mermaid":
      return current.active.has("codeBlock") ? setCodeLanguage(view.state, "mermaid") : undefined;
    default:
      return undefined;
  }
}

/** Exécute une commande Milkdown ; `false` si elle ne s'applique pas. */
function run(ctx: Ctx, key: Parameters<typeof callCommand>[0], payload?: unknown): boolean {
  return callCommand(key, payload)(ctx);
}

/**
 * Exécute la commande dans l'éditeur. `action` donne accès au contexte Milkdown
 * (`editor.action`). Renvoie `false` si la commande n'est pas implémentée ou ne
 * s'applique pas à la sélection.
 */
export function runRichCommand(
  view: EditorView,
  action: <T>(fn: (ctx: Ctx) => T) => T,
  command: EditCommand,
): boolean {
  if (!RICH_COMMANDS.has(command.id)) return false;
  // Annuler / rétablir ne doivent pas fermer le groupe d'historique.
  if (command.id === "undo") return action((ctx) => run(ctx, undoCommand.key));
  if (command.id === "redo") return action((ctx) => run(ctx, redoCommand.key));

  const current = richActiveState(view.state);
  view.dispatch(closeHistory(view.state.tr));
  const markName = MARK_OF[command.id];
  const markType = markName ? view.state.schema.marks[markName] : undefined;
  const removal = markType ? removeMarkAroundCursor(view.state, markType) : null;
  if (removal) {
    view.dispatch(removal);
    view.dispatch(closeHistory(view.state.tr));
    return true;
  }
  if (command.id === "math") {
    // Insertion puis, si la formule est vide, ouverture de sa source.
    const done = insertMath(view, command.display);
    view.dispatch(closeHistory(view.state.tr));
    return done;
  }
  const direct = directTransaction(view, command, current);
  if (direct !== undefined) {
    if (direct) view.dispatch(direct.scrollIntoView());
    view.dispatch(closeHistory(view.state.tr));
    return direct !== null;
  }
  const done = action((ctx) => {
    switch (command.id) {
      case "bold":
        return run(ctx, toggleStrongCommand.key);
      case "italic":
        return run(ctx, toggleEmphasisCommand.key);
      case "strikethrough":
        return run(ctx, toggleStrikethroughCommand.key);
      case "inlineCode":
        return run(ctx, toggleInlineCodeCommand.key);
      case "heading":
        // Bascule : le même niveau sur un titre de ce niveau revient au paragraphe.
        return current.headingLevel === command.level
          ? run(ctx, turnIntoTextCommand.key)
          : run(ctx, wrapInHeadingCommand.key, command.level);
      case "paragraph":
        return run(ctx, turnIntoTextCommand.key);
      case "bulletList":
        return run(ctx, toggleBulletListCommand.key);
      case "orderedList":
        return run(ctx, toggleOrderedListCommand.key);
      case "taskList":
        return run(ctx, toggleTaskListCommand.key);
      case "blockquote":
        return run(ctx, toggleBlockquoteCommand.key);
      case "codeBlock":
        // Bascule : dans un bloc de code, on revient au paragraphe.
        return current.active.has("codeBlock")
          ? run(ctx, turnIntoTextCommand.key)
          : run(ctx, createCodeBlockCommand.key, command.language);
      case "horizontalRule":
        return run(ctx, insertHrCommand.key);
      case "tableAddRow":
        return run(ctx, addRowAfterCommand.key);
      case "tableDeleteRow":
        return deleteTableRow(view.state, (tr) => {
          view.dispatch(tr);
        });
      case "tableDeleteColumn":
        return deleteTableColumn(view.state, (tr) => {
          view.dispatch(tr);
        });
      case "mermaid":
        return run(ctx, createCodeBlockCommand.key, "mermaid");
      default:
        return false;
    }
  });
  view.dispatch(closeHistory(view.state.tr));
  // 5.3 : le bloc devient un diagramme (sa source n'est plus affichée) : on ouvre
  // aussitôt l'édition de la source pour la compléter.
  const selection = view.state.selection;
  if (done && command.id === "mermaid" && selection instanceof NodeSelection) {
    if (isMermaidBlock(selection.node)) openDiagramEditor(view, selection.from);
  }
  return done;
}
