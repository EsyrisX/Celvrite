// @vitest-environment jsdom
/**
 * 6.9 : sauvegarde automatique dans le fichier (désactivée par défaut), avec de
 * vrais onglets, le vrai `FileWatcher` (6.7) et un disque simulé.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { FileStatus } from "../src/ipc";
import { AUTO_SAVE_IDLE_MS, AutoSaver } from "../src/state/auto-save";
import { FileWatcher } from "../src/state/file-watch";
import type { Tab } from "../src/state/workspace";
import { t } from "../src/i18n";
import { ManualClock } from "./helpers/clock";
import { createTabsFixture, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";

async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
}

let current: TabsFixture | null = null;
afterEach(() => {
  current?.destroy();
  current = null;
});

interface Setup {
  fx: TabsFixture;
  clock: ManualClock;
  enabled: { value: boolean };
  disk: Map<number, FileStatus>;
  watcher: FileWatcher;
  auto: AutoSaver;
  open(docId: number, content: string): Promise<Tab>;
}

function setup(): Setup {
  const fx = createTabsFixture();
  current = fx;
  const clock = new ManualClock();
  const enabled = { value: true };
  // État du disque vu par la surveillance (par défaut : identique).
  const disk = new Map<number, FileStatus>();
  const watcher = new FileWatcher({
    workspace: fx.workspace,
    api: {
      status: (docId) => Promise.resolve(disk.get(docId) ?? { state: "same", stamp: "s" }),
      reload: () => Promise.reject(new Error("non utilisé")),
      confirmReload: () => Promise.resolve(),
    },
    choose: () => Promise.resolve("safe"),
    confirmLarge: () => Promise.resolve(false),
    notify: fx.notify,
    hasFocus: () => false, // une question resterait en attente
  });
  const auto = new AutoSaver({
    workspace: fx.workspace,
    enabled: () => enabled.value,
    blocked: (tab) => watcher.blocksAutoSave(tab),
    notify: fx.notify,
    clock,
  });
  return {
    fx,
    clock,
    enabled,
    disk,
    watcher,
    auto,
    open: async (docId, content) => {
      fx.disk.toOpen.push(opened(docId, content));
      const tab = await fx.workspace.open();
      if (!tab) throw new Error("ouverture");
      await settle();
      return tab;
    },
  };
}

describe("6.9 : sauvegarde automatique", () => {
  it("activée : même chemin que Ctrl+S, après le délai sans frappe ; « enregistré » ensuite", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " a");
    s.clock.advance(AUTO_SAVE_IDLE_MS - 1);
    typeAtEnd(s.fx, tab, " b");
    s.clock.advance(AUTO_SAVE_IDLE_MS - 1);
    expect(s.fx.disk.saves).toHaveLength(0);
    s.clock.advance(1);
    await settle();
    expect(s.fx.disk.saves).toEqual([{ docId: 1, content: "v1 a b\n" }]);
    expect(tab.store.state.modified).toBe(false);
  });

  it("désactivée (réglage par défaut) : rien ; activée ensuite : les documents modifiés sont programmés", async () => {
    const s = setup();
    s.enabled.value = false;
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " a");
    s.clock.advance(AUTO_SAVE_IDLE_MS * 3);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(0);
    s.enabled.value = true;
    s.auto.settingChanged();
    s.clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(1);
    // Désactivée pendant l'attente : rien.
    typeAtEnd(s.fx, tab, " b");
    s.enabled.value = false;
    s.auto.settingChanged();
    s.clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(1);
  });

  it("jamais pour un document sans titre (aucun dialogue « Enregistrer sous »)", async () => {
    const s = setup();
    typeAtEnd(s.fx, s.fx.workspace.active, "brouillon");
    s.clock.advance(AUTO_SAVE_IDLE_MS * 2);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(0);
  });

  it("jamais pendant un conflit non réglé ni si le fichier a disparu (6.7)", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    // Modifié ailleurs ; fenêtre sans le focus : la question attend.
    s.disk.set(1, { state: "changed", stamp: "autre" });
    await s.watcher.check(tab);
    expect(s.watcher.blocksAutoSave(tab)).toBe(true);
    s.clock.advance(AUTO_SAVE_IDLE_MS * 2);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(0);

    const other = await s.open(2, "w\n");
    s.disk.set(2, { state: "missing", stamp: null });
    await s.watcher.check(other);
    expect(other.store.state.modified).toBe(true);
    s.clock.advance(AUTO_SAVE_IDLE_MS * 2);
    typeAtEnd(s.fx, other, "x");
    s.clock.advance(AUTO_SAVE_IDLE_MS * 2);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(0);
  });

  it("jamais pendant une fermeture : la question « Enregistrer ? » décide", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    let answer = (): void => undefined;
    s.fx.disk.questionGate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    s.fx.disk.answers = ["discard"];
    const closing = s.fx.workspace.canCloseWindow();
    await settle();
    s.clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(0);
    answer();
    expect(await closing).toBe(true);
    expect(s.fx.disk.saves).toHaveLength(0);
  });

  it("erreur d'écriture : un seul message, suspendue jusqu'à un enregistrement manuel réussi", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    s.fx.disk.failures = 1;
    typeAtEnd(s.fx, tab, " a");
    s.clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.auto.isSuspended(tab)).toBe(true);
    expect(s.fx.errors).toHaveLength(0); // pas le message générique
    const messages = s.fx.notices.textContent;
    expect(messages).toContain("Sauvegarde automatique de « doc1.md » impossible");
    expect(messages).toContain(t.autoSave.suspended("doc1.md", "").split(":")[0]);
    // Plus aucune tentative, plus aucun message.
    for (let i = 0; i < 3; i++) {
      typeAtEnd(s.fx, tab, "b");
      s.clock.advance(AUTO_SAVE_IDLE_MS);
    }
    await settle();
    expect(s.fx.disk.saves).toHaveLength(0);
    expect(s.fx.notices.textContent).toBe(messages);
    expect(tab.store.state.modified).toBe(true);
    // Enregistrement manuel réussi : reprise.
    expect(await tab.files.save()).toBe(true);
    expect(s.auto.isSuspended(tab)).toBe(false);
    typeAtEnd(s.fx, tab, "c");
    s.clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(2);
  });

  it("enregistrement manuel en cours : la sauvegarde automatique ne s'y superpose pas", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " a");
    let release = (): void => undefined;
    s.fx.disk.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const manual = tab.files.save();
    await settle();
    s.clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(0);
    release();
    s.fx.disk.hold = null;
    expect(await manual).toBe(true);
    await settle();
    expect(s.fx.disk.saves).toHaveLength(1);
    expect(tab.store.state.modified).toBe(false);
  });
});

describe("6.9 : câblage dans main.ts", () => {
  it("réglage lu à chaque fois, conflits de 6.7 respectés, changement de réglage pris en compte", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const main = readFileSync(join(import.meta.dirname, "..", "src", "main.ts"), "utf8");
    expect(main).toMatch(/enabled: \(\) => settings\.autoSave/);
    expect(main).toMatch(/blocked: \(tab\) => fileWatcher\.blocksAutoSave\(tab\)/);
    expect(main).toMatch(/if \(autoSaveChanged\) autoSaver\.settingChanged\(\);/);
  });
});
