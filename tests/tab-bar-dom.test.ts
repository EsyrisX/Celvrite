// @vitest-environment jsdom
/** 4.6 : barre d'onglets (vrais onglets, vrais éditeurs). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTabBar, type TabBar } from "../src/ui/tab-bar";
import type { Tab } from "../src/state/workspace";
import { createTabsFixture, loadFile, typeAtEnd, type TabsFixture } from "./helpers/tabs";

let fx: TabsFixture;
let bar: TabBar;
let panel: HTMLElement;
let a: Tab;
let b: Tab;
let scrolled: Element[];

beforeEach(() => {
  scrolled = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push(this);
  });
  fx = createTabsFixture();
  a = fx.workspace.active;
  loadFile(a, 1, "Un\n");
  b = fx.workspace.addTab();
  loadFile(b, 2, "Deux\n");
  panel = document.createElement("div");
  bar = createTabBar(fx.workspace, { panel });
  document.body.append(bar.element);
});

afterEach(() => {
  bar.element.remove();
  fx.destroy();
});

const tabs = () => [...bar.element.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const tabAt = (i: number): HTMLButtonElement => {
  const el = tabs()[i];
  if (!el) throw new Error(`onglet ${String(i)} absent`);
  return el;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
const key = (el: HTMLElement, k: string) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));

describe("4.6 : barre d'onglets", () => {
  it("rôles ARIA, onglet actif sélectionné, tabindex itinérant, volet relié", () => {
    expect(bar.element.querySelector('[role="tablist"]')?.getAttribute("aria-label")).toBe(
      "Documents ouverts",
    );
    const [ta, tb] = tabs();
    expect(ta?.textContent).toBe("doc1.md");
    expect(tb?.textContent).toBe("doc2.md");
    expect(ta?.getAttribute("aria-selected")).toBe("true");
    expect(tb?.getAttribute("aria-selected")).toBe("false");
    expect([ta?.tabIndex, tb?.tabIndex]).toEqual([0, -1]);
    expect(panel.getAttribute("role")).toBe("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(ta?.id);
    expect(ta?.title).toBe("/doc1.md");
  });

  it("● et nom accessible pour un onglet modifié, mis à jour en direct", () => {
    typeAtEnd(fx, a, "x");
    expect(tabs()[0]?.textContent).toBe("● doc1.md");
    expect(tabs()[0]?.getAttribute("aria-label")).toBe("doc1.md, modifié");
    expect(tabs()[1]?.textContent).toBe("doc2.md");
  });

  it("clic : active l'onglet", async () => {
    tabs()[1]?.click();
    await flush();
    expect(fx.workspace.active).toBe(b);
    expect(tabs()[1]?.getAttribute("aria-selected")).toBe("true");
  });

  it("clavier : flèches, Origine, Fin (avec activation) et Suppr", async () => {
    const [ta] = tabs();
    if (!ta) throw new Error("onglet");
    key(ta, "ArrowRight");
    await flush();
    expect(fx.workspace.active).toBe(b);
    expect(document.activeElement).toBe(tabs()[1]);
    key(tabAt(1), "ArrowRight"); // boucle
    await flush();
    expect(fx.workspace.active).toBe(a);
    key(tabAt(0), "End");
    await flush();
    expect(fx.workspace.active).toBe(b);
    key(tabAt(1), "Home");
    await flush();
    expect(fx.workspace.active).toBe(a);
    key(tabAt(0), "Delete");
    await flush();
    expect(fx.workspace.tabs).toEqual([b]);
    expect(tabs().length).toBe(1);
  });

  it("bouton de fermeture nommé ; un onglet modifié pose la question", async () => {
    const close = bar.element.querySelectorAll<HTMLButtonElement>(".ml-tabs__close");
    expect(close[1]?.getAttribute("aria-label")).toBe("Fermer doc2.md");
    typeAtEnd(fx, a, "x");
    fx.disk.answers = ["cancel"];
    close[0]?.click();
    await flush();
    expect(fx.disk.asked).toEqual(["doc1.md"]);
    expect(tabs().length).toBe(2);
    close[1]?.click();
    await flush();
    expect(tabs().map((t) => t.textContent)).toEqual(["● doc1.md"]);
  });

  it("20 onglets : tous présents, l'onglet actif est ramené dans la vue", async () => {
    for (let i = 3; i <= 20; i++) loadFile(fx.workspace.addTab(), i, `${String(i)}\n`);
    expect(tabs().length).toBe(20);
    const last = fx.workspace.tabs.at(-1);
    if (!last) throw new Error("aucun onglet");
    scrolled = [];
    await fx.workspace.activate(last);
    await new Promise((r) => requestAnimationFrame(r));
    const lastItem = tabs()[19]?.parentElement;
    expect(scrolled).toContain(lastItem);
    // La liste défile horizontalement au lieu de rétrécir les onglets à zéro.
    expect(bar.element.querySelector(".ml-tabs__list")?.className).toBe("ml-tabs__list");
  });
});
