// @vitest-environment jsdom
/** 4.9 : rechercher / remplacer en mode brut, et le panneau. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorSearch, SearchQuery } from "../src/editor/types";
import type { Tab } from "../src/state/workspace";
import { createFindPanel, type FindPanel } from "../src/ui/find-panel";
import { createTabsFixture, loadFile, rawView, type TabsFixture } from "./helpers/tabs";

const q = (text: string, opts: Partial<SearchQuery> = {}): SearchQuery => ({
  text,
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  ...opts,
});

let fx: TabsFixture;
let a: Tab;
let search: EditorSearch;
const TEXT = "Le chat dort. Un chat noir.\nLe CHAT part.\n";

beforeEach(() => {
  fx = createTabsFixture();
  a = fx.workspace.active;
  loadFile(a, 1, TEXT);
  const s = a.session.search;
  if (!s) throw new Error("recherche absente");
  search = s;
});

afterEach(() => {
  fx.destroy();
});

const selected = () => {
  const { from, to } = rawView(a).state.selection.main;
  return rawView(a).state.sliceDoc(from, to);
};
const highlighted = () => fx.host.querySelectorAll(".ml-search-match").length;

describe("4.9 : mode brut", () => {
  it("surligner ne modifie ni le texte, ni la sélection, ni l'état « modifié »", () => {
    const status = search.highlight(q("chat"));
    expect(status).toEqual({ total: 3, current: null, capped: false, error: null });
    expect(highlighted()).toBe(3);
    expect(a.session.getMarkdown()).toBe(TEXT);
    expect(a.store.state.modified).toBe(false);
    search.highlight(null);
    expect(highlighted()).toBe(0);
  });

  it("suivant / précédent, en boucle, avec le rang", () => {
    expect(search.find(q("chat"), 1).current).toBe(1);
    expect(selected()).toBe("chat");
    expect(search.find(q("chat"), 1).current).toBe(2);
    expect(search.find(q("chat"), 1).current).toBe(3);
    expect(selected()).toBe("CHAT");
    expect(search.find(q("chat"), 1).current).toBe(1);
    expect(search.find(q("chat"), -1).current).toBe(3);
    expect(search.find(q("chat", { caseSensitive: true }), 1)).toMatchObject({ total: 2 });
  });

  it("remplacer la correspondance sélectionnée, puis aller à la suivante", () => {
    search.find(q("chat"), 1);
    const status = search.replace(q("chat"), "chien");
    expect(a.session.getMarkdown()).toBe("Le chien dort. Un chat noir.\nLe CHAT part.\n");
    expect(status).toMatchObject({ total: 2, current: 1 });
    expect(selected()).toBe("chat");
  });

  it("tout remplacer : une seule étape d'annulation", () => {
    expect(search.replaceAll(q("chat"), "chien")).toBe(3);
    expect(a.session.getMarkdown()).toBe("Le chien dort. Un chien noir.\nLe chien part.\n");
    expect(a.store.state.modified).toBe(true);
    a.session.execute({ id: "undo" });
    expect(a.session.getMarkdown()).toBe(TEXT);
    expect(a.store.state.modified).toBe(false);
  });

  it("regex avec groupes $1", () => {
    loadFile(a, 1, "2026-12-16 et 2025-01-02\n");
    expect(search.replaceAll(q("(\\d{4})-(\\d{2})-(\\d{2})", { regex: true }), "$3/$2/$1")).toBe(2);
    expect(a.session.getMarkdown()).toBe("16/12/2026 et 02/01/2025\n");
  });

  it("regex invalide : signalée, aucune exception, rien de modifié", () => {
    const status = search.find(q("(chat", { regex: true }), 1);
    expect(status.error).toMatch(/./);
    expect(search.replaceAll(q("(chat", { regex: true }), "x")).toBe(0);
    expect(a.session.getMarkdown()).toBe(TEXT);
  });
});

describe("4.9 : panneau", () => {
  let panel: FindPanel;
  const focusEditor = vi.fn();
  const listeners: (() => void)[] = [];

  beforeEach(() => {
    focusEditor.mockClear();
    panel = createFindPanel({
      target: () => fx.workspace.active.session.search,
      onTargetChange: (l) => {
        listeners.push(l);
        fx.workspace.onChange(l);
      },
      focusEditor,
    });
    document.body.append(panel.element);
  });
  afterEach(() => {
    panel.element.remove();
  });

  const field = (label: string): HTMLInputElement => {
    const el = panel.element.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
    if (!el) throw new Error(`champ absent : ${label}`);
    return el;
  };
  const btn = (label: string): HTMLButtonElement => {
    const el = panel.element.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`);
    if (!el) throw new Error(`bouton absent : ${label}`);
    return el;
  };
  const row = (label: string): HTMLElement => {
    const parent = field(label).parentElement;
    if (!parent) throw new Error("ligne absente");
    return parent;
  };
  const typeIn = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event("input"));
  };
  const key = (el: HTMLElement, k: string, init: KeyboardEventInit = {}) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }),
    );
  const statusText = () => panel.element.querySelector(".ml-find__status")?.textContent ?? "";

  it("ouverture : focus dans le champ ; recherche littérale à chaque frappe", () => {
    panel.open(false);
    expect(panel.element.getAttribute("role")).toBe("search");
    expect(document.activeElement).toBe(field("Rechercher"));
    typeIn(field("Rechercher"), "chat");
    expect(statusText()).toBe("3 résultats");
    expect(highlighted()).toBe(3);
    key(field("Rechercher"), "Enter");
    expect(statusText()).toBe("1 sur 3");
    key(field("Rechercher"), "Enter", { shiftKey: true });
    expect(statusText()).toBe("3 sur 3");
  });

  it("regex : rien n'est cherché pendant la frappe, seulement sur Entrée", () => {
    const spy = vi.spyOn(search, "highlight");
    const find = vi.spyOn(search, "find");
    panel.open(false);
    btn("Expression régulière").click();
    expect(btn("Expression régulière").getAttribute("aria-pressed")).toBe("true");
    spy.mockClear();
    // Regex catastrophique : jamais lancée à la frappe.
    typeIn(field("Rechercher"), "(a+)+$");
    expect(find).not.toHaveBeenCalled();
    expect(spy.mock.calls.every(([arg]) => arg === null)).toBe(true);
    expect(statusText()).toBe("Entrée pour chercher");
    typeIn(field("Rechercher"), "c(h)at");
    key(field("Rechercher"), "Enter");
    expect(find).toHaveBeenCalledTimes(1);
    expect(statusText()).toBe("1 sur 3");
  });

  it("regex invalide : message d'erreur annoncé, champ marqué", () => {
    panel.open(false);
    btn("Expression régulière").click();
    typeIn(field("Rechercher"), "(chat");
    key(field("Rechercher"), "Enter");
    expect(statusText()).toMatch(/^Expression régulière invalide/);
    expect(panel.element.querySelector(".ml-find__status")?.getAttribute("role")).toBe("alert");
    expect(field("Rechercher").getAttribute("aria-invalid")).toBe("true");
  });

  it("remplacer : ligne visible avec Ctrl+H seulement ; tout remplacer", () => {
    panel.open(false);
    expect(row("Remplacer par").hidden).toBe(true);
    panel.open(true);
    expect(row("Remplacer par").hidden).toBe(false);
    typeIn(field("Rechercher"), "chat");
    field("Remplacer par").value = "chien";
    btn("Tout remplacer").click();
    expect(statusText()).toBe("3 remplacements");
    expect(a.session.getMarkdown()).toBe("Le chien dort. Un chien noir.\nLe chien part.\n");
  });

  it("Échap : ferme, efface les surlignages, rend le focus à l'éditeur", () => {
    panel.open(false);
    typeIn(field("Rechercher"), "chat");
    key(field("Rechercher"), "Escape");
    expect(panel.isOpen).toBe(false);
    expect(panel.element.hidden).toBe(true);
    expect(highlighted()).toBe(0);
    expect(focusEditor).toHaveBeenCalledTimes(1);
  });

  it("changer d'onglet : surlignages de l'onglet quitté effacés, recherche relancée", async () => {
    panel.open(false);
    typeIn(field("Rechercher"), "chat");
    const b = fx.workspace.addTab();
    loadFile(b, 2, "un chat\n");
    await fx.workspace.activate(b);
    expect(statusText()).toBe("1 résultat");
    expect(highlighted()).toBe(1);
  });
});
