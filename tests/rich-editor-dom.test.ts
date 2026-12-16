// @vitest-environment jsdom
/**
 * Adaptateur Milkdown réel (`createRichEditor`) dans un DOM simulé.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EditorView } from "@milkdown/kit/prose/view";
import { undo } from "@milkdown/kit/prose/history";
import { createRichEditor } from "../src/editor/rich";
import type { EditorAdapter } from "../src/editor/types";
import { expectWithinBudget, measure } from "./helpers/perf";

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;

/** Simule une frappe à la fin du premier bloc de texte. */
function typeInFirstBlock(text: string): void {
  const first = view.state.doc.firstChild;
  if (!first) throw new Error("document vide");
  const end = first.nodeSize - 1;
  view.dispatch(view.state.tr.insertText(text, end));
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

// Markdown volontairement « non canonique » : Milkdown le réécrirait autrement.
const SOURCE = "Titre\n=====\n\n* puce\n\n---\n\nligne  \ndure";

describe("createRichEditor", () => {
  it("sans édition, renvoie la source à l'octet près", () => {
    editor.load(SOURCE);
    expect(editor.getMarkdown()).toBe(SOURCE);
    expect(editor.snapshot().content).toBe(SOURCE);
    expect(editor.isModified()).toBe(false);
  });

  it("la normalisation automatique (identifiants de titres) n'est pas une modification", () => {
    editor.load("# Même\n\n# Même\n");
    const r = editor.revision;
    // Les identifiants ont bien été calculés par Milkdown...
    expect(host.querySelectorAll("h1[id]").length).toBe(2);
    // ... sans compter comme une édition.
    expect(editor.revision).toBe(r);
    expect(editor.getMarkdown()).toBe("# Même\n\n# Même\n");
  });

  it("après une édition, sérialise (avec normalisations) et devient modifié", () => {
    editor.load(SOURCE);
    const r = editor.revision;
    typeInFirstBlock("!");
    expect(editor.revision).toBe(r + 1);
    expect(editor.isModified()).toBe(true);
    expect(editor.getMarkdown()).toBe("# Titre!\n\n* puce\n\n***\n\nligne\\\ndure\n");
  });

  it("Ctrl+Z jusqu'à l'état initial redonne la source exacte et « non modifié »", () => {
    editor.load(SOURCE);
    typeInFirstBlock("!");
    undo(view.state, view.dispatch);
    expect(editor.getMarkdown()).toBe(SOURCE);
    expect(editor.isModified()).toBe(false);
  });

  it("matches reconnaît le même contenu malgré les identifiants de titres", () => {
    editor.load("# Titre\n\nTexte\n");
    typeInFirstBlock("X");
    expect(editor.matches("# Titre\n\nTexte\n")).toBe(false);
    expect(editor.matches("# TitreX\n\nTexte\n")).toBe(true);
  });

  it("isModified à chaque frappe ne réanalyse pas le Markdown enregistré (performance)", async () => {
    const big = "# Titre\n\nParagraphe de texte.\n\n".repeat(2000); // ~70 Ko
    editor.load(big);
    typeInFirstBlock("x"); // premier appel : comparaison directe au document source
    const times = await measure(
      () => {
        typeInFirstBlock("y");
        editor.isModified();
      },
      { samples: 15 },
    );
    // Sans le raccourci, chaque appel réanalyserait ~70 Ko (des centaines de ms).
    expectWithinBudget("frappe + isModified sur 70 Ko", times, { local: 100, ci: 200 });
    expect(editor.isModified()).toBe(true);
  });

  it("setMarkdown ne marque pas enregistré et peut vider l'historique", () => {
    editor.load("a\n");
    editor.setMarkdown("b\n", { resetHistory: true });
    expect(editor.isModified()).toBe(true);
    expect(undo(view.state, view.dispatch)).toBe(false);
  });

  it("plusieurs abonnés", () => {
    editor.load("a\n");
    let a = 0;
    let b = 0;
    const off = editor.onChange(() => (a += 1));
    editor.onChange(() => (b += 1));
    typeInFirstBlock("x");
    off();
    typeInFirstBlock("y");
    expect([a, b]).toEqual([1, 2]);
  });

  it("curseur : bloc de premier niveau", () => {
    editor.load("# T\n\npara\n\n- a\n- b\n\nfin\n");
    editor.setCursorHint({ block: 2, fraction: 0 });
    expect(editor.getCursorHint().block).toBe(2);
    editor.setCursorHint({ block: 99, fraction: 1 });
    expect(editor.getCursorHint().block).toBe(3);
  });

  it("les cases des listes de tâches sont de vraies cases à cocher", () => {
    editor.load("- [ ] à faire\n- [x] fait\n");
    const boxes = host.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
    expect([...boxes].map((b) => b.checked)).toEqual([false, true]);
  });

  it("un clic sur un lien ne navigue pas", () => {
    editor.load("[lien](https://example.com)\n");
    const link = host.querySelector("a");
    expect(link).not.toBeNull();
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    link?.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("le HTML brut est affiché comme texte, jamais interprété", () => {
    editor.load('<img src=x onerror="alert(1)">\n\nTexte <b>gras</b>\n');
    expect(host.querySelector("img[src=x]")).toBeNull();
    expect(host.querySelector(".ml-rich b")).toBeNull();
    expect(editor.getMarkdown()).toBe('<img src=x onerror="alert(1)">\n\nTexte <b>gras</b>\n');
  });
});
