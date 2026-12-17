// @vitest-environment jsdom
/**
 * 3.3 : commandes d'édition du mode formaté (vrai Milkdown, DOM simulé).
 * Chaque commande : Markdown produit vérifié, puis UN Ctrl+Z redonne la source
 * exacte (0 octet modifié).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor } from "../src/editor/rich";
import { tableMarkdown } from "../src/editor/raw-commands";
import { isCommandActive, type EditCommand, type EditorAdapter } from "../src/editor/types";
import { expectWithinBudget, measure } from "./helpers/perf";

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;

/** Position (ProseMirror) du texte `needle` (n-ième occurrence). */
/**
 * Position de `needle` dans le document. Cherche dans les suites de nœuds texte
 * contigus : un `$` de l'auteur porte une marque (I1), donc « $5 » peut tenir
 * sur deux nœuds texte voisins.
 */
function posOf(needle: string, nth = 0): number {
  const runs: { start: number; text: string }[] = [];
  view.state.doc.descendants((node, pos) => {
    if (!node.isText) return true;
    const last = runs.at(-1);
    if (last && last.start + last.text.length === pos) last.text += node.text ?? "";
    else runs.push({ start: pos, text: node.text ?? "" });
    return false;
  });
  let seen = 0;
  for (const { start, text } of runs) {
    for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
      if (seen++ === nth) return start + at;
    }
  }
  throw new Error(`« ${needle} » introuvable`);
}

function select(needle: string, toNeedle?: string): void {
  const from = posOf(needle);
  const to = toNeedle ? posOf(toNeedle) + toNeedle.length : from + needle.length;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
}

function caret(needle: string, offset = 0): void {
  view.dispatch(
    view.state.tr.setSelection(TextSelection.create(view.state.doc, posOf(needle) + offset)),
  );
}

function check(md: string, place: () => void, command: EditCommand, expected: string): void {
  editor.load(md);
  place();
  expect(editor.execute(command)).toBe(true);
  expect(editor.getMarkdown()).toBe(expected);
  expect(editor.execute({ id: "undo" })).toBe(true);
  expect(editor.getMarkdown()).toBe(md); // source exacte : 0 octet modifié
  expect(editor.isModified()).toBe(false);
}

beforeEach(async () => {
  host = document.createElement("div");
  document.body.append(host);
  editor = await createRichEditor(host, {
    onView: (v) => {
      view = v;
    },
  });
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

describe("3.3 : mises en forme en ligne", () => {
  it.each<[EditCommand, string]>([
    [{ id: "bold" }, "Un **mot** ici\n"],
    [{ id: "italic" }, "Un *mot* ici\n"],
    [{ id: "strikethrough" }, "Un ~~mot~~ ici\n"],
    [{ id: "inlineCode" }, "Un `mot` ici\n"],
  ])("%j sur une sélection", (command, expected) => {
    check(
      "Un mot ici\n",
      () => {
        select("mot");
      },
      command,
      expected,
    );
  });

  it.each<[string, EditCommand]>([
    ["Un **mot** ici\n", { id: "bold" }],
    ["Un *mot* ici\n", { id: "italic" }],
    ["Un ~~mot~~ ici\n", { id: "strikethrough" }],
    ["Un `mot` ici\n", { id: "inlineCode" }],
  ])("bascule : %j, curseur dans le mot -> marque retirée sur tout le mot", (md, command) => {
    check(
      md,
      () => {
        caret("mot", 1);
      },
      command,
      "Un mot ici\n",
    );
  });

  it("bascule sur une sélection déjà en gras", () => {
    check(
      "Un **mot** ici\n",
      () => {
        select("mot");
      },
      { id: "bold" },
      "Un mot ici\n",
    );
  });
});

describe("3.3 : titres, paragraphe, listes, citation, blocs", () => {
  it.each<[string, string, EditCommand, string]>([
    ["Titre\n", "Titre", { id: "heading", level: 1 }, "# Titre\n"],
    ["Titre\n", "Titre", { id: "heading", level: 6 }, "###### Titre\n"],
    ["## Titre\n", "Titre", { id: "heading", level: 3 }, "### Titre\n"],
    ["## Titre\n", "Titre", { id: "heading", level: 2 }, "Titre\n"],
    ["### Titre\n", "Titre", { id: "paragraph" }, "Titre\n"],
    ["un\n", "un", { id: "bulletList" }, "- un\n"],
    ["un\n", "un", { id: "orderedList" }, "1. un\n"],
    ["un\n", "un", { id: "taskList" }, "- [ ] un\n"],
    ["- un\n", "un", { id: "bulletList" }, "un\n"],
    ["1. un\n", "un", { id: "orderedList" }, "un\n"],
    ["- [ ] un\n", "un", { id: "taskList" }, "un\n"],
    ["1. un\n", "un", { id: "bulletList" }, "- un\n"],
    ["un\n", "un", { id: "blockquote" }, "> un\n"],
    ["> un\n", "un", { id: "blockquote" }, "un\n"],
    ["a = 1\n", "a = 1", { id: "codeBlock", language: "js" }, "```js\na = 1\n```\n"],
    ["```js\na = 1\n```\n", "a = 1", { id: "codeBlock", language: "js" }, "a = 1\n"],
  ])("%j + %j", (md, needle, command, expected) => {
    check(
      md,
      () => {
        caret(needle, 1);
      },
      command,
      expected,
    );
  });

  it("plusieurs paragraphes sélectionnés : liste numérotée", () => {
    check(
      "un\n\ndeux\n",
      () => {
        select("un", "deux");
      },
      { id: "orderedList" },
      "1. un\n2. deux\n",
    );
  });

  it("ligne horizontale", () => {
    editor.load("Texte\n");
    caret("Texte", 5);
    expect(editor.execute({ id: "horizontalRule" })).toBe(true);
    expect(editor.getMarkdown()).toContain("***");
    editor.execute({ id: "undo" });
    expect(editor.getMarkdown()).toBe("Texte\n");
  });
});

describe("3.3 : état actif", () => {
  it.each<[string, string, EditCommand]>([
    ["Un **mot**\n", "mot", { id: "bold" }],
    ["Un *mot*\n", "mot", { id: "italic" }],
    ["Un ~~mot~~\n", "mot", { id: "strikethrough" }],
    ["Un `mot`\n", "mot", { id: "inlineCode" }],
    ["Un [lien](u)\n", "lien", { id: "link", href: "", text: "" }],
    ["## Titre\n", "Titre", { id: "heading", level: 2 }],
    ["Texte\n", "Texte", { id: "paragraph" }],
    ["- élément\n", "élément", { id: "bulletList" }],
    ["1. élément\n", "élément", { id: "orderedList" }],
    ["- [ ] tâche\n", "tâche", { id: "taskList" }],
    ["> cité\n", "cité", { id: "blockquote" }],
    ["```\ncode\n```\n", "code", { id: "codeBlock", language: "" }],
  ])("%j -> %j actif", (md, needle, command) => {
    editor.load(md);
    caret(needle, 1);
    expect(isCommandActive(editor.getActiveState(), command)).toBe(true);
  });

  it("une liste de tâches n'est pas aussi signalée comme liste à puces", () => {
    editor.load("- [ ] tâche\n");
    caret("tâche", 1);
    expect(isCommandActive(editor.getActiveState(), { id: "bulletList" })).toBe(false);
  });

  it("Annuler / Rétablir : disponibilité et effet", () => {
    editor.load("Un mot\n");
    expect(editor.getActiveState().canUndo).toBe(false);
    select("mot");
    editor.execute({ id: "bold" });
    expect(editor.getActiveState().canUndo).toBe(true);
    editor.execute({ id: "undo" });
    expect(editor.getMarkdown()).toBe("Un mot\n");
    expect(editor.getActiveState().canRedo).toBe(true);
    editor.execute({ id: "redo" });
    expect(editor.getMarkdown()).toBe("Un **mot**\n");
  });

  it("une commande n'est jamais fusionnée avec la frappe qui précède", () => {
    editor.load("Mot\n");
    caret("Mot", 3);
    view.dispatch(view.state.tr.insertText("s"));
    select("Mots");
    editor.execute({ id: "bold" });
    editor.execute({ id: "undo" });
    expect(editor.getMarkdown()).toBe("Mots\n"); // la frappe reste
  });

  it("calculer l'état actif ne modifie ni le document ni la révision (règle 3)", () => {
    const md = "Titre\n=====\n\n* **gras** [lien](u)\n";
    editor.load(md);
    caret("gras", 2);
    const revision = editor.revision;
    for (let i = 0; i < 5; i++) editor.getActiveState();
    expect(editor.revision).toBe(revision);
    expect(editor.getMarkdown()).toBe(md);
  });

  it("coût de l'état actif sur 100 Ko : moins de 5 ms par mise à jour (médiane)", async () => {
    const para = "Paragraphe avec du **gras**, de l'*italique* et un [lien](u).\n\n- élément\n\n";
    editor.load(para.repeat(Math.ceil(100_000 / para.length)));
    const target = posOf("gras", 300);
    const times = await measure((i) => {
      view.dispatch(
        view.state.tr.setSelection(TextSelection.create(view.state.doc, target + 1 + (i % 2))),
      );
      editor.getActiveState();
    });
    expectWithinBudget("état actif (formaté) sur 100 Ko", times, { local: 5 });
    expect(editor.getActiveState().active.has("bold")).toBe(true);
  });
});

describe("3.5 à 3.7 : lien, image, tableau, Mermaid (mode formaté)", () => {
  it("lien : la sélection devient le texte du lien", () => {
    check(
      "Un mot ici\n",
      () => {
        select("mot");
      },
      { id: "link", href: "https://ex.org", text: "" },
      "Un [mot](https://ex.org) ici\n",
    );
  });

  it("lien : la mise en forme de la sélection est gardée ; un texte saisi la remplace", () => {
    check(
      "Un **mot** ici\n",
      () => {
        select("mot");
      },
      { id: "link", href: "a.md", text: "" },
      // Même rendu ; Milkdown range les marques dans cet ordre.
      "Un **[mot](a.md)** ici\n",
    );
    check(
      "Un mot ici\n",
      () => {
        select("mot");
      },
      { id: "link", href: "a.md", text: "autre" },
      "Un [autre](a.md) ici\n",
    );
  });

  it("lien sans texte : l'adresse sert de texte ; crochets échappés", () => {
    check(
      "Un  ici\n",
      () => {
        caret("Un ", 3);
      },
      { id: "link", href: "#t", text: "" },
      "Un [#t](#t) ici\n",
    );
    check(
      "Un  ici\n",
      () => {
        caret("Un ", 3);
      },
      { id: "link", href: "a.md", text: "[x]" },
      "Un [\\[x\\]](a.md) ici\n",
    );
  });

  it("image", () => {
    check(
      "Voir  ici\n",
      () => {
        caret("Voir ", 5);
      },
      { id: "image", src: "img/a%20b.png", alt: "Photo" },
      "Voir ![Photo](img/a%20b.png) ici\n",
    );
  });

  it("tableau : inséré après le paragraphe, jamais au milieu, sans alignement", () => {
    check(
      "Texte\n",
      () => {
        caret("Texte", 2);
      },
      { id: "table", rows: 2, columns: 2 },
      "Texte\n\n|   |   |\n| - | - |\n|   |   |\n|   |   |\n",
    );
    expect(editor.getActiveState().inTable).toBe(false);
  });

  it("tableau : le curseur est dans la première cellule de l'en-tête", () => {
    editor.load("Texte\n");
    caret("Texte", 5);
    editor.execute({ id: "table", rows: 1, columns: 2 });
    expect(editor.getActiveState().inTable).toBe(true);
    expect(view.state.selection.$from.parent.type.name).toBe("paragraph");
    expect(view.state.selection.$from.node(-1).type.name).toBe("table_header");
  });

  it("le tableau écrit par le mode brut est un tableau GFM valide (1x1 à 50x20)", () => {
    for (const [rows, columns] of [
      [1, 1],
      [3, 4],
      [50, 20],
    ] as const) {
      editor.load(`${tableMarkdown(rows, columns)}\n`);
      const table = view.state.doc.firstChild;
      expect(table?.type.name).toBe("table");
      expect(table?.childCount).toBe(rows + 1);
      expect(table?.firstChild?.childCount).toBe(columns);
    }
  });

  const ALIGNED = "| a | b |\n| :-: | --: |\n| 1 | 2 |\n| 3 | 4 |\n";

  it("ajout de ligne : les alignements des colonnes sont conservés", () => {
    check(
      ALIGNED,
      () => {
        caret("1");
      },
      { id: "tableAddRow" },
      "|  a  |  b |\n| :-: | -: |\n|  1  |  2 |\n|     |    |\n|  3  |  4 |\n",
    );
  });

  it("ajout de colonne : alignements existants conservés, nouvelle colonne sans alignement", () => {
    check(
      ALIGNED,
      () => {
        caret("a");
      },
      { id: "tableAddColumn" },
      "|  a  |   |  b |\n| :-: | - | -: |\n|  1  |   |  2 |\n|  3  |   |  4 |\n",
    );
  });

  it("suppression de ligne et de colonne : alignements restants conservés", () => {
    check(
      ALIGNED,
      () => {
        caret("3");
      },
      { id: "tableDeleteRow" },
      "|  a  |  b |\n| :-: | -: |\n|  1  |  2 |\n",
    );
    check(
      ALIGNED,
      () => {
        caret("a");
      },
      { id: "tableDeleteColumn" },
      "|  b |\n| -: |\n|  2 |\n|  4 |\n",
    );
  });

  it("refus : supprimer l'en-tête ou la dernière colonne", () => {
    editor.load(ALIGNED);
    caret("a");
    expect(editor.execute({ id: "tableDeleteRow" })).toBe(false);
    editor.load("| a |\n| - |\n| 1 |\n");
    caret("1");
    expect(editor.execute({ id: "tableDeleteColumn" })).toBe(false);
    expect(editor.isModified()).toBe(false);
  });

  it("5.4 : la dernière ligne de données se supprime, le tableau reste valide (en-tête seul)", () => {
    editor.load("| a |\n| - |\n| 1 |\n");
    caret("1");
    expect(editor.execute({ id: "tableDeleteRow" })).toBe(true);
    expect(editor.getMarkdown()).toBe("| a |\n| - |\n");
  });

  it("hors d'un tableau, les commandes de lignes / colonnes ne font rien", () => {
    editor.load("Texte\n");
    caret("Texte");
    for (const id of [
      "tableAddRow",
      "tableAddColumn",
      "tableDeleteRow",
      "tableDeleteColumn",
    ] as const) {
      expect(editor.execute({ id })).toBe(false);
    }
    expect(editor.isModified()).toBe(false);
  });

  it("Mermaid : bloc de code de langage mermaid (nouveau ou bloc existant)", () => {
    check(
      "a --> b\n",
      () => {
        caret("a");
      },
      { id: "mermaid" },
      "```mermaid\na --> b\n```\n",
    );
    check(
      "```js\na --> b\n```\n",
      () => {
        caret("a");
      },
      { id: "mermaid" },
      "```mermaid\na --> b\n```\n",
    );
  });

  it("5.2 : les formules sont proposées en mode formaté (limite de la phase 3 levée)", () => {
    expect(editor.commands.has("math")).toBe(true);
    editor.load("Aire x^2 ici\n");
    select("x^2");
    expect(editor.execute({ id: "math", display: "inline" })).toBe(true);
    expect(editor.getMarkdown()).toBe("Aire $x^2$ ici\n");
    editor.load("Texte\n\nSuite\n");
    select("Texte");
    expect(editor.execute({ id: "math", display: "block" })).toBe(true);
    expect(editor.getMarkdown()).toBe("$$\nTexte\n$$\n\nSuite\n");
  });

  it("3.7 : aucune commande du mode formaté ne produit de « \\$ »", () => {
    const source = "Prix : $5 et $x$ ici\n\n- un $\n\n| a | $ |\n| - | - |\n| 1 | 2 |\n";
    const commands: EditCommand[] = [
      { id: "paragraph" },
      { id: "heading", level: 2 },
      { id: "bold" },
      { id: "italic" },
      { id: "strikethrough" },
      { id: "inlineCode" },
      { id: "bulletList" },
      { id: "orderedList" },
      { id: "taskList" },
      { id: "blockquote" },
      { id: "codeBlock", language: "" },
      { id: "horizontalRule" },
      { id: "link", href: "https://ex.org", text: "$" },
      { id: "image", src: "a.png", alt: "$" },
      { id: "table", rows: 1, columns: 2 },
      { id: "mermaid" },
    ];
    for (const command of commands) {
      editor.load(source);
      select("$5");
      editor.execute(command);
      expect(editor.getMarkdown(), JSON.stringify(command)).not.toContain("\\$");
    }
    for (const id of ["tableAddRow", "tableAddColumn", "tableDeleteColumn"] as const) {
      editor.load(source);
      caret("1");
      expect(editor.execute({ id })).toBe(true);
      expect(editor.getMarkdown(), id).not.toContain("\\$");
    }
  });
});

describe("point mineur : marqueur des nouvelles listes à puces", () => {
  it("une nouvelle liste s'écrit avec « - »", () => {
    check(
      "un\n",
      () => {
        caret("un");
      },
      { id: "bulletList" },
      "- un\n",
    );
  });

  it("une liste existante garde son marqueur, même après une édition", () => {
    editor.load("* a\n* b\n\n+ c\n\nd\n");
    caret("d");
    editor.execute({ id: "bulletList" });
    expect(editor.getMarkdown()).toBe("* a\n* b\n\n+ c\n\n- d\n");
  });
});

describe("point mineur : mise en forme d'une ponctuation collée à un mot", () => {
  // Comportement documenté (fixture 11, tableau des normalisations), pas corrigé :
  // `entier*.*` ne serait pas de l'italique en CommonMark ; Milkdown écrit donc la
  // lettre précédente en entité. Le rendu est correct, la source moins lisible.
  it("italique sur le seul « . » de « entier. »", () => {
    editor.load("Un nombre entier.\n");
    const at = posOf("entier.") + "entier".length;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at, at + 1)));
    expect(editor.execute({ id: "italic" })).toBe(true);
    expect(editor.getMarkdown()).toBe("Un nombre entie&#x72;*.*\n");
  });
});
