// @vitest-environment jsdom
/**
 * 3.4 : barre d'outils de mise en forme.
 * - unitaire : cible simulée (`CommandTarget`) ;
 * - intégration : vraie session avec CodeMirror et Milkdown.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EditorView } from "@codemirror/view";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView as PmView } from "@milkdown/kit/prose/view";
import { createRawEditor } from "../src/editor/raw";
import { createRichEditor } from "../src/editor/rich";
import {
  EMPTY_ACTIVE_STATE,
  Listeners,
  type ActiveState,
  type CommandId,
  type CommandTarget,
  type EditCommand,
  type EditorAdapter,
  type EditorMode,
} from "../src/editor/types";
import { DocumentSession } from "../src/state/session";
import { createFormatToolbar, type FormatToolbar } from "../src/ui/format-toolbar";
import type { InsertDialogs } from "../src/ui/insert-dialogs";
import { expectWithinBudget, measure } from "./helpers/perf";
import { t } from "../src/i18n";

const immediate = (update: () => void) => {
  update();
};

class FakeTarget implements CommandTarget {
  mode: EditorMode = "raw";
  state: ActiveState = EMPTY_ACTIVE_STATE;
  supported = new Set<CommandId>([
    "undo",
    "redo",
    "paragraph",
    "heading",
    "bold",
    "italic",
    "strikethrough",
    "inlineCode",
    "bulletList",
    "orderedList",
    "taskList",
    "blockquote",
    "codeBlock",
    "horizontalRule",
  ]);
  readonly executed: EditCommand[] = [];
  focused = 0;
  readonly #listeners = new Listeners();
  execute(command: EditCommand): boolean {
    this.executed.push(command);
    return true;
  }
  supports(id: CommandId): boolean {
    return this.supported.has(id);
  }
  getActiveState(): ActiveState {
    return this.state;
  }
  onSelectionChange(listener: () => void): () => void {
    return this.#listeners.add(listener);
  }
  focus(): void {
    this.focused++;
  }
  /** Simule un déplacement du curseur avec un nouvel état. */
  move(state: Partial<ActiveState>): void {
    this.state = { ...EMPTY_ACTIVE_STATE, ...state };
    this.#listeners.emit();
  }
}

const byLabel = (root: HTMLElement, label: string): HTMLElement => {
  const el = root.querySelector<HTMLElement>(`[aria-label="${label}"]`);
  if (!el) throw new Error(`« ${label} » introuvable`);
  return el;
};

const key = (el: HTMLElement, k: string) => {
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
};

describe("3.4 : barre d'outils (cible simulée)", () => {
  let target: FakeTarget;
  let toolbar: FormatToolbar;
  let root: HTMLElement;

  beforeEach(() => {
    target = new FakeTarget();
    toolbar = createFormatToolbar(target, { schedule: immediate });
    root = toolbar.element;
    document.body.append(root);
  });

  afterEach(() => {
    toolbar.destroy();
  });

  it.each<[string, EditCommand]>([
    ["Annuler", { id: "undo" }],
    ["Rétablir", { id: "redo" }],
    ["Gras", { id: "bold" }],
    ["Italique", { id: "italic" }],
    ["Barré", { id: "strikethrough" }],
    ["Code en ligne", { id: "inlineCode" }],
    ["Liste à puces", { id: "bulletList" }],
    ["Liste numérotée", { id: "orderedList" }],
    ["Liste de tâches", { id: "taskList" }],
    ["Citation", { id: "blockquote" }],
    ["Bloc de code", { id: "codeBlock", language: "" }],
    ["Ligne horizontale", { id: "horizontalRule" }],
  ])("« %s » exécute %j", (label, command) => {
    target.move({ canUndo: true, canRedo: true });
    byLabel(root, label).click();
    expect(target.executed).toEqual([command]);
  });

  it("tous les boutons ont un aria-label et une infobulle ; raccourci affiché quand il existe", () => {
    const buttons = [...root.querySelectorAll("button")];
    // 13 boutons de l'étape 1 + 10 de l'étape 2 (lien, image, tableau, 4 pour les
    // lignes / colonnes, 2 formules, Mermaid) + 3 d'alignement (5.4), affichés ou
    // non selon le mode.
    expect(buttons.length).toBe(26);
    for (const b of buttons) {
      expect(b.getAttribute("aria-label")).toBeTruthy();
      expect(b.title).toBeTruthy();
    }
    // Infobulle sans explication quand la commande est disponible (6.14).
    target.move({ canUndo: true, canRedo: true });
    expect(byLabel(root, "Annuler").title).toBe("Annuler (Ctrl+Z)");
    expect(byLabel(root, "Gras").title).toBe("Gras (Ctrl+B)");
    expect(byLabel(root, "Italique").title).toBe("Italique (Ctrl+I)");
    // Lien : non offert par cette cible simulée, donc désactivé avec l'explication.
    expect(byLabel(root, "Lien").title).toBe(`Lien (Ctrl+K) : ${t.format.unavailable.onlyRich}`);
    expect(byLabel(root, "Barré").title).toBe("Barré");
    // Désactivées ici (mode sans ces commandes) : raccourci, puis l'explication.
    expect(byLabel(root, t.format.tableAddRow).title).toBe(
      `${t.format.tableAddRow} (${t.format.shortcuts.tableAddRow}) : ${t.format.unavailable.onlyRich}`,
    );
    expect(byLabel(root, t.format.tableDeleteColumn).title).toBe(
      `${t.format.tableDeleteColumn} (${t.format.shortcuts.tableDeleteColumn}) : ${t.format.unavailable.onlyRich}`,
    );
  });

  it("5.4 : boutons d'alignement enfoncés selon la colonne, indisponibles hors tableau", () => {
    target.supported.add("tableAlign");
    target.move({ inTable: true, tableAlign: "center" });
    expect(byLabel(root, t.format.tableAlignCenter).getAttribute("aria-pressed")).toBe("true");
    expect(byLabel(root, t.format.tableAlignLeft).getAttribute("aria-pressed")).toBe("false");
    expect(byLabel(root, t.format.tableAlignRight).getAttribute("aria-disabled")).toBe("false");
    target.move({});
    expect(byLabel(root, t.format.tableAlignCenter).getAttribute("aria-pressed")).toBe("false");
    expect(byLabel(root, t.format.tableAlignRight).getAttribute("aria-disabled")).toBe("true");
  });

  it("état enfoncé (aria-pressed) selon le curseur", () => {
    target.move({ active: new Set(["bold", "bulletList"]) });
    expect(byLabel(root, "Gras").getAttribute("aria-pressed")).toBe("true");
    expect(byLabel(root, "Italique").getAttribute("aria-pressed")).toBe("false");
    expect(byLabel(root, "Liste à puces").getAttribute("aria-pressed")).toBe("true");
    target.move({});
    expect(byLabel(root, "Gras").getAttribute("aria-pressed")).toBe("false");
  });

  it("Annuler indisponible : aria-disabled, reste focalisable, le clic ne fait rien", () => {
    target.move({ canUndo: false });
    const undo = byLabel(root, "Annuler");
    expect(undo.getAttribute("aria-disabled")).toBe("true");
    expect((undo as HTMLButtonElement).disabled).toBe(false);
    undo.click();
    expect(target.executed).toEqual([]);
  });

  it("6.14 : une commande que l'éditeur actif n'offre pas est désactivée, jamais masquée", () => {
    target.supported.delete("taskList");
    toolbar.update();
    const tasks = byLabel(root, "Liste de tâches") as HTMLButtonElement;
    expect(tasks.hidden).toBe(false);
    expect(tasks.getAttribute("aria-disabled")).toBe("true");
    // Atteignable au clavier, avec son explication.
    expect(tasks.disabled).toBe(false);
    expect(tasks.tabIndex).toBe(0);
    expect(tasks.title).toContain(t.format.unavailable.onlyRich);
    const why = document.getElementById(tasks.getAttribute("aria-describedby") ?? "");
    expect(why?.textContent).toBe(t.format.unavailable.onlyRich);
    tasks.click();
    expect(target.executed).toEqual([]);
    // De nouveau offerte : réactivée, sans explication.
    target.supported.add("taskList");
    toolbar.update();
    expect(tasks.getAttribute("aria-disabled")).toBe("false");
    expect(tasks.hasAttribute("aria-describedby")).toBe(false);
    expect(tasks.title).toBe("Liste de tâches");
  });

  it("6.14 : boutons rangés par groupes, dans un ordre fixe", () => {
    const groups = [...root.querySelectorAll<HTMLElement>(".ml-group")].map((g) =>
      g.getAttribute("aria-label"),
    );
    expect(groups).toEqual(Object.values(t.format.groups));
  });

  it("un clic souris ne retire pas le focus à l'éditeur", () => {
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    byLabel(root, "Gras").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("menu des titres : libellé courant, ouverture et navigation au clavier", () => {
    target.move({ headingLevel: 2 });
    const menuButton = byLabel(root, "Style du paragraphe");
    expect(menuButton.textContent).toBe("Titre 2");
    const menu = root.querySelector<HTMLElement>("[role=menu]");
    expect(menu?.hidden).toBe(true);

    menuButton.focus();
    key(menuButton, "ArrowDown");
    expect(menu?.hidden).toBe(false);
    expect(menuButton.getAttribute("aria-expanded")).toBe("true");
    // Le focus arrive sur l'entrée cochée (Titre 2).
    expect(document.activeElement?.textContent).toBe("Titre 2");
    expect(document.activeElement?.getAttribute("aria-checked")).toBe("true");

    key(document.activeElement as HTMLElement, "ArrowDown");
    expect(document.activeElement?.textContent).toBe("Titre 3");
    key(document.activeElement as HTMLElement, "Home");
    expect(document.activeElement?.textContent).toBe("Paragraphe");
    key(document.activeElement as HTMLElement, "ArrowUp");
    expect(document.activeElement?.textContent).toBe("Titre 6");
    key(document.activeElement as HTMLElement, "Enter");
    expect(target.executed).toEqual([{ id: "heading", level: 6 }]);
    expect(menu?.hidden).toBe(true);
    expect(target.focused).toBe(1); // retour à l'éditeur
  });

  it("menu des titres : Échap ferme et rend le focus au bouton", () => {
    const menuButton = byLabel(root, "Style du paragraphe");
    menuButton.click();
    key(document.activeElement as HTMLElement, "Escape");
    expect(root.querySelector<HTMLElement>("[role=menu]")?.hidden).toBe(true);
    expect(document.activeElement).toBe(menuButton);
    expect(target.executed).toEqual([]);
  });

  it("se met à jour à chaque changement de sélection, puis plus après destroy", () => {
    target.move({ active: new Set(["italic"]) });
    expect(byLabel(root, "Italique").getAttribute("aria-pressed")).toBe("true");
    const italic = byLabel(root, "Italique");
    toolbar.destroy();
    target.move({});
    expect(italic.getAttribute("aria-pressed")).toBe("true");
  });
});

/** Dialogues simulés : chaque méthode renvoie la commande donnée (ou `null`). */
function fakeDialogs(result: EditCommand | null): InsertDialogs & { calls: string[] } {
  const calls: string[] = [];
  const answer = (name: string) => () => {
    calls.push(name);
    return Promise.resolve(result);
  };
  return {
    calls,
    link: answer("link"),
    image: answer("image"),
    codeBlock: answer("codeBlock"),
    table: answer("table"),
  };
}

describe("3.5 à 3.8 : boutons d'insertion et raccourcis (cible simulée)", () => {
  let target: FakeTarget;
  let toolbar: FormatToolbar | null = null;

  const build = (dialogs?: InsertDialogs): HTMLElement => {
    toolbar = createFormatToolbar(target, { schedule: immediate, ...(dialogs ? { dialogs } : {}) });
    document.body.append(toolbar.element);
    return toolbar.element;
  };

  beforeEach(() => {
    target = new FakeTarget();
    for (const id of ["link", "image", "table", "math", "mermaid"] as const)
      target.supported.add(id);
  });

  afterEach(() => {
    toolbar?.destroy();
    toolbar = null;
  });

  it("sans dialogues, les boutons lien, image et tableau ne sont pas affichés", () => {
    const root = build();
    expect(byLabel(root, "Lien").hidden).toBe(true);
    expect(byLabel(root, "Image").hidden).toBe(true);
    expect(byLabel(root, "Tableau").hidden).toBe(true);
    expect(byLabel(root, "Diagramme Mermaid").hidden).toBe(false);
  });

  it.each<[string, string, EditCommand]>([
    ["Lien", "link", { id: "link", href: "https://ex.org", text: "" }],
    ["Image", "image", { id: "image", src: "a.png", alt: "" }],
    ["Tableau", "table", { id: "table", rows: 2, columns: 3 }],
  ])("« %s » ouvre son dialogue puis exécute la commande obtenue", async (label, name, command) => {
    const dialogs = fakeDialogs(command);
    const root = build(dialogs);
    byLabel(root, label).click();
    await vi.waitFor(() => {
      expect(target.executed).toEqual([command]);
    });
    expect(dialogs.calls).toEqual([name]);
    expect(target.focused).toBeGreaterThan(0);
  });

  it("dialogue annulé : rien n'est exécuté", async () => {
    const dialogs = fakeDialogs(null);
    const root = build(dialogs);
    byLabel(root, "Lien").click();
    await vi.waitFor(() => {
      expect(dialogs.calls).toEqual(["link"]);
    });
    expect(target.executed).toEqual([]);
  });

  it("bloc de code : dialogue du langage hors d'un bloc, retrait direct dans un bloc", async () => {
    const dialogs = fakeDialogs({ id: "codeBlock", language: "rust" });
    const root = build(dialogs);
    byLabel(root, "Bloc de code").click();
    await vi.waitFor(() => {
      expect(target.executed).toEqual([{ id: "codeBlock", language: "rust" }]);
    });
    target.move({ active: new Set(["codeBlock"]) });
    byLabel(root, "Bloc de code").click();
    expect(target.executed.at(-1)).toEqual({ id: "codeBlock", language: "" });
    expect(dialogs.calls).toEqual(["codeBlock"]);
  });

  it("6.14 : formules et lignes / colonnes : toujours affichées, désactivées si le mode ne les offre pas", () => {
    const root = build(fakeDialogs(null));
    const disabled = (label: string) => byLabel(root, label).getAttribute("aria-disabled");
    expect(byLabel(root, "Formule en ligne").hidden).toBe(false);
    expect(byLabel(root, "Supprimer la ligne courante").hidden).toBe(false);
    expect(disabled("Supprimer la ligne courante")).toBe("true");
    expect(byLabel(root, "Supprimer la ligne courante").title).toContain(
      t.format.unavailable.onlyRich,
    );
    target.supported.delete("math");
    for (const id of [
      "tableAddRow",
      "tableAddColumn",
      "tableDeleteRow",
      "tableDeleteColumn",
    ] as const) {
      target.supported.add(id);
    }
    target.mode = "rich";
    target.move({});
    expect(byLabel(root, "Formule en ligne").hidden).toBe(false);
    expect(disabled("Formule en ligne")).toBe("true");
    expect(byLabel(root, "Formule en ligne").title).toContain(t.format.unavailable.onlyRaw);
    expect(disabled("Formule en bloc")).toBe("true");
    // Dans le mode qui les offre, hors tableau : désactivées, avec cette raison-là.
    expect(disabled("Supprimer la ligne courante")).toBe("true");
    expect(byLabel(root, "Supprimer la ligne courante").title).toContain(
      t.format.unavailable.notInTable,
    );
  });

  it("lignes / colonnes : indisponibles hors d'un tableau", () => {
    for (const id of [
      "tableAddRow",
      "tableAddColumn",
      "tableDeleteRow",
      "tableDeleteColumn",
    ] as const) {
      target.supported.add(id);
    }
    const root = build();
    const add = byLabel(root, "Ajouter une ligne sous la ligne courante");
    expect(add.getAttribute("aria-disabled")).toBe("true");
    add.click();
    expect(target.executed).toEqual([]);
    target.move({ inTable: true });
    expect(add.getAttribute("aria-disabled")).toBe("false");
    add.click();
    expect(target.executed).toEqual([{ id: "tableAddRow" }]);
  });

  it("3.8 : trigger passe par le même chemin que le bouton", async () => {
    const dialogs = fakeDialogs({ id: "link", href: "#a", text: "" });
    build(dialogs);
    toolbar?.trigger("bold");
    toolbar?.trigger("italic");
    expect(target.executed).toEqual([{ id: "bold" }, { id: "italic" }]);
    toolbar?.trigger("link");
    await vi.waitFor(() => {
      expect(target.executed.at(-1)).toEqual({ id: "link", href: "#a", text: "" });
    });
    // Commande absente du mode actif : le raccourci ne fait rien.
    target.supported.delete("bold");
    target.move({});
    toolbar?.trigger("bold");
    expect(target.executed.filter((c) => c.id === "bold").length).toBe(1);
    // 6.14 : même sans mise à jour préalable de la barre (état relu au déclenchement).
    target.supported.delete("italic");
    toolbar?.trigger("italic");
    expect(target.executed.filter((c) => c.id === "italic").length).toBe(1);
  });
});

describe("3.4 : barre d'outils avec la vraie session", () => {
  let host: HTMLElement;
  let session: DocumentSession;
  let raw: EditorAdapter;
  let rich: EditorAdapter | null;
  let pm: PmView | null;
  let toolbar: FormatToolbar;

  const cm = (): EditorView => {
    const v = EditorView.findFromDOM(host);
    if (!v) throw new Error("CodeMirror introuvable");
    return v;
  };

  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
    rich = null;
    pm = null;
    raw = createRawEditor(host);
    session = new DocumentSession(raw, async () => {
      rich = await createRichEditor(host, {
        onView: (v) => {
          pm = v;
        },
      });
      return rich;
    });
    toolbar = createFormatToolbar(session, { schedule: immediate });
    document.body.append(toolbar.element);
  });

  afterEach(() => {
    toolbar.destroy();
    host.remove();
  });

  it("règle 3 : barre affichée, curseur déplacé, bascules : document intact à l'octet près", async () => {
    const md = readFileSync(
      join(import.meta.dirname, "fixtures", "04-alternative-syntax.md"),
      "utf8",
    );
    session.load(md);
    const rawRevision = raw.revision;
    for (let pos = 0; pos < md.length; pos += 17) cm().dispatch({ selection: { anchor: pos } });
    await session.setMode("rich");
    const richRevision = rich?.revision;
    const view = pm as unknown as PmView;
    for (let pos = 1; pos < view.state.doc.content.size; pos += 5) {
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));
    }
    expect(session.snapshot().content).toBe(md);
    await session.setMode("raw");
    expect(session.getMarkdown()).toBe(md);
    expect(raw.revision).toBe(rawRevision);
    expect(rich?.revision).toBe(richRevision);
    expect(session.isModified()).toBe(false);
  });

  it("le bouton Gras agit dans les deux modes, et l'état suit le mode actif", async () => {
    session.load("Un mot ici\n");
    cm().dispatch({ selection: { anchor: 3, head: 6 } });
    byLabel(toolbar.element, "Gras").click();
    expect(session.getMarkdown()).toBe("Un **mot** ici\n");
    expect(byLabel(toolbar.element, "Gras").getAttribute("aria-pressed")).toBe("true");

    await session.setMode("rich");
    const view = pm as unknown as PmView;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
    expect(byLabel(toolbar.element, "Gras").getAttribute("aria-pressed")).toBe("true");
    byLabel(toolbar.element, "Gras").click();
    expect(session.getMarkdown()).toBe("Un mot ici\n");
    expect(byLabel(toolbar.element, "Gras").getAttribute("aria-pressed")).toBe("false");
  });

  it("6.14 : mêmes boutons, dans le même ordre, dans les deux modes ; seul l'état change", async () => {
    session.load("Texte\n");
    const snapshot = () =>
      [...toolbar.element.querySelectorAll<HTMLElement>("button")].map((b) => ({
        label: b.getAttribute("aria-label"),
        hidden: b.hidden,
        group: b.closest(".ml-group")?.getAttribute("aria-label"),
      }));
    const rawButtons = snapshot();
    const rawDisabled = new Map(
      [...toolbar.element.querySelectorAll("button")].map((b) => [
        b.getAttribute("aria-label"),
        b.getAttribute("aria-disabled"),
      ]),
    );
    await session.setMode("rich");
    expect(snapshot()).toEqual(rawButtons);
    expect(rawButtons.length).toBeGreaterThan(25);
    // Seuls les boutons à dialogue sont masqués (aucun dialogue fourni ici), dans
    // les deux modes : jamais selon le mode.
    expect(rawButtons.filter((b) => b.hidden).map((b) => b.label)).toEqual([
      "Lien",
      "Image",
      "Tableau",
    ]);
    // Lignes / colonnes : désactivées en brut (mode formaté seulement), avec la raison.
    expect(rawDisabled.get("Supprimer la ligne courante")).toBe("true");
    await session.setMode("raw");
    expect(snapshot()).toEqual(rawButtons);
    const del = byLabel(toolbar.element, "Supprimer la ligne courante");
    expect(del.title).toContain(t.format.unavailable.onlyRich);
    // Désactivée : le clic ne modifie pas le document.
    del.click();
    expect(session.getMarkdown()).toBe("Texte\n");
    expect(session.isModified()).toBe(false);
  });

  it("5.2 : boutons des formules affichés dans les deux modes (limite de la phase 3 levée)", async () => {
    session.load("Texte\n");
    expect(byLabel(toolbar.element, "Formule en ligne").hidden).toBe(false);
    byLabel(toolbar.element, "Formule en ligne").click();
    expect(session.getMarkdown()).toBe("$$Texte\n");
    await session.setMode("rich");
    expect(byLabel(toolbar.element, "Formule en ligne").hidden).toBe(false);
    expect(byLabel(toolbar.element, "Formule en bloc").hidden).toBe(false);
    expect(byLabel(toolbar.element, "Diagramme Mermaid").hidden).toBe(false);
  });

  it("mise à jour de la barre sur 100 Ko : moins de 5 ms (médiane ; 15 ms en CI)", async () => {
    const para = "Paragraphe avec du **gras** et une liste :\n\n- élément\n\n";
    const md = para.repeat(Math.ceil(100_000 / para.length));
    session.load(md);
    const middle = md.indexOf("gras", md.length / 2);
    cm().dispatch({ selection: { anchor: middle + 1 } });
    const times = await measure((i) => {
      cm().dispatch({ selection: { anchor: middle + 1 + (i % 3) } }); // déclenche update()
    });
    expectWithinBudget("mise à jour de la barre sur 100 Ko", times, { local: 5 });
    expect(byLabel(toolbar.element, "Gras").getAttribute("aria-pressed")).toBe("true");
  });
});
