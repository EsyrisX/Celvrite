// @vitest-environment jsdom
/**
 * 5.4 : tableaux du mode formaté. Alignement des colonnes, raccourcis de lignes et
 * colonnes, Tab dans la dernière cellule, barres verticales, garanties GFM (même
 * nombre de cellules par ligne, aucune ligne ni colonne vide ajoutée sans action),
 * tableau d'en-tête seul.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor, richRoundTrip } from "../src/editor/rich";
import type { EditorAdapter } from "../src/editor/types";

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;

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

/** Place le curseur après la première occurrence de `text` dans le document. */
function caretAfter(text: string): void {
  let found = -1;
  view.state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (node.isText && node.text?.includes(text))
      found = pos + (node.text.indexOf(text) + text.length);
    return true;
  });
  if (found === -1) throw new Error(`« ${text} » introuvable`);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, found)));
}

function press(init: KeyboardEventInit): void {
  view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }),
  );
}

/** Lignes du tableau Markdown (`| ... |`) et leur nombre de cellules. */
function cellCounts(markdown: string): number[] {
  return markdown
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) => line.replaceAll("\\|", "").split("|").length - 2);
}

/** Tableau GFM valide : même nombre de cellules sur chaque ligne, relu à l'identique. */
async function expectValidGfm(markdown: string): Promise<void> {
  const counts = cellCounts(markdown);
  expect(counts.length).toBeGreaterThanOrEqual(2);
  expect(new Set(counts).size, markdown).toBe(1);
  expect(await richRoundTrip(markdown)).toBe(markdown);
}

const TABLE = "| a | b |\n| - | - |\n| 1 | 2 |\n";

describe("5.4 : alignement des colonnes", () => {
  it("l'alignement existant est relu et conservé (avec ou sans édition)", async () => {
    const source =
      "| gauche | centre | droite | aucun |\n| :----- | :----: | -----: | ----- |\n| 1      |    2   |      3 | 4     |\n";
    editor.load(source);
    expect(editor.getMarkdown()).toBe(source);
    expect(await richRoundTrip(source)).toBe(source);
    caretAfter("centre");
    expect(editor.getActiveState().tableAlign).toBe("center");
    caretAfter("aucun");
    expect(editor.getActiveState().tableAlign).toBeNull();
  });

  it("gauche, centre, droite écrits :--, :-:, --: ; un second clic retire l'alignement", async () => {
    const source = "| titre | b |\n| ----- | - |\n| 1     | 2 |\n";
    editor.load(source);
    caretAfter("titre");
    expect(editor.execute({ id: "tableAlign", align: "left" })).toBe(true);
    expect(editor.getMarkdown()).toBe("| titre | b |\n| :---- | - |\n| 1     | 2 |\n");
    expect(editor.getActiveState().tableAlign).toBe("left");
    editor.execute({ id: "tableAlign", align: "center" });
    expect(editor.getMarkdown()).toBe("| titre | b |\n| :---: | - |\n|   1   | 2 |\n");
    editor.execute({ id: "tableAlign", align: "right" });
    expect(editor.getMarkdown()).toBe("| titre | b |\n| ----: | - |\n|     1 | 2 |\n");
    editor.execute({ id: "tableAlign", align: "right" });
    expect(editor.getMarkdown()).toBe(source);
    await expectValidGfm(editor.getMarkdown());
  });

  it("hors tableau : la commande ne fait rien", () => {
    editor.load(`Texte\n\n${TABLE}`);
    caretAfter("Texte");
    expect(editor.execute({ id: "tableAlign", align: "left" })).toBe(false);
    expect(editor.getActiveState().tableAlign).toBeNull();
  });
});

describe("5.4 : raccourcis", () => {
  it("Ctrl+Maj+Entrée ajoute une ligne sous la ligne courante, curseur dedans", async () => {
    editor.load(TABLE);
    caretAfter("1");
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    view.dispatch(view.state.tr.insertText("x"));
    expect(editor.getMarkdown()).toBe("| a | b |\n| - | - |\n| 1 | 2 |\n| x |   |\n");
    await expectValidGfm(editor.getMarkdown());
  });

  it("Ctrl+Maj+Retour arrière supprime la ligne ; refusé sur l'en-tête", async () => {
    editor.load("| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |\n");
    caretAfter("1");
    press({ key: "Backspace", ctrlKey: true, shiftKey: true });
    expect(editor.getMarkdown()).toBe("| a | b |\n| - | - |\n| 3 | 4 |\n");
    caretAfter("a");
    press({ key: "Backspace", ctrlKey: true, shiftKey: true });
    expect(editor.getMarkdown()).toBe("| a | b |\n| - | - |\n| 3 | 4 |\n");
    await expectValidGfm(editor.getMarkdown());
  });

  it("Ctrl+Alt+Entrée ajoute une colonne sans alignement ; Ctrl+Alt+Retour arrière la supprime", async () => {
    editor.load("| a | b |\n| :- | -: |\n| 1 | 2 |\n");
    caretAfter("a");
    press({ key: "Enter", ctrlKey: true, altKey: true });
    expect(editor.getMarkdown()).toBe("| a  |   |  b |\n| :- | - | -: |\n| 1  |   |  2 |\n");
    await expectValidGfm(editor.getMarkdown());
    caretAfter("b");
    press({ key: "Backspace", ctrlKey: true, altKey: true });
    expect(editor.getMarkdown()).toBe("| a  |   |\n| :- | - |\n| 1  |   |\n");
    await expectValidGfm(editor.getMarkdown());
  });

  it("hors d'un tableau, les raccourcis ne font rien", () => {
    const source = `Texte\n\n${TABLE}`;
    editor.load(source);
    caretAfter("Texte");
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    press({ key: "Enter", ctrlKey: true, altKey: true });
    press({ key: "Backspace", ctrlKey: true, shiftKey: true });
    press({ key: "Backspace", ctrlKey: true, altKey: true });
    expect(editor.getMarkdown()).toBe(source);
  });
});

describe("5.4 : Tab", () => {
  it("dans la dernière cellule, Tab crée une ligne et y place le curseur", async () => {
    editor.load(TABLE);
    caretAfter("2");
    press({ key: "Tab" });
    view.dispatch(view.state.tr.insertText("x"));
    expect(editor.getMarkdown()).toBe("| a | b |\n| - | - |\n| 1 | 2 |\n| x |   |\n");
    await expectValidGfm(editor.getMarkdown());
  });

  it("ailleurs, Tab passe à la cellule suivante sans rien ajouter", () => {
    editor.load(TABLE);
    caretAfter("1");
    press({ key: "Tab" });
    // Comportement de ProseMirror : le contenu de la cellule suivante est sélectionné.
    view.dispatch(view.state.tr.insertText("x"));
    expect(editor.getMarkdown()).toBe("| a | b |\n| - | - |\n| 1 | x |\n");
  });
});

describe("5.4 : barres verticales", () => {
  it("\\| dans une cellule et dans du code en ligne : conservés après une édition", async () => {
    const source = "| a      | b        |\n| ------ | -------- |\n| x \\| y | `a\\|b`   |\n";
    expect(await richRoundTrip(source)).toBe(
      "| a      | b        |\n| ------ | -------- |\n| x \\| y | `a\\|b`   |\n"
        .replace("`a\\|b`   |", "`a\\|b` |")
        .replace("| b        |", "| b      |")
        .replace("| -------- |", "| ------ |"),
    );
    const once = await richRoundTrip(source);
    expect(await richRoundTrip(once)).toBe(once);
    expect(once).toContain("x \\| y");
    expect(once).toContain("`a\\|b`");
  });

  it("un | tapé dans une cellule est écrit \\| et ne casse jamais le tableau", async () => {
    editor.load(TABLE);
    caretAfter("1");
    view.dispatch(view.state.tr.insertText("|z|"));
    const out = editor.getMarkdown();
    expect(out).toContain("1\\|z\\|");
    await expectValidGfm(out);
  });

  it("un | tapé dans du code en ligne d'une cellule aussi", async () => {
    editor.load("| a | b |\n| - | - |\n| `ce` | 2 |\n");
    caretAfter("c"); // au milieu du code : le texte tapé reste du code
    view.dispatch(view.state.tr.insertText("|d"));
    const out = editor.getMarkdown();
    expect(out).toContain("`c\\|de`");
    await expectValidGfm(out);
  });
});

describe("5.4 : garanties", () => {
  it("tableau non modifié : rien ne change (sans édition), seulement le réalignement (avec)", () => {
    const source = "Texte\n\n| a | longue |\n|:-|-:|\n| 1 | 2 |\n";
    editor.load(source);
    expect(editor.getMarkdown()).toBe(source);
    caretAfter("Texte");
    view.dispatch(view.state.tr.insertText("!"));
    expect(editor.getMarkdown()).toBe(
      "Texte!\n\n| a  | longue |\n| :- | -----: |\n| 1  |      2 |\n",
    );
  });

  it("régression : taper dans l'en-tête d'un tableau sans ligne de données n'ajoute pas de ligne vide", async () => {
    editor.load("Texte\n\n| a | b |\n| - | - |\n");
    caretAfter("a");
    view.dispatch(view.state.tr.insertText("Z"));
    expect(editor.getMarkdown()).toBe("Texte\n\n| aZ | b |\n| -- | - |\n");
    expect(await richRoundTrip("| a | b |\n| - | - |\n")).toBe("| a | b |\n| - | - |\n");
  });

  it("tableau d'en-tête seul : taper dans sa ligne d'attente l'écrit", async () => {
    editor.load("| a | b |\n| :- | - |\n");
    const row = host.querySelector("tr[data-placeholder]");
    expect(row).not.toBeNull();
    // Première cellule de la ligne d'attente.
    let pos = -1;
    view.state.doc.descendants((node, p) => {
      if (pos === -1 && node.type.name === "table_row") pos = p + 3;
      return pos === -1;
    });
    view.dispatch(view.state.tr.insertText("x", pos));
    expect(editor.getMarkdown()).toBe("| a  | b |\n| :- | - |\n| x  |   |\n");
    await expectValidGfm(editor.getMarkdown());
  });

  it("supprimer la dernière ligne de données laisse un tableau d'en-tête seul, valide", async () => {
    editor.load(`Avant\n\n${TABLE}\nAprès\n`);
    caretAfter("1");
    expect(editor.execute({ id: "tableDeleteRow" })).toBe(true);
    expect(editor.getMarkdown()).toBe("Avant\n\n| a | b |\n| - | - |\n\nAprès\n");
    expect(await richRoundTrip("| a | b |\n| - | - |\n")).toBe("| a | b |\n| - | - |\n");
    // Plus rien à supprimer.
    expect(editor.execute({ id: "tableDeleteRow" })).toBe(false);
    // Une ligne ajoutée ensuite est une vraie ligne (la ligne d'attente).
    expect(editor.execute({ id: "tableAddRow" })).toBe(true);
    view.dispatch(view.state.tr.insertText("y"));
    expect(editor.getMarkdown()).toBe("Avant\n\n| a | b |\n| - | - |\n| y |   |\n\nAprès\n");
  });

  it("Tab dans la dernière cellule de la ligne d'attente : elle devient vraie, une ligne suit", async () => {
    editor.load("| a | b |\n| - | - |\n");
    let last = -1;
    view.state.doc.descendants((node, p) => {
      if (node.type.name === "table_row") last = p + node.nodeSize - 3; // fin de la dernière cellule
      return true;
    });
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, last)));
    press({ key: "Tab" });
    view.dispatch(view.state.tr.insertText("z"));
    expect(editor.getMarkdown()).toBe("| a | b |\n| - | - |\n|   |   |\n| z |   |\n");
    await expectValidGfm(editor.getMarkdown());
  });

  it("supprimer la dernière colonne est refusé (le tableau reste)", () => {
    const source = "| a |\n| - |\n| 1 |\n";
    editor.load(source);
    caretAfter("1");
    expect(editor.execute({ id: "tableDeleteColumn" })).toBe(false);
    press({ key: "Backspace", ctrlKey: true, altKey: true });
    expect(editor.getMarkdown()).toBe(source);
  });

  it("suite d'opérations : toujours un tableau GFM valide", async () => {
    editor.load(TABLE);
    caretAfter("1");
    const steps: (() => unknown)[] = [
      () => editor.execute({ id: "tableAddRow" }),
      () => editor.execute({ id: "tableAddColumn" }),
      () => editor.execute({ id: "tableAlign", align: "center" }),
      () => editor.execute({ id: "tableDeleteRow" }),
      () => editor.execute({ id: "tableDeleteRow" }),
      () => editor.execute({ id: "tableDeleteColumn" }),
      () => editor.execute({ id: "tableAddRow" }),
      () => {
        press({ key: "Tab" });
      },
    ];
    for (const step of steps) {
      step();
      await expectValidGfm(editor.getMarkdown());
    }
  });
});
