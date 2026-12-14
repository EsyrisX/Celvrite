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
  // Transitions de l'état « modifié » observées via `onChange` + `isModified`.
  notifications = [];
  let last = false;
  editor.onChange(() => {
    const m = editor.isModified();
    if (m !== last) notifications.push(m);
    last = m;
  });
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

describe("createRawEditor : contrat de la phase 2 (P3)", () => {
  it("revision augmente à chaque modification du texte, pas pour une sélection", () => {
    editor.load("abc");
    const r0 = editor.revision;
    typeAtEnd("d");
    expect(editor.revision).toBe(r0 + 1);
    view().dispatch({ selection: { anchor: 1 } });
    expect(editor.revision).toBe(r0 + 1);
  });

  it("accepte plusieurs abonnés et permet de se désabonner", () => {
    let a = 0;
    let b = 0;
    const offA = editor.onChange(() => (a += 1));
    editor.onChange(() => (b += 1));
    typeAtEnd("x");
    offA();
    typeAtEnd("y");
    expect([a, b]).toEqual([1, 2]);
  });

  it("setMarkdown ne marque pas le contenu comme enregistré", () => {
    editor.load("enregistré");
    editor.setMarkdown("autre", { resetHistory: true });
    expect(editor.isModified()).toBe(true);
    editor.setMarkdown("enregistré", { resetHistory: true });
    expect(editor.isModified()).toBe(false);
  });

  it("setMarkdown sans remise à zéro s'annule par Ctrl+Z et garde le curseur hors de la zone modifiée", () => {
    editor.load("début\nmilieu\nfin");
    view().dispatch({ selection: { anchor: 2 } }); // dans « début »
    editor.setMarkdown("début\nMILIEU\nfin", { resetHistory: false });
    expect(editor.getMarkdown()).toBe("début\nMILIEU\nfin");
    expect(view().state.selection.main.head).toBe(2);
    undo(view());
    expect(editor.getMarkdown()).toBe("début\nmilieu\nfin");
    expect(editor.isModified()).toBe(false);
  });

  it("setMarkdown avec remise à zéro vide l'historique", () => {
    editor.load("a");
    editor.setMarkdown("b", { resetHistory: true });
    expect(undo(view())).toBe(false);
  });

  it("setMarkdown identique ne compte pas comme une modification", () => {
    editor.load("même");
    const r = editor.revision;
    editor.setMarkdown("même", { resetHistory: false });
    expect(editor.revision).toBe(r);
  });

  it("matches compare exactement le contenu", () => {
    editor.load("a\nb");
    expect(editor.matches("a\nb")).toBe(true);
    expect(editor.matches("a\nc")).toBe(false);
    expect(editor.matches("a\nb\n")).toBe(false);
  });

  it("getCursorHint / setCursorHint : bloc de premier niveau", () => {
    editor.load("# Titre\n\nParagraphe un.\n\n- liste\n- suite\n\nFin.");
    const listPos = editor.getMarkdown().indexOf("- suite");
    view().dispatch({ selection: { anchor: listPos } });
    const hint = editor.getCursorHint();
    expect(hint.block).toBe(2); // titre (0), paragraphe (1), liste (2)
    view().dispatch({ selection: { anchor: 0 } });
    editor.setCursorHint({ block: 3, fraction: 0 });
    expect(view().state.selection.main.head).toBe(editor.getMarkdown().indexOf("Fin."));
  });

  it("setCursorHint sans bloc connu utilise la position relative (début de ligne)", () => {
    editor.load("l1\nl2\nl3\nl4");
    editor.setCursorHint({ block: -1, fraction: 0.5 });
    const head = view().state.selection.main.head;
    expect(view().state.doc.lineAt(head).from).toBe(head);
    expect(head).toBeGreaterThan(0);
  });

  it("setVisible masque sans détruire", () => {
    editor.load("garde");
    editor.setVisible(false);
    expect(host.querySelector<HTMLElement>(".ml-pane")?.hidden).toBe(true);
    editor.setVisible(true);
    expect(editor.getMarkdown()).toBe("garde");
  });
});
