/**
 * Tableaux du mode formaté (5.4) : alignement des colonnes, lignes et colonnes au
 * clavier, Tab dans la dernière cellule, tableau réduit à son en-tête.
 *
 * Tableau sans ligne de données. GFM l'autorise (`| a |` puis `| - |`), mais le
 * schéma de Milkdown exige une ligne de données. Milkdown la créait sans cellules ;
 * le greffon `tableEditing` de ProseMirror la « réparait » à la première frappe dans
 * le tableau, en y mettant des cellules vides : une ligne vide apparaissait alors
 * dans le fichier sans action de l'utilisateur. MarkLite la crée d'emblée avec ses
 * cellules (rien à réparer) et la marque `placeholder` : tant qu'elle est vide, elle
 * n'est pas écrite (le fichier reste un tableau d'en-tête seul) ; dès qu'on y tape,
 * elle est écrite comme toute ligne. Supprimer la dernière ligne de données la
 * remplace par une telle ligne : le tableau reste du GFM valide.
 */
import { $prose } from "@milkdown/kit/utils";
import { keymap } from "@milkdown/kit/prose/keymap";
import type { Node } from "@milkdown/kit/prose/model";
import { TextSelection, type EditorState, type Transaction } from "@milkdown/kit/prose/state";
import {
  TableMap,
  addColumn,
  deleteColumn,
  deleteRow,
  isInTable,
  selectedRect,
  type TableRect,
} from "@milkdown/kit/prose/tables";
import { tableRowSchema, tableSchema } from "@milkdown/kit/preset/gfm";

export type ColumnAlign = "left" | "center" | "right";

// --- Schéma : ligne d'attente ----------------------------------------------------------

/** Ligne dont toutes les cellules sont vides (un paragraphe vide chacune). */
export function isEmptyRow(row: Node): boolean {
  let empty = true;
  row.forEach((cell) => {
    if (cell.childCount > 1 || (cell.firstChild && cell.firstChild.content.size > 0)) empty = false;
  });
  return empty;
}

/** `table_row` avec l'attribut `placeholder` (ligne d'attente, non écrite si vide). */
export const tableRowWithPlaceholder = tableRowSchema.extendSchema((previous) => (ctx) => {
  const base = previous(ctx);
  return {
    ...base,
    attrs: { ...base.attrs, placeholder: { default: false } },
    toDOM: (node: Node) => ["tr", node.attrs.placeholder ? { "data-placeholder": "true" } : {}, 0],
    toMarkdown: {
      match: base.toMarkdown.match,
      runner: (state, node) => {
        if (node.attrs.placeholder && isEmptyRow(node)) return;
        base.toMarkdown.runner(state, node);
      },
    },
  };
});

/** `table` : un tableau d'en-tête seul reçoit sa ligne d'attente, avec ses cellules. */
export const tableWithPlaceholder = tableSchema.extendSchema((previous) => (ctx) => {
  const base = previous(ctx);
  return {
    ...base,
    parseMarkdown: {
      match: base.parseMarkdown.match,
      runner: (state, node, type) => {
        const align = Array.isArray(node.align) ? (node.align as (string | null)[]) : [];
        const rows = node.children ?? [];
        state.openNode(type);
        state.next(rows.map((row, i) => ({ ...row, align, isHeader: i === 0 })));
        const header = rows[0];
        const { table_row, table_cell, paragraph } = state.schema.nodes;
        if (rows.length === 1 && header && table_row && table_cell && paragraph) {
          state.openNode(table_row, { placeholder: true });
          (header.children ?? []).forEach((_, i) => {
            state.openNode(table_cell, { alignment: align[i] ?? null });
            state.openNode(paragraph).closeNode();
            state.closeNode();
          });
          state.closeNode();
        }
        state.closeNode();
      },
    },
  };
});

// --- Lecture de la position --------------------------------------------------------------

/** Ligne (`index` dans le tableau) d'une position de la carte. */
function rowAt(rect: TableRect, index: number): { node: Node; pos: number } | null {
  let pos = rect.tableStart;
  for (let i = 0; i < rect.table.childCount; i++) {
    const node = rect.table.child(i);
    if (i === index) return { node, pos };
    pos += node.nodeSize;
  }
  return null;
}

/** Alignement de la colonne du curseur (celui de l'en-tête), ou `null`. */
export function columnAlignment(state: EditorState): ColumnAlign | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const header = rect.table.nodeAt(rect.map.map[rect.left] ?? -1);
  const value = header?.attrs.alignment as unknown;
  return value === "left" || value === "center" || value === "right" ? value : null;
}

// --- Commandes -----------------------------------------------------------------------------

/**
 * Aligne la (ou les) colonne(s) sélectionnée(s) ; la même valeur une seconde fois
 * retire l'alignement (`---`). Toutes les cellules de la colonne sont modifiées :
 * l'écriture lit l'en-tête, l'affichage chaque cellule.
 */
export function alignColumn(state: EditorState, align: ColumnAlign): Transaction | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const next = columnAlignment(state) === align ? null : align;
  const tr = state.tr;
  for (let row = 0; row < rect.map.height; row++) {
    for (let col = rect.left; col < rect.right; col++) {
      const cellPos = rect.map.map[row * rect.map.width + col];
      if (cellPos === undefined) continue;
      const cell = rect.table.nodeAt(cellPos);
      if (cell && cell.attrs.alignment !== next) {
        tr.setNodeMarkup(rect.tableStart + cellPos, undefined, { ...cell.attrs, alignment: next });
      }
    }
  }
  return tr;
}

/** Cellules vides d'une nouvelle ligne, alignées comme l'en-tête. */
function newRow(state: EditorState, rect: TableRect, placeholder: boolean): Node | null {
  const { table_row, table_cell } = state.schema.nodes;
  if (!table_row || !table_cell) return null;
  const cells: Node[] = [];
  for (let col = 0; col < rect.map.width; col++) {
    const header = rect.table.nodeAt(rect.map.map[col] ?? -1);
    const alignment = (header?.attrs.alignment as unknown) ?? null;
    const cell = table_cell.createAndFill({ alignment });
    if (cell) cells.push(cell);
  }
  return table_row.create({ placeholder }, cells);
}

/**
 * Ligne sous la ligne du curseur, curseur dans sa première cellule. Une ligne
 * d'attente est déjà une ligne à l'écran : si le curseur y est, elle devient une
 * vraie ligne (sans en insérer une autre), sauf `afterCurrent` (Tab dans sa
 * dernière cellule : elle devient vraie ET une ligne est créée dessous) ; si c'est
 * la ligne qui suit, c'est elle qui devient vraie.
 */
export function addTableRow(state: EditorState, afterCurrent = false): Transaction | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const tr = state.tr;
  const current = rowAt(rect, rect.bottom - 1);
  if (current?.node.attrs.placeholder) {
    tr.setNodeMarkup(current.pos, undefined, { ...current.node.attrs, placeholder: false });
    if (!afterCurrent) {
      return tr.setSelection(TextSelection.create(tr.doc, current.pos + 3)).scrollIntoView();
    }
  }
  const below = rowAt(rect, rect.bottom);
  let target: number;
  if (below?.node.attrs.placeholder) {
    tr.setNodeMarkup(below.pos, undefined, { ...below.node.attrs, placeholder: false });
    target = below.pos;
  } else {
    const row = newRow(state, rect, false);
    if (!row) return null;
    target = below ? below.pos : rect.tableStart + rect.table.content.size;
    tr.insert(target, row);
  }
  // Première cellule de la ligne : ligne + 1, cellule + 1, paragraphe + 1.
  return tr.setSelection(TextSelection.create(tr.doc, target + 3)).scrollIntoView();
}

/**
 * Supprime la (ou les) ligne(s) du curseur. Refusé sur l'en-tête (un tableau GFM
 * en a toujours un). Supprimer la dernière ligne de données laisse un tableau
 * d'en-tête seul : la ligne devient une ligne d'attente vide (non écrite).
 */
export function deleteTableRow(state: EditorState, dispatch: (tr: Transaction) => void): boolean {
  if (!isInTable(state)) return false;
  const rect = selectedRect(state);
  if (rect.top === 0) return false;
  if (rect.top > 1 || rect.bottom < rect.map.height) return deleteRow(state, dispatch);
  // Toutes les lignes de données : on les remplace par une ligne d'attente.
  const first = rowAt(rect, 1);
  if (!first) return false;
  if (rect.map.height === 2 && first.node.attrs.placeholder && isEmptyRow(first.node)) {
    return false; // déjà un tableau d'en-tête seul
  }
  const placeholder = newRow(state, rect, true);
  if (!placeholder) return false;
  const end = rect.tableStart + rect.table.content.size;
  const tr = state.tr.replaceWith(first.pos, end, placeholder);
  tr.setSelection(TextSelection.create(tr.doc, first.pos + 3));
  dispatch(tr.scrollIntoView());
  return true;
}

/**
 * Colonne à droite de celle du curseur, sans alignement (`---`) : la commande de
 * base donnerait l'alignement par défaut du schéma (`:-`).
 */
export function addTableColumn(state: EditorState): Transaction | null {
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

/**
 * Supprime la colonne du curseur. **Refusé s'il n'en reste qu'une** : supprimer le
 * tableau entier depuis une commande de colonne serait une perte surprenante (et
 * plus grande que demandé) ; on supprime un tableau en le sélectionnant.
 */
export function deleteTableColumn(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
): boolean {
  if (!isInTable(state)) return false;
  if (selectedRect(state).map.width <= 1) return false;
  return deleteColumn(state, dispatch);
}

/** Vrai si le curseur est dans la dernière cellule (dernière ligne, dernière colonne). */
function inLastCell(state: EditorState): boolean {
  if (!isInTable(state)) return false;
  const rect = selectedRect(state);
  return rect.bottom === rect.map.height && rect.right === rect.map.width;
}

// --- Clavier ---------------------------------------------------------------------------------

/** Raccourcis du mode formaté, dans un tableau seulement (hors tableau : sans effet). */
export const TABLE_KEYS = {
  addRow: "Mod-Shift-Enter",
  deleteRow: "Mod-Shift-Backspace",
  addColumn: "Mod-Alt-Enter",
  deleteColumn: "Mod-Alt-Backspace",
} as const;

type Dispatch = ((tr: Transaction) => void) | undefined;

const fromTransaction =
  (make: (state: EditorState) => Transaction | null) =>
  (state: EditorState, dispatch: Dispatch): boolean => {
    const tr = make(state);
    if (!tr) return false;
    dispatch?.(tr);
    return true;
  };

/**
 * Raccourcis de lignes et colonnes, et Tab dans la dernière cellule (nouvelle
 * ligne). Placé avant le clavier de Milkdown (`Tab` : cellule suivante, qui ne
 * fait rien dans la dernière).
 */
export const tableKeys = $prose(() =>
  keymap({
    [TABLE_KEYS.addRow]: fromTransaction((s) => addTableRow(s)),
    [TABLE_KEYS.deleteRow]: (state, dispatch) => deleteTableRow(state, (tr) => dispatch?.(tr)),
    [TABLE_KEYS.addColumn]: fromTransaction(addTableColumn),
    [TABLE_KEYS.deleteColumn]: (state, dispatch) =>
      deleteTableColumn(state, (tr) => dispatch?.(tr)),
    Tab: (state, dispatch) =>
      inLastCell(state) ? fromTransaction((s) => addTableRow(s, true))(state, dispatch) : false,
  }),
);
