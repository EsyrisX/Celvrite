// @vitest-environment jsdom
/**
 * Intégration : vraie session avec CodeMirror ET Milkdown (DOM simulé).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EditorView } from "@codemirror/view";
import { undo } from "@codemirror/commands";
import type { EditorView as PmView } from "@milkdown/kit/prose/view";
import { createRawEditor } from "../src/editor/raw";
import { createRichEditor } from "../src/editor/rich";
import { DocumentSession } from "../src/state/session";

const SOURCE = readFileSync(
  join(import.meta.dirname, "fixtures", "04-alternative-syntax.md"),
  "utf8",
);

let host: HTMLElement;
let session: DocumentSession;
let pm: PmView | null;

function cm(): EditorView {
  const view = EditorView.findFromDOM(host);
  if (!view) throw new Error("CodeMirror introuvable");
  return view;
}

function richView(): PmView {
  if (!pm) throw new Error("Milkdown pas encore chargé");
  return pm;
}

function typeInRich(text: string): void {
  const view = richView();
  const first = view.state.doc.firstChild;
  if (!first) throw new Error("document vide");
  view.dispatch(view.state.tr.insertText(text, first.nodeSize - 1));
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  pm = null;
  session = new DocumentSession(createRawEditor(host), () =>
    createRichEditor(host, {
      onView: (v) => {
        pm = v;
      },
    }),
  );
});

afterEach(() => {
  host.remove();
});

describe("session réelle (CodeMirror + Milkdown)", () => {
  it("édition en mode formaté : le brut reçoit la version normalisée, Ctrl+Z la retire", async () => {
    session.load(SOURCE);
    await session.setMode("rich");
    typeInRich(" modifié");
    expect(session.isModified()).toBe(true);
    await session.setMode("raw");
    const markdown = session.getMarkdown();
    expect(markdown.startsWith("# Titre souligné modifié\n")).toBe(true);
    expect(session.isModified()).toBe(true);
    // Un seul Ctrl+Z en mode brut annule tout ce qui venait du mode formaté.
    undo(cm());
    expect(session.getMarkdown()).toBe(SOURCE);
    expect(session.isModified()).toBe(false);
  });

  it("enregistré en mode formaté : retour en brut sans « modifié »", async () => {
    session.load(SOURCE);
    await session.setMode("rich");
    typeInRich("!");
    const snap = session.snapshot();
    session.markSaved(snap.marker);
    expect(session.isModified()).toBe(false);
    await session.setMode("raw");
    expect(session.getMarkdown()).toBe(snap.content);
    expect(session.isModified()).toBe(false);
  });

  it("édition en brut puis mode formaté : reste « modifié »", async () => {
    session.load(SOURCE);
    cm().dispatch({ changes: { from: 0, insert: "Avant " } });
    await session.setMode("rich");
    expect(session.isModified()).toBe(true);
    expect(richView().state.doc.firstChild?.textContent).toBe("Avant Titre souligné");
  });

  it("le curseur suit le bloc d'un mode à l'autre", async () => {
    session.load("# Un\n\nDeux\n\n- trois\n\nQuatre\n");
    cm().dispatch({ selection: { anchor: session.getMarkdown().indexOf("Quatre") } });
    await session.setMode("rich");
    expect(richView().state.selection.$from.index(0)).toBe(3);
    await session.setMode("raw");
    // Retour sans édition : CodeMirror n'a pas été touché, le curseur est intact.
    expect(cm().state.selection.main.head).toBe(session.getMarkdown().indexOf("Quatre"));
  });

  it("cocher une case en mode formaté est une modification enregistrable", async () => {
    session.load("- [ ] à faire\n");
    await session.setMode("rich");
    host.querySelector<HTMLInputElement>("input[type=checkbox]")?.click();
    expect(session.isModified()).toBe(true);
    expect(session.snapshot().content).toBe("- [x] à faire\n");
  });
});
