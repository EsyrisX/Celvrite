// @vitest-environment jsdom
/** 4.8 : barre d'état de l'onglet actif (vrais éditeurs). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countText } from "../src/markdown/stats";
import { COUNT_DELAY, createStatusBar, type StatusBar } from "../src/ui/status-bar";
import type { Tab } from "../src/state/workspace";
import { expectWithinBudget, measure } from "./helpers/perf";
import { createTabsFixture, loadFile, rawView, typeAtEnd, type TabsFixture } from "./helpers/tabs";

let fx: TabsFixture;
let bar: StatusBar;
let timers: { fn: () => void; ms: number }[];
const count = vi.fn(countText);
let a: Tab;

const text = (name: string): string =>
  bar.element.querySelector<HTMLElement>(`.ml-statusbar__${name}`)?.textContent ?? "";
const hidden = (name: string): boolean =>
  bar.element.querySelector<HTMLElement>(`.ml-statusbar__${name}`)?.hidden !== false;
const fire = () => {
  for (const t of timers.splice(0)) t.fn();
};

beforeEach(() => {
  timers = [];
  count.mockClear();
  fx = createTabsFixture();
  a = fx.workspace.active;
  loadFile(a, 1, "Un deux trois\n");
  bar = createStatusBar(fx.workspace, {
    count,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
  });
});

afterEach(() => {
  fx.destroy();
});

describe("4.8 : barre d'état", () => {
  it("compteurs, position, encodage, fin de ligne, mode", () => {
    expect(text("counts")).toBe("3 mots, 13 caractères");
    expect(text("position")).toBe("Ligne 1, colonne 1");
    expect(text("encoding")).toBe("UTF-8");
    expect(text("eol")).toBe("LF");
    expect(text("mode")).toBe("Brut");
    expect(hidden("warning")).toBe(true);
    a.store.update({ hasBom: true, lineEnding: "crlf" });
    expect(text("encoding")).toBe("UTF-8 avec BOM");
    expect(text("eol")).toBe("CRLF");
  });

  it("« mixte » et CR isolés signalés jusqu'au premier enregistrement", async () => {
    a.store.update({ mixedLineEndings: true, loneCr: true });
    expect(text("eol")).toBe("mixte");
    expect(hidden("warning")).toBe(false);
    expect(text("warning")).toContain("CR isolés");
    typeAtEnd(fx, a, "x");
    expect(await a.files.save()).toBe(true);
    expect(text("eol")).toBe("LF");
    expect(hidden("warning")).toBe(true);
  });

  it("une frappe ne compte pas : un recalcul différé, au plus un par délai", () => {
    count.mockClear();
    for (let i = 0; i < 10; i++) typeAtEnd(fx, a, "z");
    expect(count).not.toHaveBeenCalled();
    expect(timers.map((t) => t.ms)).toEqual([COUNT_DELAY]);
    fire();
    expect(count).toHaveBeenCalledTimes(1);
    expect(text("counts")).toBe("3 mots, 23 caractères");
  });

  it("ligne / colonne immédiates", () => {
    const view = rawView(a);
    view.dispatch({ changes: { from: view.state.doc.length, insert: "abc\nde" } });
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    expect(text("position")).toBe("Ligne 3, colonne 3");
  });

  it("mode formaté : pas de position, texte affiché compté, mode « Formaté »", async () => {
    loadFile(a, 1, "# Titre\n\nUn **deux**\n");
    await a.modes.switchTo("rich");
    bar.refreshCounts();
    expect(text("mode")).toBe("Formaté");
    expect(hidden("position")).toBe(true);
    expect(text("counts")).toBe("3 mots, 12 caractères"); // « Titre » + « Un deux » : syntaxe absente
  });

  it("suit l'onglet actif", async () => {
    const b = fx.workspace.addTab();
    loadFile(b, 2, "Seul\n");
    b.store.update({ lineEnding: "crlf" });
    await fx.workspace.activate(b);
    expect(text("counts")).toBe("1 mot, 4 caractères");
    expect(text("eol")).toBe("CRLF");
    // Les frappes de l'onglet quitté ne programment plus rien.
    timers.splice(0);
    typeAtEnd(fx, a, "x");
    expect(timers).toEqual([]);
  });

  it("1 Mo : frappe sans coût mesurable (< 1 ms), recalcul < 30 ms", async () => {
    const para = "Un paragraphe de texte avec des mots, aujourd'hui l'été, et du **gras**.\n\n";
    loadFile(a, 1, para.repeat(Math.ceil(1_000_000 / para.length)));
    bar.refreshCounts();
    const keystroke = await measure(() => {
      bar.contentChanged();
    });
    expectWithinBudget("frappe (barre d'état) sur 1 Mo", keystroke, { local: 1 });
    const recount = await measure(
      () => {
        bar.refreshCounts();
      },
      { warmup: 2, samples: 9 },
    );
    expectWithinBudget("recalcul des compteurs sur 1 Mo", recount, { local: 30 });
  }, 60_000);
});
