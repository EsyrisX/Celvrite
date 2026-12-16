// @vitest-environment jsdom
/** 4.10 : rechercher / remplacer en mode formaté. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EditorSearch, SearchQuery } from "../src/editor/types";
import type { Tab } from "../src/state/workspace";
import { createFindPanel } from "../src/ui/find-panel";
import { createTabsFixture, loadFile, type TabsFixture } from "./helpers/tabs";

const q = (text: string, opts: Partial<SearchQuery> = {}): SearchQuery => ({
  text,
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  ...opts,
});

/** Source que le mode formaté normaliserait s'il la sérialisait. */
const SOURCE =
  "Titre chat\n==========\n\n* un **chat** gris\n* [le chat](https://x.y)\n\n| a | b |\n|---|---|\n| chat | x |\n";

let fx: TabsFixture;
let a: Tab;
let search: EditorSearch;

beforeEach(async () => {
  fx = createTabsFixture();
  a = fx.workspace.active;
  loadFile(a, 1, SOURCE);
  await a.modes.switchTo("rich");
  const s = a.session.search;
  if (!s) throw new Error("recherche absente");
  search = s;
});

afterEach(() => {
  fx.destroy();
});

const highlighted = () => fx.host.querySelectorAll(".ml-search-match").length;

describe("4.10 : mode formaté", () => {
  it("pas d'expression régulière : la requête est cherchée littéralement", () => {
    expect(search.regexSupported).toBe(false);
    expect(search.highlight(q("c.at", { regex: true })).total).toBe(0);
  });

  it("titre, gras, texte de lien, cellule : 4 correspondances surlignées", () => {
    expect(search.highlight(q("chat")).total).toBe(4);
    expect(highlighted()).toBe(4);
  });

  it("rechercher, puis bascule et enregistrement sans remplacer : zéro octet modifié", async () => {
    search.highlight(q("chat"));
    search.find(q("chat"), 1);
    search.find(q("chat"), 1);
    expect(a.store.state.modified).toBe(false);
    expect(a.session.getMarkdown()).toBe(SOURCE);
    await a.modes.switchTo("raw");
    expect(await a.files.save()).toBe(true);
    expect(fx.disk.files.get(1)).toBe(SOURCE);
  });

  it("suivant : sélectionne le texte, en boucle", () => {
    expect(search.find(q("chat"), 1).current).toBe(1);
    const { state } = fx.richView();
    expect(state.doc.textBetween(state.selection.from, state.selection.to)).toBe("chat");
    for (let i = 0; i < 4; i++) search.find(q("chat"), 1);
    expect(search.find(q("chat"), -1).current).toBe(4);
  });

  it("remplacer est une édition : mise en forme gardée, normalisations habituelles", () => {
    search.find(q("chat"), 1);
    search.find(q("chat"), 1); // le « chat » en gras
    search.replace(q("chat"), "chien");
    expect(a.store.state.modified).toBe(true);
    const md = a.session.getMarkdown();
    expect(md).toContain("**chien**");
    // Sérialisé après une édition : titre souligné normalisé en titre ATX.
    expect(md.startsWith("# Titre chat\n")).toBe(true);
  });

  it("tout remplacer : une seule étape d'annulation, document d'origine retrouvé", () => {
    expect(search.replaceAll(q("chat", { wholeWord: true }), "chien")).toBe(4);
    const md = a.session.getMarkdown();
    expect(md).not.toContain("chat");
    expect(md).toContain("[le chien](https://x.y)");
    expect(md).toContain("| chien |");
    a.session.execute({ id: "undo" });
    expect(a.session.getMarkdown()).toBe(SOURCE);
    expect(a.store.state.modified).toBe(false);
  });

  it("casse et mot entier", () => {
    loadFile(a, 1, "Chat chaton CHAT\n");
    expect(search.highlight(q("chat", { caseSensitive: true })).total).toBe(1);
    expect(search.highlight(q("chat", { wholeWord: true })).total).toBe(2);
  });

  it("panneau : bouton des expressions régulières désactivé en mode formaté", () => {
    const panel = createFindPanel({
      target: () => fx.workspace.active.session.search,
      onTargetChange: () => undefined,
      focusEditor: () => undefined,
    });
    const regex = panel.element.querySelector<HTMLButtonElement>(
      'button[aria-label^="Expression régulière"]',
    );
    expect(regex?.disabled).toBe(true);
    expect(regex?.title).toBe("Expressions régulières : mode brut seulement");
  });
});
