// @vitest-environment jsdom
/**
 * 6.8 : copies de récupération (écriture, effacement) et récupération au
 * démarrage, avec de vrais onglets. Le plantage lui-même (processus tué) est testé
 * côté Rust (`recovery.rs`).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Choice, ChoiceText, Recovered, RecoveryCopy, RecoveryItem } from "../src/ipc";
import { t } from "../src/i18n";
import {
  RECOVERY_IDLE_MS,
  RECOVERY_MIN_INTERVAL_MS,
  RecoveryWriter,
  restoreAfterCrash,
} from "../src/state/recovery";
import { ManualClock } from "./helpers/clock";
import { createTabsFixture, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";

async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
}

class FakeRecovery {
  readonly saved = new Map<number, RecoveryCopy>();
  readonly saves: { key: number; copy: RecoveryCopy }[] = [];
  readonly cleared: number[] = [];
  items: RecoveryItem[] = [];
  readonly copies = new Map<number, Recovered>();
  readonly discarded: number[] = [];
  readonly restored: { id: number; key: number }[] = [];

  api = {
    save: (key: number, copy: RecoveryCopy): Promise<void> => {
      this.saved.set(key, copy);
      this.saves.push({ key, copy });
      return Promise.resolve();
    },
    clear: (key: number): Promise<void> => {
      this.saved.delete(key);
      this.cleared.push(key);
      return Promise.resolve();
    },
    pending: (): Promise<RecoveryItem[]> => Promise.resolve(this.items),
    restore: (id: number, key: number): Promise<Recovered> => {
      this.restored.push({ id, key });
      const copy = this.copies.get(id);
      if (!copy) {
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- objet AppError, comme Tauri
        return Promise.reject({ kind: "unknownPendingOpen", path: "" });
      }
      return Promise.resolve(copy);
    },
    discard: (id: number): Promise<void> => {
      this.discarded.push(id);
      return Promise.resolve();
    },
  };
}

let current: TabsFixture | null = null;
afterEach(() => {
  current?.destroy();
  current = null;
});

function setup(): { fx: TabsFixture; clock: ManualClock; rec: FakeRecovery } {
  const fx = createTabsFixture();
  current = fx;
  const clock = new ManualClock();
  const rec = new FakeRecovery();
  new RecoveryWriter({ workspace: fx.workspace, api: rec.api, clock });
  return { fx, clock, rec };
}

describe("6.8 : copies de récupération", () => {
  it("2 s après la dernière frappe, documents sans titre compris ; jamais dans le fichier", async () => {
    const { fx, clock, rec } = setup();
    const tab = fx.workspace.active;
    typeAtEnd(fx, tab, "brouillon");
    clock.advance(RECOVERY_IDLE_MS - 100);
    typeAtEnd(fx, tab, " suite");
    clock.advance(RECOVERY_IDLE_MS - 100);
    expect(rec.saves).toHaveLength(0);
    clock.advance(200);
    expect(rec.saves).toHaveLength(1);
    expect(rec.saved.get(tab.id)).toEqual({
      name: t.untitled,
      docId: null,
      content: "brouillon suite",
      lineEnding: "lf",
      hasBom: false,
      mode: "raw",
    });
    // Règles 1 et 2 : rien écrit dans un fichier, toujours « modifié ».
    expect(fx.disk.saves).toHaveLength(0);
    expect(tab.store.state.modified).toBe(true);
    await settle();
  });

  it("au plus une copie toutes les 30 s par document", () => {
    const { fx, clock, rec } = setup();
    const tab = fx.workspace.active;
    typeAtEnd(fx, tab, "a");
    clock.advance(RECOVERY_IDLE_MS);
    expect(rec.saves).toHaveLength(1);
    for (let i = 0; i < 10; i++) {
      typeAtEnd(fx, tab, "b");
      clock.advance(RECOVERY_IDLE_MS + 500);
    }
    // 10 × 2,5 s = 25 s : pas encore 30 s depuis la première copie.
    expect(rec.saves).toHaveLength(1);
    clock.advance(RECOVERY_MIN_INTERVAL_MS);
    expect(rec.saves).toHaveLength(2);
    expect(rec.saves[1]?.copy.content).toBe("abbbbbbbbbb");
  });

  it("document enregistré : la copie porte son identifiant (Rust retrouve le chemin)", async () => {
    const { fx, clock, rec } = setup();
    fx.disk.toOpen.push(opened(7, "# Notes\n"));
    const tab = await fx.workspace.open();
    if (!tab) throw new Error("ouverture");
    clock.advance(RECOVERY_IDLE_MS * 2);
    expect(rec.saves).toHaveLength(0); // pas modifié : pas de copie
    typeAtEnd(fx, tab, "!");
    clock.advance(RECOVERY_IDLE_MS);
    expect(rec.saved.get(tab.id)).toMatchObject({ name: "doc7.md", docId: 7 });
  });

  it("effacée après un enregistrement réussi, et quand le texte revient à la version enregistrée", async () => {
    const { fx, clock, rec } = setup();
    fx.disk.toOpen.push(opened(7, "# Notes\n"));
    const tab = await fx.workspace.open();
    if (!tab) throw new Error("ouverture");
    typeAtEnd(fx, tab, "!");
    clock.advance(RECOVERY_IDLE_MS);
    expect(rec.saved.has(tab.id)).toBe(true);
    // Échec d'écriture : la copie reste (rien n'est enregistré).
    fx.disk.failures = 1;
    expect(await tab.files.save()).toBe(false);
    expect(rec.saved.has(tab.id)).toBe(true);
    expect(await tab.files.save()).toBe(true);
    expect(rec.saved.has(tab.id)).toBe(false);
    // Frappe puis annulation (Ctrl+Z) avant la copie : rien n'est écrit.
    typeAtEnd(fx, tab, "?");
    tab.session.execute({ id: "undo" });
    clock.advance(RECOVERY_IDLE_MS);
    expect(rec.saved.has(tab.id)).toBe(false);
  });

  it("effacée quand l'onglet est fermé (« Ne pas enregistrer »)", async () => {
    const { fx, clock, rec } = setup();
    const tab = fx.workspace.active;
    typeAtEnd(fx, tab, "brouillon");
    clock.advance(RECOVERY_IDLE_MS);
    expect(rec.saved.has(tab.id)).toBe(true);
    fx.disk.answers = ["discard"];
    expect(await fx.workspace.closeTab(tab)).toBe(true);
    expect(rec.saved.has(tab.id)).toBe(false);
    expect(rec.cleared).toContain(tab.id);
    // Et plus aucune copie programmée pour cet onglet.
    clock.advance(RECOVERY_MIN_INTERVAL_MS * 2);
    expect(rec.saved.has(tab.id)).toBe(false);
  });

  it("« Annuler » à la fermeture : la copie reste", async () => {
    const { fx, clock, rec } = setup();
    const tab = fx.workspace.active;
    typeAtEnd(fx, tab, "brouillon");
    clock.advance(RECOVERY_IDLE_MS);
    fx.disk.answers = ["cancel"];
    expect(await fx.workspace.closeTab(tab)).toBe(false);
    expect(rec.saved.has(tab.id)).toBe(true);
  });
});

describe("6.8 : récupération au démarrage", () => {
  function item(id: number, name: string, extra: Partial<RecoveryItem> = {}): RecoveryItem {
    return {
      id,
      name,
      savedAt: Date.UTC(2026, 11, 21, 10, 0),
      hasPath: true,
      fileChanged: false,
      fileMissing: false,
      ...extra,
    };
  }

  function copy(content: string, extra: Partial<Recovered> = {}): Recovered {
    return {
      content,
      lineEnding: "crlf",
      hasBom: true,
      mode: "raw",
      docId: 4,
      path: "/doc4.md",
      fileChanged: false,
      ...extra,
    };
  }

  it("« Récupérer » : onglet de départ réutilisé, contenu exact, associé au fichier, marqué modifié", async () => {
    const { fx, clock, rec } = setup();
    rec.items = [item(1, "doc4.md")];
    rec.copies.set(1, copy("# Récupéré\n"));
    const choose = vi.fn<(text: ChoiceText) => Promise<Choice>>(() => Promise.resolve("safe"));
    const start = fx.workspace.active;
    await restoreAfterCrash({ workspace: fx.workspace, api: rec.api, choose, notify: fx.notify });
    expect(choose).toHaveBeenCalledTimes(1);
    const text = choose.mock.calls[0]?.[0];
    expect(text?.safe).toBe(t.recovery.restore);
    expect(text?.risky).toBe(t.recovery.ignore);
    expect(fx.workspace.tabs).toEqual([start]);
    expect(start.session.getMarkdown()).toBe("# Récupéré\n");
    expect(start.store.state).toMatchObject({
      docId: 4,
      path: "/doc4.md",
      lineEnding: "crlf",
      hasBom: true,
      modified: true,
    });
    expect(rec.restored).toEqual([{ id: 1, key: start.id }]);
    expect(fx.infoMessages().join(" ")).toContain(t.recovery.restored("doc4.md"));
    // La copie est reprise par cette session (même clé que l'onglet).
    clock.advance(RECOVERY_IDLE_MS);
    expect(rec.saved.get(start.id)?.content).toBe("# Récupéré\n");
    // Fermer pose la question ; enregistrer règle tout.
    fx.disk.answers = ["cancel"];
    expect(await fx.workspace.closeTab(start)).toBe(false);
    expect(await start.files.save()).toBe(true);
    expect(fx.disk.files.get(4)).toBe("# Récupéré\n");
    expect(start.store.state.modified).toBe(false);
    expect(rec.saved.has(start.id)).toBe(false);
  });

  it("« Ignorer » efface la copie ; fichier changé depuis : dit dans la question et après", async () => {
    const { fx, rec } = setup();
    rec.items = [item(1, "a.md"), item(2, "b.md", { fileChanged: true })];
    rec.copies.set(2, copy("B", { fileChanged: true }));
    const answers: Choice[] = ["risky", "safe"];
    const choose = vi.fn<(text: ChoiceText) => Promise<Choice>>(() =>
      Promise.resolve(answers.shift() ?? "safe"),
    );
    await restoreAfterCrash({ workspace: fx.workspace, api: rec.api, choose, notify: fx.notify });
    expect(rec.discarded).toEqual([1]);
    expect(choose.mock.calls[1]?.[0].message).toContain("le fichier a changé depuis cette copie");
    expect(fx.workspace.active.session.getMarkdown()).toBe("B");
    expect(fx.infoMessages().join(" ")).toContain(t.recovery.restoredChanged("b.md"));
  });

  it("« Plus tard » (aussi Échap) : ni récupérée ni effacée, proposée au prochain démarrage", async () => {
    const { fx, rec } = setup();
    rec.items = [item(1, "a.md")];
    rec.copies.set(1, copy("A"));
    const choose = vi.fn<(text: ChoiceText) => Promise<Choice>>(() => Promise.resolve("later"));
    await restoreAfterCrash({ workspace: fx.workspace, api: rec.api, choose, notify: fx.notify });
    expect(choose.mock.calls[0]?.[0].later).toBe(t.recovery.later);
    expect(rec.restored).toEqual([]);
    expect(rec.discarded).toEqual([]);
    expect(fx.workspace.active.session.getMarkdown()).toBe("");
    expect(fx.infoMessages().join(" ")).toContain(t.recovery.postponed("a.md"));
  });

  it("document sans titre et onglet déjà utilisé : nouvel onglet, sans chemin", async () => {
    const { fx, rec } = setup();
    typeAtEnd(fx, fx.workspace.active, "déjà là");
    rec.items = [item(1, t.untitled, { hasPath: false })];
    rec.copies.set(
      1,
      copy("brouillon", { docId: null, path: null, lineEnding: "lf", hasBom: false }),
    );
    await restoreAfterCrash({
      workspace: fx.workspace,
      api: rec.api,
      choose: () => Promise.resolve("safe"),
      notify: fx.notify,
    });
    expect(fx.workspace.tabs).toHaveLength(2);
    const tab = fx.workspace.active;
    expect(tab.session.getMarkdown()).toBe("brouillon");
    expect(tab.store.state).toMatchObject({ docId: null, path: null, modified: true });
  });

  it("copie en mode formaté mais à risque : restaurée en brut, Milkdown ne l'analyse pas", async () => {
    const seen: string[] = [];
    const fx = createTabsFixture({ onRichContent: (md) => seen.push(md) });
    current = fx;
    const rec = new FakeRecovery();
    rec.items = [item(1, "doc4.md")];
    rec.copies.set(1, copy("---\ntitle: secret\n---\n\nTexte\n", { mode: "rich" }));
    await restoreAfterCrash({
      workspace: fx.workspace,
      api: rec.api,
      choose: () => Promise.resolve("safe"),
      notify: fx.notify,
    });
    await settle();
    expect(fx.workspace.active.session.mode).toBe("raw");
    expect(seen.some((md) => md.includes("secret"))).toBe(false);
  });

  it("main.ts : la récupération attend l'affichage de la fenêtre ; les copies sont écrites", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const main = readFileSync(join(import.meta.dirname, "..", "src", "main.ts"), "utf8");
    expect(main).toMatch(/new RecoveryWriter\(\{ workspace, api: tauriRecoveryApi/);
    // UF3 (0.5.1) : modifié. La promesse est gardée (`recovered`) pour que la question
    // des mises à jour attende la fin de ces questions ; elle est toujours lancée après
    // l'affichage de la fenêtre et attendue au même endroit.
    expect(main).toMatch(
      /markRevealed\(\);[\s\S]*?const recovered = restoreAfterCrash\([\s\S]*?updates\.start\(recovered\);\s*await recovered;/,
    );
  });
});
