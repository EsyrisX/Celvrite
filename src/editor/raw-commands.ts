/**
 * Commandes d'édition du mode brut (CodeMirror) : la syntaxe Markdown est
 * insérée ou retirée autour de la sélection.
 *
 * Chaque commande est une fonction pure : état -> transaction (ou `null` si elle
 * ne s'applique pas). `raw.ts` l'envoie en UNE transaction marquée
 * `isolateHistory`, donc un seul Ctrl+Z l'annule, sans la fusionner avec la
 * frappe qui précède ou qui suit.
 *
 * L'état actif (`rawActiveState`) se lit dans l'arbre syntaxique, en remontant
 * depuis le nœud du curseur : coût proportionnel à la profondeur, pas à la taille
 * du document.
 */
import type { ChangeSpec, EditorState, TransactionSpec } from "@codemirror/state";
import { EditorSelection } from "@codemirror/state";
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import { redoDepth, undoDepth } from "@codemirror/commands";
import type { SyntaxNode, Tree } from "@lezer/common";
import type { ActiveState, EditCommand, HeadingLevel, ToggleId } from "./types";

// --- Arbre syntaxique ----------------------------------------------------------

/** Arbre syntaxique au moins jusqu'à `pos` (analyse incrémentale, budget de 5 ms). */
function treeUpTo(state: EditorState, pos: number): Tree {
  return ensureSyntaxTree(state, pos, 5) ?? syntaxTree(state);
}

/** Nœud le plus profond au curseur (côté gauche, sauf en début de ligne). */
function nodeAt(state: EditorState, pos: number): SyntaxNode {
  const line = state.doc.lineAt(pos);
  return treeUpTo(state, Math.min(line.to + 1, state.doc.length)).resolveInner(
    pos,
    pos > line.from ? -1 : 1,
  );
}

/** Premier ancêtre (ou le nœud lui-même) dont le nom vérifie `test`. */
function ancestor(node: SyntaxNode | null, test: (name: string) => boolean): SyntaxNode | null {
  for (let n = node; n; n = n.parent) if (test(n.name)) return n;
  return null;
}

const HEADING_NODE = /^(?:ATXHeading([1-6])|SetextHeading([12]))$/;

function headingLevelOf(name: string): HeadingLevel | 0 {
  const m = HEADING_NODE.exec(name);
  const level = Number(m?.[1] ?? m?.[2] ?? 0);
  return level >= 1 && level <= 6 ? (level as HeadingLevel) : 0;
}

/** Les éléments de liste contiennent-ils une case de tâche ? */
function isTaskItem(item: SyntaxNode): boolean {
  for (let c = item.firstChild; c; c = c.nextSibling) {
    if (c.name === "Task") return true;
    if (c.name === "Paragraph") return c.getChild("Task") !== null;
  }
  return false;
}

// --- État actif ------------------------------------------------------------------

const INLINE_TOGGLES: Readonly<Record<string, ToggleId>> = {
  StrongEmphasis: "bold",
  Emphasis: "italic",
  Strikethrough: "strikethrough",
  InlineCode: "inlineCode",
  Link: "link",
};

export function rawActiveState(state: EditorState): ActiveState {
  const pos = state.selection.main.from;
  const active = new Set<ToggleId>();
  let headingLevel: HeadingLevel | 0 = 0;
  let listSeen = false;
  for (let n: SyntaxNode | null = nodeAt(state, pos); n; n = n.parent) {
    const inline = INLINE_TOGGLES[n.name];
    if (inline) active.add(inline);
    const level = headingLevelOf(n.name);
    if (level && !headingLevel) headingLevel = level;
    if (n.name === "FencedCode" || n.name === "CodeBlock") active.add("codeBlock");
    if (n.name === "Blockquote") active.add("blockquote");
    // Seule la liste la plus proche du curseur compte.
    if (n.name === "ListItem" && !listSeen) {
      listSeen = true;
      const list = n.parent?.name;
      if (isTaskItem(n)) active.add("taskList");
      else if (list === "BulletList") active.add("bulletList");
      else if (list === "OrderedList") active.add("orderedList");
    }
  }
  return {
    active,
    headingLevel,
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
    inTable: inTable(state, pos),
    tableAlign: null,
  };
}

function inTable(state: EditorState, pos: number): boolean {
  return ancestor(nodeAt(state, pos), (n) => n === "Table") !== null;
}

// --- Mises en forme en ligne -----------------------------------------------------

const INLINE_SYNTAX: Readonly<
  Record<
    "bold" | "italic" | "strikethrough" | "inlineCode",
    { node: string; mark: string; marker: string }
  >
> = {
  bold: { node: "StrongEmphasis", mark: "EmphasisMark", marker: "**" },
  italic: { node: "Emphasis", mark: "EmphasisMark", marker: "*" },
  strikethrough: { node: "Strikethrough", mark: "StrikethroughMark", marker: "~~" },
  inlineCode: { node: "InlineCode", mark: "CodeMark", marker: "`" },
};

function toggleInline(
  state: EditorState,
  kind: keyof typeof INLINE_SYNTAX,
): TransactionSpec | null {
  const { node: nodeName, mark, marker } = INLINE_SYNTAX[kind];
  const range = state.selection.main;

  // Déjà dans cette mise en forme : on retire ses deux marques.
  const existing = ancestor(nodeAt(state, range.from), (n) => n === nodeName);
  if (existing) {
    const first = existing.firstChild;
    const last = existing.lastChild;
    if (first?.name === mark && last?.name === mark && first.to <= last.from) {
      const removed = first.to - first.from;
      return {
        changes: [
          { from: first.from, to: first.to },
          { from: last.from, to: last.to },
        ],
        selection: EditorSelection.range(
          Math.max(range.anchor - removed, first.from),
          Math.max(Math.min(range.head - removed, last.from - removed), first.from),
        ),
      };
    }
  }

  // Sélection vide : paire de marques, curseur entre les deux.
  if (range.empty) {
    return {
      changes: { from: range.from, insert: marker + marker },
      selection: EditorSelection.cursor(range.from + marker.length),
    };
  }

  // Sinon : on entoure chaque ligne de la sélection, sans les espaces de bord
  // (`** mot**` ne serait pas du gras en Markdown).
  const changes: ChangeSpec[] = [];
  let first = -1;
  let last = -1;
  for (let pos = range.from; pos <= range.to;) {
    const line = state.doc.lineAt(pos);
    const from = Math.max(line.from, range.from);
    const to = Math.min(line.to, range.to);
    const text = state.doc.sliceString(from, to);
    const start = from + (text.length - text.trimStart().length);
    const end = to - (text.length - text.trimEnd().length);
    if (end > start) {
      changes.push({ from: start, insert: marker }, { from: end, insert: marker });
      if (first === -1) first = start;
      last = end;
    }
    pos = line.to + 1;
  }
  if (changes.length === 0) return null;
  const lines = changes.length / 2;
  return {
    changes,
    selection: EditorSelection.range(first + marker.length, last + marker.length * (2 * lines - 1)),
  };
}

// --- Commandes par ligne (titres, listes, citation) ------------------------------

/** Lignes concernées par la sélection (sans la ligne de fin si la sélection s'y arrête au début). */
function selectedLines(
  state: EditorState,
): { from: number; to: number; text: string; number: number }[] {
  const { from, to, empty } = state.selection.main;
  const first = state.doc.lineAt(from);
  let last = state.doc.lineAt(to);
  if (!empty && to === last.from && last.number > first.number)
    last = state.doc.line(last.number - 1);
  const lines = [];
  for (let n = first.number; n <= last.number; n++) {
    const line = state.doc.line(n);
    lines.push({ from: line.from, to: line.to, text: line.text, number: n });
  }
  return lines;
}

/** Préfixe de citation (`> > `). */
const QUOTE_PREFIX = /^(?:[ \t]*>[ \t]?)*/;
/** Marque de liste : indentation, puce ou numéro, case de tâche éventuelle. */
const LIST_PREFIX = /^([ \t]*)([-*+]|\d{1,9}[.)])([ \t]+)(\[[ xX]\][ \t]+)?/;
/** Marque de titre ATX. */
const HEADING_PREFIX = /^#{1,6}(?:[ \t]+|$)/;

interface LineParts {
  /** Citation et marque de liste (conservées par les commandes de titre). */
  readonly container: string;
  readonly quote: string;
  readonly list: RegExpExecArray | null;
  readonly heading: string;
  readonly body: string;
}

function splitLine(text: string): LineParts {
  const quote = QUOTE_PREFIX.exec(text)?.[0] ?? "";
  const afterQuote = text.slice(quote.length);
  const list = LIST_PREFIX.exec(afterQuote);
  const afterList = afterQuote.slice(list?.[0].length ?? 0);
  const heading = HEADING_PREFIX.exec(afterList)?.[0] ?? "";
  return {
    container: quote + (list?.[0] ?? ""),
    quote,
    list,
    heading,
    body: afterList.slice(heading.length),
  };
}

/** Ligne de soulignement d'un titre souligné (`===` / `---`) contenant `pos`, à supprimer. */
function setextUnderline(state: EditorState, pos: number): { from: number; to: number } | null {
  const heading = ancestor(nodeAt(state, pos), (n) => n.startsWith("SetextHeading"));
  if (!heading) return null;
  const underline = heading.lastChild;
  if (underline?.name !== "HeaderMark") return null;
  const textLine = state.doc.lineAt(heading.from);
  return { from: textLine.to, to: underline.to };
}

function setHeading(state: EditorState, level: HeadingLevel | 0): TransactionSpec | null {
  const lines = selectedLines(state);
  const current = rawActiveState(state).headingLevel;
  // Bascule : le même niveau sur un titre de ce niveau revient au paragraphe.
  const target = level !== 0 && current === level ? 0 : level;
  const changes: ChangeSpec[] = [];
  for (const line of lines) {
    if (line.text.trim() === "") continue;
    const parts = splitLine(line.text);
    const start = line.from + parts.container.length;
    const hashes = target === 0 ? "" : `${"#".repeat(target)} `;
    changes.push({ from: start, to: start + parts.heading.length, insert: hashes });
  }
  const underline = setextUnderline(state, lines[0]?.from ?? 0);
  if (underline) changes.push(underline);
  return changes.length > 0 ? { changes } : null;
}

type ListKind = "bulletList" | "orderedList" | "taskList";

function listKindOf(parts: LineParts): ListKind | null {
  const m = parts.list;
  if (!m) return null;
  if (m[4]) return "taskList";
  return /\d/.test(m[2] ?? "") ? "orderedList" : "bulletList";
}

function toggleList(state: EditorState, kind: ListKind): TransactionSpec | null {
  const lines = selectedLines(state).filter((l) => l.text.trim() !== "");
  if (lines.length === 0) {
    // Ligne vide : on commence une liste.
    const pos = state.selection.main.from;
    const insert = kind === "orderedList" ? "1. " : kind === "taskList" ? "- [ ] " : "- ";
    return {
      changes: { from: pos, insert },
      selection: EditorSelection.cursor(pos + insert.length),
    };
  }
  const allSame = lines.every((l) => listKindOf(splitLine(l.text)) === kind);
  const changes: ChangeSpec[] = [];
  let number = 1;
  for (const line of lines) {
    const parts = splitLine(line.text);
    const start = line.from + parts.quote.length;
    const indent = parts.list?.[1] ?? "";
    const oldLength = parts.list?.[0].length ?? 0;
    let insert: string;
    if (allSame)
      insert = indent; // bascule : on retire la marque
    else if (kind === "orderedList") insert = `${indent}${number++}. `;
    else if (kind === "taskList") insert = `${indent}- [ ] `;
    else insert = `${indent}- `;
    changes.push({ from: start, to: start + oldLength, insert });
  }
  return { changes };
}

function toggleBlockquote(state: EditorState): TransactionSpec | null {
  const lines = selectedLines(state);
  const quoted = lines.filter((l) => l.text.trim() !== "").every((l) => /^[ \t]*>/.test(l.text));
  const changes: ChangeSpec[] = [];
  for (const line of lines) {
    if (quoted) {
      const m = /^[ \t]*>[ \t]?/.exec(line.text);
      if (m) changes.push({ from: line.from, to: line.from + m[0].length });
    } else {
      changes.push({ from: line.from, insert: line.text.trim() === "" ? ">" : "> " });
    }
  }
  return changes.length > 0 ? { changes } : null;
}

// --- Blocs : code, ligne horizontale -------------------------------------------------

function toggleCodeBlock(state: EditorState, language: string): TransactionSpec | null {
  const range = state.selection.main;
  const fenced = ancestor(nodeAt(state, range.from), (n) => n === "FencedCode");
  if (fenced) {
    // Bascule : on retire les lignes de délimitation (```), le code reste.
    const open = state.doc.lineAt(fenced.from);
    const close = state.doc.lineAt(fenced.to);
    const changes: ChangeSpec[] = [
      { from: open.from, to: Math.min(open.to + 1, state.doc.length) },
    ];
    if (close.number > open.number && /^\s*(`{3,}|~{3,})\s*$/.test(close.text)) {
      changes.push({ from: Math.max(close.from - 1, open.to), to: close.to });
    }
    return { changes };
  }
  const lines = selectedLines(state);
  const first = lines[0];
  const last = lines[lines.length - 1];
  if (!first || !last) return null;
  const open = `\`\`\`${language}\n`;
  const isEmpty = lines.every((l) => l.text.trim() === "");
  if (isEmpty) {
    return {
      changes: { from: first.from, to: last.to, insert: `${open}\n\`\`\`` },
      selection: EditorSelection.cursor(first.from + open.length),
    };
  }
  return {
    changes: [
      { from: first.from, insert: open },
      { from: last.to, insert: "\n```" },
    ],
  };
}

function insertHorizontalRule(state: EditorState): TransactionSpec {
  const line = state.doc.lineAt(state.selection.main.head);
  const prev = line.number > 1 ? state.doc.line(line.number - 1).text : "";
  const next = line.number < state.doc.lines ? state.doc.line(line.number + 1).text : "";
  // `---` juste sous une ligne de texte ferait d'elle un titre souligné : on
  // garantit une ligne vide avant (et après, si du texte suit).
  if (line.text.trim() === "") {
    const insert = `${prev.trim() !== "" ? "\n" : ""}---${next.trim() !== "" ? "\n" : ""}`;
    return {
      changes: { from: line.from, to: line.to, insert },
      selection: EditorSelection.cursor(line.from + insert.length),
    };
  }
  // La ligne garde son propre saut de ligne : on n'en ajoute un après `---` que si
  // du texte suit, pour laisser une ligne vide entre les deux.
  const insert = `\n\n---${next.trim() !== "" ? "\n" : ""}`;
  return {
    changes: { from: line.to, insert },
    selection: EditorSelection.cursor(line.to + insert.length),
  };
}

// --- Lien, image ----------------------------------------------------------------------

/**
 * Échappe le texte d'un lien ou d'une image : `[`, `]` et `\` fermeraient ou
 * casseraient la partie entre crochets. Les retours à la ligne deviennent des
 * espaces (un texte de lien tient sur une ligne).
 */
export function escapeLinkText(text: string): string {
  return text.replace(/\r?\n/g, " ").replace(/[\\[\]]/g, (c) => `\\${c}`);
}

/**
 * Remplace la sélection par `[texte](adresse)` (ou `![alt](adresse)`).
 * Lien sans texte saisi : le texte sélectionné (déjà du Markdown, gardé tel quel)
 * devient le texte du lien ; sans sélection, l'adresse elle-même.
 */
function insertLink(
  state: EditorState,
  prefix: "" | "!",
  href: string,
  text: string,
): TransactionSpec {
  const range = state.selection.main;
  const selected = state.sliceDoc(range.from, range.to).replace(/\r?\n/g, " ");
  const label =
    prefix === "" && text === ""
      ? selected !== ""
        ? selected
        : escapeLinkText(href)
      : escapeLinkText(text);
  const insert = `${prefix}[${label}](${href})`;
  return {
    changes: { from: range.from, to: range.to, insert },
    selection: EditorSelection.cursor(range.from + insert.length),
  };
}

// --- Blocs insérés : tableau, formule en bloc -------------------------------------------

/**
 * Insère `text` comme bloc à part, séparé par des lignes vides du texte voisin
 * (même règle que la ligne horizontale). `cursor` : position dans `text`.
 */
function insertBlock(state: EditorState, text: string, cursor: number): TransactionSpec {
  const line = state.doc.lineAt(state.selection.main.head);
  const prev = line.number > 1 ? state.doc.line(line.number - 1).text : "";
  const next = line.number < state.doc.lines ? state.doc.line(line.number + 1).text : "";
  const after = next.trim() !== "" ? "\n" : "";
  if (line.text.trim() === "") {
    const before = prev.trim() !== "" ? "\n" : "";
    return {
      changes: { from: line.from, to: line.to, insert: `${before}${text}${after}` },
      selection: EditorSelection.cursor(line.from + before.length + cursor),
    };
  }
  return {
    changes: { from: line.to, insert: `\n\n${text}${after}` },
    selection: EditorSelection.cursor(line.to + 2 + cursor),
  };
}

/**
 * Tableau GFM : ligne d'en-tête (toujours présente), ligne de délimitation, puis
 * `rows` lignes de données, toutes à `columns` cellules vides. Le curseur va
 * dans la première cellule de l'en-tête.
 */
export function tableMarkdown(rows: number, columns: number): string {
  const line = (cell: string) => `|${Array<string>(columns).fill(cell).join("|")}|`;
  return [line("   "), line(" --- "), ...Array<string>(rows).fill(line("   "))].join("\n");
}

function insertTable(state: EditorState, rows: number, columns: number): TransactionSpec {
  return insertBlock(state, tableMarkdown(rows, columns), 2);
}

// --- Formules (mode brut seulement) ----------------------------------------------------

function insertMath(state: EditorState, display: "inline" | "block"): TransactionSpec {
  const range = state.selection.main;
  const selected = state.sliceDoc(range.from, range.to);
  if (display === "inline") {
    return {
      changes: { from: range.from, to: range.to, insert: `$${selected}$` },
      selection: EditorSelection.cursor(range.from + 1 + selected.length),
    };
  }
  if (selected !== "") {
    return { changes: { from: range.from, to: range.to, insert: `$$\n${selected}\n$$` } };
  }
  return insertBlock(state, "$$\n\n$$", 3);
}

// --- Point d'entrée --------------------------------------------------------------------

/**
 * Transaction réalisant la commande, ou `null` si elle ne s'applique pas.
 * `undo` / `redo` ne passent pas par ici (commandes d'historique de CodeMirror).
 */
export function rawCommand(state: EditorState, command: EditCommand): TransactionSpec | null {
  switch (command.id) {
    case "bold":
    case "italic":
    case "strikethrough":
    case "inlineCode":
      return toggleInline(state, command.id);
    case "heading":
      return setHeading(state, command.level);
    case "paragraph":
      return setHeading(state, 0);
    case "bulletList":
    case "orderedList":
    case "taskList":
      return toggleList(state, command.id);
    case "blockquote":
      return toggleBlockquote(state);
    case "codeBlock":
      return toggleCodeBlock(state, command.language);
    case "horizontalRule":
      return insertHorizontalRule(state);
    case "link":
      return insertLink(state, "", command.href, command.text);
    case "image":
      return insertLink(state, "!", command.src, command.alt);
    case "table":
      return insertTable(state, command.rows, command.columns);
    case "math":
      return insertMath(state, command.display);
    case "mermaid":
      // Un diagramme Mermaid est un bloc de code de langage `mermaid`.
      return toggleCodeBlock(state, "mermaid");
    default:
      return null;
  }
}
