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
import { toggleStrikethroughCommand, toggleTaskListCommand } from "@milkdown/kit/preset/gfm";
import { redoCommand, undoCommand } from "@milkdown/kit/plugin/history";
import { callCommand } from "@milkdown/kit/utils";
import { closeHistory, redoDepth, undoDepth } from "@milkdown/kit/prose/history";
import type { MarkType } from "@milkdown/kit/prose/model";
import type { EditorState, Transaction } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import type { ActiveState, CommandId, EditCommand, HeadingLevel, ToggleId } from "./types";

/** Commandes implémentées en mode formaté (phase 3, étape 1). */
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

  return { active, headingLevel, canUndo: undoDepth(state) > 0, canRedo: redoDepth(state) > 0 };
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
      default:
        return false;
    }
  });
  view.dispatch(closeHistory(view.state.tr));
  return done;
}
