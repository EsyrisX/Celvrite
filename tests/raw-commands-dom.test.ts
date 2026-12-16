// @vitest-environment jsdom
/**
 * 3.2 : commandes d'édition du mode brut (CodeMirror réel, DOM simulé).
 * Notation des cas : `⟦` et `⟧` encadrent la sélection, `‸` marque le curseur.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EditorView } from "@codemirror/view";
import { undo } from "@codemirror/commands";
import { createRawEditor } from "../src/editor/raw";
import type { EditCommand, EditorAdapter } from "../src/editor/types";
import { isCommandActive } from "../src/editor/types";
import { expectWithinBudget, measure } from "./helpers/perf";

let host: HTMLElement;
let editor: EditorAdapter;

const view = (): EditorView => {
  const v = EditorView.findFromDOM(host);
  if (!v) throw new Error("CodeMirror introuvable");
  return v;
};

/** Charge `spec` (avec ⟦⟧ ou ‸) et place la sélection. */
function setup(spec: string): void {
  const caret = spec.indexOf("‸");
  const text = spec.replace(/[⟦⟧‸]/g, "");
  editor.load(text);
  if (caret !== -1) {
    view().dispatch({ selection: { anchor: caret } });
  } else {
    const from = spec.indexOf("⟦");
    const to = spec.indexOf("⟧") - 1;
    view().dispatch({ selection: { anchor: from, head: to } });
  }
}

function run(command: EditCommand): string {
  expect(editor.execute(command)).toBe(true);
  return editor.getMarkdown();
}

/** Exécute, vérifie le résultat, puis vérifie qu'UN Ctrl+Z restaure l'original. */
function check(spec: string, command: EditCommand, expected: string): void {
  setup(spec);
  const before = editor.getMarkdown();
  expect(run(command)).toBe(expected);
  undo(view());
  expect(editor.getMarkdown()).toBe(before);
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  editor = createRawEditor(host);
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

describe("3.2 : mises en forme en ligne", () => {
  it.each<[string, EditCommand, string]>([
    ["Un ⟦mot⟧ ici\n", { id: "bold" }, "Un **mot** ici\n"],
    ["Un ⟦mot⟧ ici\n", { id: "italic" }, "Un *mot* ici\n"],
    ["Un ⟦mot⟧ ici\n", { id: "strikethrough" }, "Un ~~mot~~ ici\n"],
    ["Un ⟦mot⟧ ici\n", { id: "inlineCode" }, "Un `mot` ici\n"],
    // Espaces de bord exclus (sinon ce ne serait pas du gras en Markdown).
    ["Un⟦ mot ⟧ici\n", { id: "bold" }, "Un **mot** ici\n"],
    // Bascule : déjà en gras -> on retire les marques (curseur ou sélection dedans).
    ["Un **m‸ot** ici\n", { id: "bold" }, "Un mot ici\n"],
    ["Un ~~m‸ot~~ ici\n", { id: "strikethrough" }, "Un mot ici\n"],
    ["Un `m‸ot` ici\n", { id: "inlineCode" }, "Un mot ici\n"],
    ["Un *m‸ot* ici\n", { id: "italic" }, "Un mot ici\n"],
    // Sélection vide : paire de marques.
    ["Un ‸ ici\n", { id: "bold" }, "Un **** ici\n"],
    // Plusieurs lignes : chaque ligne est entourée.
    ["⟦un\ndeux⟧\n", { id: "bold" }, "**un**\n**deux**\n"],
  ])("%j + %j", (spec, command, expected) => {
    check(spec, command, expected);
  });

  it("sélection vide : le curseur est placé entre les marques", () => {
    setup("Un ‸ ici\n");
    run({ id: "bold" });
    expect(view().state.selection.main.head).toBe("Un **".length);
  });
});

describe("3.2 : titres et paragraphe", () => {
  it.each<[string, EditCommand, string]>([
    ["Titre‸\n", { id: "heading", level: 1 }, "# Titre\n"],
    ["Titre‸\n", { id: "heading", level: 6 }, "###### Titre\n"],
    ["## Titre‸\n", { id: "heading", level: 3 }, "### Titre\n"],
    // Bascule : même niveau -> paragraphe.
    ["## Titre‸\n", { id: "heading", level: 2 }, "Titre\n"],
    ["### Titre‸\n", { id: "paragraph" }, "Titre\n"],
    // Titre souligné : la ligne de soulignement est retirée.
    ["Titre‸\n=====\n\nSuite\n", { id: "heading", level: 2 }, "## Titre\n\nSuite\n"],
    ["Titre‸\n-----\n", { id: "paragraph" }, "Titre\n"],
    // Dans une liste ou une citation : le titre se place après leurs marques.
    ["> Cité‸\n", { id: "heading", level: 2 }, "> ## Cité\n"],
    // Plusieurs lignes.
    ["⟦un\n\ndeux⟧\n", { id: "heading", level: 1 }, "# un\n\n# deux\n"],
  ])("%j + %j", (spec, command, expected) => {
    check(spec, command, expected);
  });
});

describe("3.2 : listes et citation", () => {
  it.each<[string, EditCommand, string]>([
    ["un‸\n", { id: "bulletList" }, "- un\n"],
    ["⟦un\ndeux\ntrois⟧\n", { id: "orderedList" }, "1. un\n2. deux\n3. trois\n"],
    ["⟦un\ndeux⟧\n", { id: "taskList" }, "- [ ] un\n- [ ] deux\n"],
    // Bascule : déjà ce type de liste -> on retire les marques.
    ["⟦- un\n- deux⟧\n", { id: "bulletList" }, "un\ndeux\n"],
    ["⟦1. un\n2. deux⟧\n", { id: "orderedList" }, "un\ndeux\n"],
    ["- [x] fait‸\n", { id: "taskList" }, "fait\n"],
    // Changement de type : la marque est remplacée, l'indentation conservée.
    ["⟦- un\n  - deux⟧\n", { id: "orderedList" }, "1. un\n  2. deux\n"],
    ["1. un‸\n", { id: "taskList" }, "- [ ] un\n"],
    // Ligne vide : début de liste.
    ["‸\n", { id: "orderedList" }, "1. \n"],
    // Citation (avec ligne vide intérieure), et bascule.
    ["⟦un\n\ndeux⟧\n", { id: "blockquote" }, "> un\n>\n> deux\n"],
    ["⟦> un\n> deux⟧\n", { id: "blockquote" }, "un\ndeux\n"],
  ])("%j + %j", (spec, command, expected) => {
    check(spec, command, expected);
  });
});

describe("3.2 : blocs", () => {
  it.each<[string, EditCommand, string]>([
    ["⟦a = 1\nb = 2⟧\n", { id: "codeBlock", language: "js" }, "```js\na = 1\nb = 2\n```\n"],
    ["‸\n", { id: "codeBlock", language: "" }, "```\n\n```\n"],
    // Bascule : dans un bloc de code -> les délimiteurs sont retirés.
    ["```js\na‸ = 1\n```\n", { id: "codeBlock", language: "js" }, "a = 1\n"],
    // Ligne horizontale : jamais collée sous du texte (ce serait un titre souligné).
    ["Texte‸\n", { id: "horizontalRule" }, "Texte\n\n---\n"],
    ["Texte‸\nSuite\n", { id: "horizontalRule" }, "Texte\n\n---\n\nSuite\n"],
    ["Texte\n‸\n", { id: "horizontalRule" }, "Texte\n\n---\n"],
  ])("%j + %j", (spec, command, expected) => {
    check(spec, command, expected);
  });
});

describe("3.2 : état actif", () => {
  it.each<[string, EditCommand]>([
    ["Un **m‸ot**\n", { id: "bold" }],
    ["Un *m‸ot*\n", { id: "italic" }],
    ["Un ~~m‸ot~~\n", { id: "strikethrough" }],
    ["Un `m‸ot`\n", { id: "inlineCode" }],
    ["Un [li‸en](u)\n", { id: "link", href: "", text: "" }],
    ["## Ti‸tre\n", { id: "heading", level: 2 }],
    ["Ti‸tre\n===\n", { id: "heading", level: 1 }],
    ["Simple ‸texte\n", { id: "paragraph" }],
    ["- élé‸ment\n", { id: "bulletList" }],
    ["1. élé‸ment\n", { id: "orderedList" }],
    ["- [ ] tâ‸che\n", { id: "taskList" }],
    ["> ci‸té\n", { id: "blockquote" }],
    ["```\nco‸de\n```\n", { id: "codeBlock", language: "" }],
  ])("%j -> %j actif", (spec, command) => {
    setup(spec);
    expect(isCommandActive(editor.getActiveState(), command)).toBe(true);
  });

  it("une liste de tâches n'est pas aussi signalée comme liste à puces", () => {
    setup("- [ ] tâ‸che\n");
    expect(isCommandActive(editor.getActiveState(), { id: "bulletList" })).toBe(false);
  });

  it("Annuler / Rétablir : disponibilité et effet", () => {
    setup("Texte‸\n");
    expect(editor.getActiveState().canUndo).toBe(false);
    run({ id: "bold" });
    expect(editor.getActiveState().canUndo).toBe(true);
    expect(run({ id: "undo" })).toBe("Texte\n");
    expect(editor.getActiveState().canRedo).toBe(true);
    expect(run({ id: "redo" })).toBe("Texte****\n");
  });

  it("une commande n'est jamais fusionnée avec la frappe qui précède", () => {
    setup("Mot‸\n");
    view().dispatch({ changes: { from: 3, insert: "s" }, userEvent: "input.type" });
    view().dispatch({ selection: { anchor: 0, head: 4 } });
    run({ id: "bold" });
    undo(view());
    expect(editor.getMarkdown()).toBe("Mots\n"); // la frappe reste, seule la commande est annulée
  });

  it("calculer l'état actif ne modifie ni le document ni la révision (règle 3)", () => {
    setup("# Titre\n\n- **gr‸as**\n");
    const revision = editor.revision;
    for (let i = 0; i < 5; i++) editor.getActiveState();
    expect(editor.revision).toBe(revision);
    expect(editor.isModified()).toBe(false);
  });

  it("coût de l'état actif sur 100 Ko : moins de 5 ms par mise à jour (médiane)", async () => {
    const para = "Paragraphe avec du **gras**, de l'*italique* et un [lien](u).\n\n- élément\n\n";
    const md = para.repeat(Math.ceil(100_000 / para.length));
    editor.load(md);
    const middle = md.indexOf("gras", md.length / 2);
    view().dispatch({ selection: { anchor: middle + 2 } });
    editor.getActiveState(); // première analyse jusqu'au curseur, non mesurée
    const times = await measure((i) => {
      view().dispatch({ selection: { anchor: middle + 1 + (i % 3) } });
      editor.getActiveState();
    });
    expectWithinBudget("état actif (brut) sur 100 Ko", times, { local: 5 });
    expect(editor.getActiveState().active.has("bold")).toBe(true);
  });
});

describe("3.5 à 3.7 : lien, image, tableau, formules, Mermaid (mode brut)", () => {
  it.each<[string, EditCommand, string]>([
    // Le texte sélectionné devient le texte du lien.
    [
      "Un ⟦mot⟧ ici\n",
      { id: "link", href: "https://ex.org", text: "" },
      "Un [mot](https://ex.org) ici\n",
    ],
    // Texte saisi : il remplace la sélection.
    ["Un ⟦mot⟧ ici\n", { id: "link", href: "a.md", text: "autre" }, "Un [autre](a.md) ici\n"],
    // La sélection garde sa syntaxe Markdown.
    ["Un ⟦**mot**⟧ ici\n", { id: "link", href: "a.md", text: "" }, "Un [**mot**](a.md) ici\n"],
    // Texte vide, sans sélection : l'adresse sert de texte.
    ["Un ‸ ici\n", { id: "link", href: "#titre", text: "" }, "Un [#titre](#titre) ici\n"],
    // Crochets et antislash échappés.
    ["‸\n", { id: "link", href: "a.md", text: "un [x] \\ y" }, "[un \\[x\\] \\\\ y](a.md)\n"],
    [
      "Voir ‸\n",
      { id: "image", src: "img/a%20b.png", alt: "Photo" },
      "Voir ![Photo](img/a%20b.png)\n",
    ],
    // Tableau : en-tête + lignes de données, séparé du texte par une ligne vide.
    [
      "Texte‸\n",
      { id: "table", rows: 2, columns: 2 },
      "Texte\n\n|   |   |\n| --- | --- |\n|   |   |\n|   |   |\n",
    ],
    ["‸\n", { id: "table", rows: 1, columns: 1 }, "|   |\n| --- |\n|   |\n"],
    ["Un ⟦x+1⟧ ici\n", { id: "math", display: "inline" }, "Un $x+1$ ici\n"],
    ["Un ‸ ici\n", { id: "math", display: "inline" }, "Un $$ ici\n"],
    ["Texte‸\n", { id: "math", display: "block" }, "Texte\n\n$$\n\n$$\n"],
    ["⟦a --> b⟧\n", { id: "mermaid" }, "```mermaid\na --> b\n```\n"],
  ])("%j + %j", (spec, command, expected) => {
    check(spec, command, expected);
  });

  it("le tableau inséré est un tableau GFM (l'état « dans un tableau » est vu)", () => {
    setup("‸\n");
    run({ id: "table", rows: 1, columns: 3 });
    expect(editor.getActiveState().inTable).toBe(true);
  });

  it("le curseur va dans la première cellule de l'en-tête", () => {
    setup("Texte‸\n");
    run({ id: "table", rows: 1, columns: 2 });
    const head = view().state.selection.main.head;
    // « |‸  | » : juste après la barre et l'espace de la première cellule.
    expect(editor.getMarkdown().slice(head - 2, head)).toBe("| ");
    expect(editor.getMarkdown().lastIndexOf("\n", head)).toBe("Texte\n\n".length - 1);
  });

  it("formule en bloc : le curseur est sur la ligne vide entre les $$", () => {
    setup("‸\n");
    run({ id: "math", display: "block" });
    expect(editor.getMarkdown()).toBe("$$\n\n$$\n");
    expect(view().state.selection.main.head).toBe(3);
  });

  it("les commandes de lignes / colonnes de tableau n'existent pas en mode brut", () => {
    for (const id of [
      "tableAddRow",
      "tableAddColumn",
      "tableDeleteRow",
      "tableDeleteColumn",
    ] as const) {
      expect(editor.commands.has(id)).toBe(false);
    }
    expect(editor.commands.has("math")).toBe(true);
  });
});
