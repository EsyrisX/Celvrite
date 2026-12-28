// @vitest-environment jsdom
/** 4.7 : menu « Récents » et ouverture d'un fichier récent. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecentMenu, type RecentMenu } from "../src/ui/recent-menu";
import type { RecentEntry } from "../src/ipc";
import { createTabsFixture, opened, type TabsFixture } from "./helpers/tabs";

const flush = () => new Promise((r) => setTimeout(r, 0));
const ENTRIES: RecentEntry[] = [
  { id: 4, name: "notes.md", dir: "/home/user/docs", kind: "markdown" },
  { id: 9, name: "cours.md", dir: "/home/user/école", kind: "markdown" },
];

describe("4.7 : menu « Récents »", () => {
  let menu: RecentMenu;
  let entries: RecentEntry[];
  const onOpen = vi.fn();

  beforeEach(() => {
    entries = ENTRIES;
    onOpen.mockClear();
    menu = createRecentMenu({ api: { list: () => Promise.resolve(entries) }, onOpen });
    document.body.append(menu.element);
  });
  afterEach(() => {
    menu.element.remove();
  });

  const button = (): HTMLButtonElement => {
    const el = menu.element.querySelector("button");
    if (!el) throw new Error("bouton absent");
    return el;
  };
  const items = () => [...menu.element.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const key = (k: string) =>
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }),
    );

  it("bouton de menu accessible ; la liste est relue à chaque ouverture", async () => {
    expect(button().getAttribute("aria-haspopup")).toBe("menu");
    button().click();
    await flush();
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(items().map((i) => i.textContent)).toEqual(["notes.md", "cours.md"]);
    expect(items()[1]?.title).toBe("/home/user/école");
    expect(document.activeElement).toBe(items()[0]);
    key("Escape");
    expect(button().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(button());
    entries = ENTRIES.slice(1);
    button().click();
    await flush();
    expect(items().map((i) => i.textContent)).toEqual(["cours.md"]);
  });

  // V2 (0.4.0) : sorte mémorisée par Rust, d'après l'extension.
  it("un fichier PMD a son badge, aussi pour les lecteurs d'écran", async () => {
    entries = [
      { id: 4, name: "notes.md", dir: "/docs", kind: "markdown" },
      { id: 5, name: "rapport.pmd", dir: "/docs", kind: "pmd" },
    ];
    button().click();
    await flush();
    const [md, pmd] = items();
    expect(md?.querySelector(".ml-badge")).toBeNull();
    expect(pmd?.querySelector(".ml-badge")?.textContent).toBe("PMD");
    expect(pmd?.getAttribute("aria-label")).toBe("rapport.pmd, Document Portable Markdown");
    pmd?.click();
    expect(onOpen).toHaveBeenCalledWith(5);
  });

  it("clavier : flèches puis Entrée ouvrent l'entrée par son identifiant (jamais un chemin)", async () => {
    button().focus();
    key("ArrowDown");
    await flush();
    key("ArrowDown");
    key("Enter");
    expect(onOpen).toHaveBeenCalledWith(9);
    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  it("liste vide : « Aucun fichier récent », désactivé", async () => {
    entries = [];
    button().click();
    await flush();
    expect(items().map((i) => [i.textContent, i.getAttribute("aria-disabled")])).toEqual([
      ["Aucun fichier récent", "true"],
    ]);
  });
});

describe("4.7 : ouvrir un fichier récent", () => {
  let fx: TabsFixture;
  beforeEach(() => {
    fx = createTabsFixture();
  });
  afterEach(() => {
    fx.destroy();
  });

  it("ouvert comme par « Ouvrir » (onglet vide réutilisé, puis nouvel onglet)", async () => {
    fx.disk.recent.set(4, opened(41, "Quatre\n"));
    fx.disk.recent.set(9, opened(91, "Neuf\n"));
    const first = await fx.workspace.openRecent(4);
    expect(first?.session.getMarkdown()).toBe("Quatre\n");
    const second = await fx.workspace.openRecent(9);
    expect(fx.workspace.tabs).toEqual([first, second]);
    expect(fx.workspace.active).toBe(second);
  });

  it("fichier disparu : message clair, aucun onglet créé", async () => {
    expect(await fx.workspace.openRecent(7)).toBeNull();
    expect(fx.errors).toEqual([
      "Le fichier n'existe plus : /r7.md\nIl a été retiré des fichiers récents.",
    ]);
    expect(fx.workspace.tabs.length).toBe(1);
  });

  it("déjà ouvert : son onglet est activé", async () => {
    fx.disk.recent.set(4, opened(41, "Quatre\n"));
    const tab = await fx.workspace.openRecent(4);
    await fx.workspace.newDocument();
    fx.disk.recent.set(4, { kind: "alreadyOpen", docId: 41 });
    expect(await fx.workspace.openRecent(4)).toBe(tab);
    expect(fx.workspace.active).toBe(tab);
  });
});
