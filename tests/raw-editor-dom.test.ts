// @vitest-environment jsdom
/**
 * Tests de l'adaptateur CodeMirror réel (`createRawEditor`), dans un DOM simulé.
 * L'environnement jsdom n'est activé que pour ce fichier (commentaire ci-dessus) :
 * les autres tests restent en environnement Node, plus rapide.
 *
 * Les éditions passent par l'API publique de CodeMirror (`EditorView.findFromDOM`,
 * `dispatch`, commande `undo`) : c'est exactement ce que produit une frappe au clavier.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EditorView } from "@codemirror/view";
import { undo, redo } from "@codemirror/commands";
import { createRawEditor } from "../src/editor/raw";
import type { EditorAdapter } from "../src/editor/types";

let host: HTMLElement;
let editor: EditorAdapter;
let notifications: boolean[];

function view(): EditorView {
  const v = EditorView.findFromDOM(host);
  if (!v) throw new Error("EditorView introuvable");
  return v;
}

function typeAtEnd(text: string): void {
  const v = view();
  v.dispatch({ changes: { from: v.state.doc.length, insert: text }, userEvent: "input.type" });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  editor = createRawEditor(host);
  notifications = [];
  editor.onModifiedChange((m) => notifications.push(m));
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

describe("createRawEditor", () => {
  it("load remplace le contenu sans le marquer modifié", () => {
    editor.load("# Titre\n\nTexte");
    expect(editor.snapshot().content).toBe("# Titre\n\nTexte");
    expect(notifications).toEqual([]);
  });

  it("notifie une seule fois le passage à « modifié », puis le retour", () => {
    editor.load("a");
    typeAtEnd("b");
    typeAtEnd("c");
    expect(notifications).toEqual([true]);
    const { marker } = editor.snapshot();
    editor.markSaved(marker);
    expect(notifications).toEqual([true, false]);
  });

  it("Ctrl+Z jusqu'à la version enregistrée remet l'état non modifié", () => {
    editor.load("a");
    typeAtEnd("b");
    expect(notifications).toEqual([true]);
    expect(undo(view())).toBe(true);
    expect(editor.snapshot().content).toBe("a");
    expect(notifications).toEqual([true, false]);
    redo(view());
    expect(notifications).toEqual([true, false, true]);
  });

  it("load démarre un nouvel historique : Ctrl+Z ne revient pas au fichier précédent", () => {
    editor.load("premier");
    editor.load("second");
    expect(undo(view())).toBe(false);
    expect(editor.snapshot().content).toBe("second");
  });

  it("markSaved d'un ancien snapshot laisse le document modifié", () => {
    editor.load("a");
    typeAtEnd("b");
    const old = editor.snapshot();
    typeAtEnd("c"); // frappe pendant l'écriture disque
    editor.markSaved(old.marker);
    expect(notifications).toEqual([true]);
    // Revenir exactement à la version enregistrée (ici en effaçant « c ») la rend
    // « non modifiée ». (Un Ctrl+Z annulerait « b » et « c » ensemble : CodeMirror
    // regroupe les frappes rapprochées dans un même pas d'historique.)
    const v = view();
    v.dispatch({ changes: { from: 2, to: 3 }, userEvent: "delete.backward" });
    expect(editor.snapshot().content).toBe("ab");
    expect(notifications).toEqual([true, false]);
  });

  it("markSaved ignore un repère qui ne vient pas de CodeMirror", () => {
    editor.load("a");
    typeAtEnd("b");
    editor.markSaved("pas un Text");
    expect(notifications).toEqual([true]);
  });

  it("le contenu sort toujours avec des fins de ligne LF", () => {
    editor.load("a\nb");
    expect(editor.snapshot().content).toBe("a\nb");
  });
});
