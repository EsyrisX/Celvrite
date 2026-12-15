// @vitest-environment jsdom
/**
 * F1 : lignes vides en mode formaté (Entrée plusieurs fois). Comportement Markdown
 * standard : les paragraphes vides ne sont pas enregistrés, jamais de `<br />`.
 * F2 : Maj+Entrée sans effet dans un titre ou une cellule de tableau.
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

describe("F2 : Maj+Entrée dans un titre ou une cellule de tableau", () => {
  it("titre : aucune action, le titre reste un titre ATX", () => {
    editor.load("# Titre\n");
    caretAfter("Tit");
    const before = view.state.doc;
    press("Enter", { shiftKey: true });
    expect(view.state.doc.eq(before)).toBe(true);
    type("x");
    expect(editor.getMarkdown()).toBe("# Titxre\n");
  });

  it("cellule de tableau : aucune action (pas de saut perdu ni de texte collé)", () => {
    editor.load("| a | b |\n| - | - |\n| x | y |\n");
    caretAfter("x");
    const before = view.state.doc;
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    view.dom.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(view.state.doc.eq(before)).toBe(true);
    expect(editor.isModified()).toBe(false);
    expect(editor.getMarkdown()).toBe("| a | b |\n| - | - |\n| x | y |\n");
  });

  it("paragraphe, liste, citation : Maj+Entrée produit toujours un saut de ligne « \\ »", () => {
    editor.load("Para\n\n- item\n\n> cite\n");
    for (const anchor of ["Para", "item", "cite"]) {
      caretAfter(anchor);
      press("Enter", { shiftKey: true });
      type("2");
    }
    expect(editor.getMarkdown()).toBe("Para\\\n2\n\n- item\\\n  2\n\n> cite\\\n> 2\n");
  });
});
