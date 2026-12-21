// @vitest-environment jsdom
/**
 * 6.3 : au-delà de 20 Mo, Rust ne lit pas le fichier (`tooLarge`) ; le front pose
 * la question, puis demande la lecture par jeton. Même question quel que soit le
 * chemin d'ouverture (dialogue, récents, dépôt ; arguments et instance unique
 * passent par le même `Workspace`).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OpenOutcome } from "../src/ipc";
import { t } from "../src/i18n";
import { createTabsFixture, opened, type TabsFixture } from "./helpers/tabs";

const SIZE = 104_857_578; // fichier de 100 Mo des mesures
const tooLarge = (token: number): OpenOutcome => ({
  kind: "tooLarge",
  token,
  name: "gros.md",
  size: SIZE,
});

let fx: TabsFixture;
let questions: { name: string; size: number }[];
let answer: boolean;
let reads: number[];

beforeEach(() => {
  questions = [];
  reads = [];
  answer = true;
  fx = createTabsFixture({
    largeFiles: {
      confirm: (name, size) => {
        questions.push({ name, size });
        return Promise.resolve(answer);
      },
      open: (token) => {
        reads.push(token);
        return Promise.resolve(opened(40 + token, "# Gros\n"));
      },
    },
    openDropped: () => Promise.resolve(tooLarge(3)),
  });
});

afterEach(() => {
  fx.destroy();
});

describe("6.3 : gros fichier", () => {
  it("refus : rien n'est lu, aucun onglet ajouté", async () => {
    answer = false;
    fx.disk.toOpen = [tooLarge(1)];
    const tab = await fx.workspace.open();
    expect(tab).toBeNull();
    expect(questions).toEqual([{ name: "gros.md", size: SIZE }]);
    expect(reads).toEqual([]);
    expect(fx.workspace.tabs).toHaveLength(1);
    expect(fx.workspace.active.store.state.docId).toBeNull();
  });

  it("accepté : lu par jeton puis ouvert comme d'habitude", async () => {
    fx.disk.toOpen = [tooLarge(1)];
    const tab = await fx.workspace.open();
    expect(reads).toEqual([1]);
    expect(tab?.store.state.docId).toBe(41);
    expect(tab?.session.getMarkdown()).toBe("# Gros\n");
  });

  it("même question par les fichiers récents et par le dépôt", async () => {
    fx.disk.recent.set(7, tooLarge(2));
    await fx.workspace.openRecent(7);
    await fx.workspace.openDropped(9);
    expect(questions).toHaveLength(2);
    expect(reads).toEqual([2, 3]);
  });

  it("texte de la question : nom et taille en Mo", () => {
    expect(t.largeFile.message("gros.md", SIZE)).toContain("« gros.md » fait 100 Mo");
    expect(t.largeFile.message("a.md", 21 * 1024 * 1024 + 500_000)).toContain("21,5 Mo");
  });
});
