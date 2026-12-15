// @vitest-environment jsdom
/**
 * F1 : lignes vides en mode formaté (Entrée plusieurs fois). Comportement Markdown
 * standard : les paragraphes vides ne sont pas enregistrés, jamais de `<br />`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor, richRoundTrip } from "../src/editor/rich";
import type { EditorAdapter } from "../src/editor/types";
import { detectRichModeRisks } from "../src/markdown/risks";

let editor: EditorAdapter;
let view: EditorView;
let host: HTMLElement;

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

/** Vraie touche : passe par les raccourcis clavier de ProseMirror (keymap). */
function press(key: string, init: KeyboardEventInit = {}): void {
  view.dom.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }),
  );
}

function type(text: string): void {
  view.dispatch(view.state.tr.insertText(text));
}

/** Curseur juste après la première occurrence de `text`. */
function caretAfter(text: string): void {
  let pos = -1;
  view.state.doc.descendants((node, at) => {
    if (pos >= 0 || !node.isText) return pos < 0;
    const i = node.text?.indexOf(text) ?? -1;
    if (i >= 0) pos = at + i + text.length;
    return false;
  });
  if (pos < 0) throw new Error(`texte introuvable : ${text}`);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
}

describe("F1 : lignes vides (Entrée plusieurs fois)", () => {
  it("Entrée ×2 puis texte : une seule ligne vide, pas de <br />", () => {
    editor.load("Bonjour.\n");
    caretAfter("Bonjour.");
    press("Enter");
    press("Enter");
    type("suite");
    expect(editor.getMarkdown()).toBe("Bonjour.\n\nsuite\n");
  });

  it("Entrée ×3 puis texte : idem", () => {
    editor.load("Bonjour.\n");
    caretAfter("Bonjour.");
    press("Enter");
    press("Enter");
    press("Enter");
    type("suite");
    expect(editor.getMarkdown()).toBe("Bonjour.\n\nsuite\n");
  });

  it("Entrée ×2 sans rien taper : aucune ligne vide en trop avant le paragraphe suivant", () => {
    editor.load("Bonjour.\n\nFin.\n");
    caretAfter("Bonjour.");
    press("Enter");
    press("Enter");
    expect(editor.isModified()).toBe(true);
    expect(editor.getMarkdown()).toBe("Bonjour.\n\nFin.\n");
  });

  it("paragraphe vide en fin de document : aucune ligne ni espace en trop", () => {
    editor.load("Bonjour.\n");
    caretAfter("Bonjour.");
    press("Enter");
    press("Enter");
    expect(editor.getMarkdown()).toBe("Bonjour.\n");
  });

  it("paragraphes vides dans une citation et une liste : supprimés aussi", () => {
    editor.load("> a\n\n- b\n");
    caretAfter("a");
    press("Enter");
    type("c");
    caretAfter("b");
    press("Enter");
    press("Enter");
    const md = editor.getMarkdown();
    expect(md).not.toContain("<br");
    expect(md).toContain("> a\n>\n> c\n");
  });

  it("document contenant <br />, bascule sans édition : identique à l'octet près", () => {
    const source = "Bonjour.\n\n<br />\n\n<br />\n\nsuite\n";
    editor.load(source);
    expect(editor.isModified()).toBe(false);
    expect(editor.getMarkdown()).toBe(source);
  });

  it("après une édition, les lignes <br /> seules disparaissent (normalisation)", () => {
    editor.load("Bonjour.\n\n<br />\n\n<br/>\n\nsuite\n");
    caretAfter("suite");
    type(" !");
    expect(editor.getMarkdown()).toBe("Bonjour.\n\nsuite !\n");
  });

  it("un <br /> à l'intérieur d'un paragraphe n'est pas touché", async () => {
    await expect(richRoundTrip("a<br />b\n")).resolves.toBe("a<br />b\n");
  });

  it("rien de ce que produit MarkLite ne déclenche l'avertissement HTML", () => {
    editor.load("# Titre\n\nTexte.\n\n- un\n- deux\n\n> cité\n");
    for (const anchor of ["Titre", "Texte.", "deux", "cité"]) {
      caretAfter(anchor);
      press("Enter");
      press("Enter");
      press("Enter");
    }
    const md = editor.getMarkdown();
    expect(md).not.toContain("<br");
    expect(detectRichModeRisks(md)).toEqual([]);
  });
});
