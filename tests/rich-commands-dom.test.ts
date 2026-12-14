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
import { isCommandActive, type EditCommand, type EditorAdapter } from "../src/editor/types";

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;

/** Position (ProseMirror) du texte `needle` (n-ième occurrence). */
function posOf(needle: string, nth = 0): number {
  let found = -1;
  let seen = 0;
  view.state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (!node.isText) return true;
    const text = node.text ?? "";
    for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
      if (seen++ === nth) {
        found = pos + at;
        return false;
      }
    }
    return true;
  });
  if (found === -1) throw new Error(`« ${needle} » introuvable`);
  return found;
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
    ["un\n", "un", { id: "bulletList" }, "* un\n"],
    ["un\n", "un", { id: "orderedList" }, "1. un\n"],
    ["un\n", "un", { id: "taskList" }, "* [ ] un\n"],
    ["- un\n", "un", { id: "bulletList" }, "un\n"],
    ["1. un\n", "un", { id: "orderedList" }, "un\n"],
    ["- [ ] un\n", "un", { id: "taskList" }, "un\n"],
    ["1. un\n", "un", { id: "bulletList" }, "* un\n"],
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

  it("coût de l'état actif sur 100 Ko : moins de 5 ms par mise à jour", () => {
    const para = "Paragraphe avec du **gras**, de l'*italique* et un [lien](u).\n\n- élément\n\n";
    editor.load(para.repeat(Math.ceil(100_000 / para.length)));
    const target = posOf("gras", 300);
    const rounds = 50;
    const start = performance.now();
    for (let i = 0; i < rounds; i++) {
      view.dispatch(
        view.state.tr.setSelection(TextSelection.create(view.state.doc, target + 1 + (i % 2))),
      );
      editor.getActiveState();
    }
    expect((performance.now() - start) / rounds).toBeLessThan(5);
    expect(editor.getActiveState().active.has("bold")).toBe(true);
  });
});
