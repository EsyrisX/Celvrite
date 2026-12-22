// @vitest-environment jsdom
/**
 * 6.7 : fichier modifié, supprimé ou renommé par un autre programme. Vrais onglets
 * (CodeMirror, Milkdown partagé, FileController, ModeController) ; Rust est
 * remplacé par un double qui retient, comme `DocumentRegistry`, l'empreinte de ce
 * que MarkLite a lu ou écrit.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Choice, ChoiceText, DocId, FileStatus, ReloadOutcome } from "../src/ipc";
import { FileWatcher } from "../src/state/file-watch";
import type { Tab } from "../src/state/workspace";
import { t } from "../src/i18n";
import { createTabsFixture, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";

async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Double de Rust : contenu du disque et référence (ce que MarkLite a lu ou écrit). */
class FakeRust {
  readonly disk = new Map<DocId, string | null>();
  readonly known = new Map<DocId, string>();
  readonly statusCalls: DocId[] = [];
  readonly reloads: { docId: DocId; allowLarge: boolean }[] = [];
  /** Fichiers « volumineux » (plus de 20 Mo). */
  readonly large = new Set<DocId>();
  /** Fichiers qui ne sont plus en UTF-8. */
  readonly unreadable = new Set<DocId>();
  /** Rechargement retenu (pour taper pendant). */
  reloadGate: Promise<void> | null = null;

  static stamp(content: string): string {
    return `#${content}`;
  }

  external(docId: DocId, content: string | null): void {
    this.disk.set(docId, content);
  }

  /** Écriture de MarkLite (comme `save_entry`) : nouvelle référence. */
  own(docId: DocId, content: string): void {
    this.disk.set(docId, content);
    this.known.set(docId, FakeRust.stamp(content));
  }

  api = {
    status: (docId: DocId): Promise<FileStatus | null> => {
      this.statusCalls.push(docId);
      const content = this.disk.get(docId);
      if (content === undefined) return Promise.resolve(null);
      if (content === null) return Promise.resolve({ state: "missing", stamp: null });
      const stamp = FakeRust.stamp(content);
      return Promise.resolve({
        state: stamp === this.known.get(docId) ? "same" : "changed",
        stamp,
      });
    },
    reload: async (docId: DocId, allowLarge: boolean): Promise<ReloadOutcome> => {
      this.reloads.push({ docId, allowLarge });
      if (this.reloadGate) await this.reloadGate;
      if (this.large.has(docId) && !allowLarge) return { kind: "tooLarge", size: 25 * 1024 * 1024 };
      if (this.unreadable.has(docId)) {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- objet AppError, comme Tauri
        throw { kind: "invalidEncoding", path: `/doc${String(docId)}.md` };
      }
      const content = this.disk.get(docId) ?? "";
      const file = opened(docId, content);
      if (file.kind !== "opened") throw new Error("impossible");
      return { ...file, kind: "reloaded", stamp: FakeRust.stamp(content) };
    },
    confirmReload: (docId: DocId, stamp: string): Promise<void> => {
      this.known.set(docId, stamp);
      return Promise.resolve();
    },
  };
}

interface Setup {
  fx: TabsFixture;
  rust: FakeRust;
  watcher: FileWatcher;
  choose: ReturnType<typeof vi.fn<(text: ChoiceText) => Promise<Choice>>>;
  answers: Choice[];
  confirmLarge: ReturnType<typeof vi.fn<(name: string, size: number) => Promise<boolean>>>;
  focus: { value: boolean };
  /** Ouvre `content` (docId) dans un onglet, comme « Ouvrir ». */
  open(docId: DocId, content: string): Promise<Tab>;
}

let current: TabsFixture | null = null;
afterEach(() => {
  current?.destroy();
  current = null;
});

function setup(
  options: { defaultMode?: "raw" | "rich"; onRichContent?: (md: string) => void } = {},
): Setup {
  const fx = createTabsFixture({
    ...(options.defaultMode ? { defaultMode: options.defaultMode } : {}),
    ...(options.onRichContent ? { onRichContent: options.onRichContent } : {}),
  });
  current = fx;
  const rust = new FakeRust();
  const answers: Choice[] = [];
  const choose = vi.fn<(text: ChoiceText) => Promise<Choice>>(() =>
    Promise.resolve(answers.shift() ?? "safe"),
  );
  const confirmLarge = vi.fn<(name: string, size: number) => Promise<boolean>>(() =>
    Promise.resolve(false),
  );
  const focus = { value: true };
  const watcher = new FileWatcher({
    workspace: fx.workspace,
    api: rust.api,
    choose,
    confirmLarge,
    notify: fx.notify,
    hasFocus: () => focus.value,
    log: (event, fields) => fx.logs.push(`${event} ${JSON.stringify(fields ?? {})}`),
  });
  return {
    fx,
    rust,
    watcher,
    choose,
    answers,
    confirmLarge,
    focus,
    open: async (docId, content) => {
      rust.own(docId, content);
      fx.disk.toOpen.push(opened(docId, content));
      const tab = await fx.workspace.open();
      if (!tab) throw new Error("ouverture");
      await settle();
      return tab;
    },
  };
}

/** Après un Ctrl+S réussi, le disque contient notre version (comme Rust). */
async function save(s: Setup, tab: Tab): Promise<void> {
  expect(await tab.files.save()).toBe(true);
  const docId = tab.store.state.docId;
  if (docId === null) throw new Error("sans titre");
  s.rust.own(docId, s.fx.disk.files.get(docId) ?? "");
}

describe("6.7 : fichier modifié par un autre programme, onglet sans modification", () => {
  it("rechargement automatique, marqué « enregistré », message", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    s.rust.external(1, "v2 externe\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(tab.session.getMarkdown()).toBe("v2 externe\n");
    expect(tab.store.state.modified).toBe(false);
    expect(s.choose).not.toHaveBeenCalled();
    expect(s.rust.known.get(1)).toBe(FakeRust.stamp("v2 externe\n"));
    expect(s.fx.infoMessages().join(" ")).toContain(t.watch.reloaded("doc1.md"));
    // Notre propre enregistrement ensuite : rien de plus.
    typeAtEnd(s.fx, tab, "!");
    await save(s, tab);
    const reloads = s.rust.reloads.length;
    s.watcher.onChanged([1]);
    await settle();
    expect(s.rust.reloads).toHaveLength(reloads);
  });

  it("fichier devenu à risque en mode formaté : repasse en brut avant le chargement (G2)", async () => {
    const seen: string[] = [];
    const s = setup({ defaultMode: "rich", onRichContent: (md) => seen.push(md) });
    const tab = await s.open(1, "# Simple\n");
    await tab.modes.applyDefaultMode("rich");
    await settle();
    expect(tab.session.mode).toBe("rich");
    const risky = "---\ntitle: secret\n---\n\nTexte\n";
    s.rust.external(1, risky);
    s.watcher.onChanged([1]);
    await settle(40);
    expect(tab.session.getMarkdown()).toBe(risky);
    expect(tab.session.mode).toBe("raw");
    expect(tab.store.state.modified).toBe(false);
    expect(s.fx.logs.join("\n")).toMatch(/mode\.message\.ouvert-en-brut/);
    // Milkdown n'a jamais analysé le contenu à risque.
    expect(seen.some((md) => md.includes("secret"))).toBe(false);
  });

  it("6.15 : rechargé ET repassé en brut : un seul message dit les deux", async () => {
    const s = setup({ defaultMode: "rich" });
    const tab = await s.open(1, "# Simple\n");
    await tab.modes.applyDefaultMode("rich");
    await settle();
    expect(tab.session.mode).toBe("rich");
    s.rust.external(1, "---\ntitle: x\n---\n\nTexte\n");
    s.watcher.onChanged([1]);
    await settle(40);
    expect(tab.session.mode).toBe("raw");
    const infos = s.fx.infoMessages();
    expect(infos).toHaveLength(1);
    expect(infos[0]).toContain(t.watch.reloaded("doc1.md"));
    expect(infos[0]).toContain(t.mode.openedInRaw);
    expect(infos[0]).toMatch(/front matter/i);
  });

  it("6.15 : rechargé sans changement de mode : le seul message est « rechargé »", async () => {
    const s = setup({ defaultMode: "rich" });
    const tab = await s.open(1, "# Simple\n");
    await tab.modes.applyDefaultMode("rich");
    await settle();
    s.rust.external(1, "# Simple, modifié\n");
    s.watcher.onChanged([1]);
    await settle(40);
    expect(tab.session.mode).toBe("rich");
    expect(s.fx.infoMessages()).toEqual([t.watch.reloaded("doc1.md")]);
  });

  it("plus en UTF-8 : rien n'est rechargé, texte gardé et marqué modifié, un seul message", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    s.rust.external(1, "caf\u00e9 (latin-1)");
    s.rust.unreadable.add(1);
    s.watcher.onChanged([1]);
    await settle();
    expect(tab.session.getMarkdown()).toBe("v1\n");
    expect(tab.store.state.modified).toBe(true);
    expect(s.fx.errors).toHaveLength(0);
    expect(s.fx.notices.textContent).toContain(t.watch.notReloaded("doc1.md", "").trim());
    expect(s.watcher.blocksAutoSave(tab)).toBe(true);
    // Même version du disque : pas de second message.
    const shown = s.fx.notices.textContent;
    s.watcher.onFocus();
    await settle();
    expect(s.fx.notices.textContent).toBe(shown);
    expect(s.rust.reloads).toHaveLength(1);
  });

  it("plus de 20 Mo : question avant de relire ; refus : texte gardé ; accord : relu", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    s.rust.large.add(1);
    s.rust.external(1, "gros\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.confirmLarge).toHaveBeenCalledTimes(1);
    expect(tab.session.getMarkdown()).toBe("v1\n");
    expect(tab.store.state.modified).toBe(true);
    // Texte affiché différent du disque : une nouvelle modification pose la
    // question ; « Recharger », puis la question de taille.
    s.confirmLarge.mockResolvedValue(true);
    s.answers.push("risky");
    s.rust.external(1, "gros, autre version\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.rust.reloads.at(-1)).toEqual({ docId: 1, allowLarge: true });
    expect(tab.session.getMarkdown()).toBe("gros, autre version\n");
    expect(tab.store.state.modified).toBe(false);
  });
});

describe("6.7 : fichier modifié ailleurs, onglet modifié", () => {
  it("« Garder ma version » : rien n'est rechargé, l'onglet reste modifié, Ctrl+S écrit cette version", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    s.rust.external(1, "v2 externe\n");
    s.answers.push("safe");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
    const text = s.choose.mock.calls[0]?.[0];
    expect(text?.safe).toBe(t.watch.keep);
    expect(text?.risky).toBe(t.watch.reload);
    expect(tab.session.getMarkdown()).toBe("v1 moi\n");
    expect(tab.store.state.modified).toBe(true);
    expect(s.rust.reloads).toHaveLength(0);
    // Même version du disque : pas de nouvelle question (focus, activation...).
    s.watcher.onFocus();
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
    await save(s, tab);
    expect(s.fx.disk.files.get(1)).toBe("v1 moi\n");
    // Une nouvelle modification extérieure : nouvelle question.
    typeAtEnd(s.fx, tab, " encore");
    s.rust.external(1, "v3 externe\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(2);
  });

  it("« Recharger » : le contenu du disque remplace le texte, marqué « enregistré »", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    s.rust.external(1, "v2 externe\n");
    s.answers.push("risky");
    s.watcher.onChanged([1]);
    await settle();
    expect(tab.session.getMarkdown()).toBe("v2 externe\n");
    expect(tab.store.state.modified).toBe(false);
    expect(s.fx.infoMessages().join(" ")).toContain(t.watch.reloadedOnRequest("doc1.md"));
  });

  it("« Décider plus tard » (aussi Échap) : rien ne change ; pas de nouvelle question au retour du focus, mais à l'activation", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    s.rust.external(1, "v2 externe\n");
    s.answers.push("later");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
    expect(s.choose.mock.calls[0]?.[0].later).toBe(t.watch.later);
    expect(tab.session.getMarkdown()).toBe("v1 moi\n");
    expect(tab.store.state.modified).toBe(true);
    expect(s.rust.reloads).toHaveLength(0);
    expect(s.fx.infoMessages().join(" ")).toContain(t.watch.deferred("doc1.md"));
    expect(s.watcher.blocksAutoSave(tab)).toBe(true);
    // Le dialogue fermé, la fenêtre reprend le focus : pas de question en boucle.
    s.watcher.onFocus();
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
    // Retour à l'onglet : la question revient.
    const other = await s.open(2, "autre\n");
    expect(s.fx.workspace.active).toBe(other);
    s.answers.push("safe");
    await s.fx.workspace.activate(tab);
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(2);
    expect(s.watcher.blocksAutoSave(tab)).toBe(false);
  });

  it("onglet inactif : la question attend son activation (rien ne vole le focus)", async () => {
    const s = setup();
    const first = await s.open(1, "v1\n");
    typeAtEnd(s.fx, first, " moi");
    const second = await s.open(2, "autre\n");
    expect(s.fx.workspace.active).toBe(second);
    s.rust.external(1, "v2 externe\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.choose).not.toHaveBeenCalled();
    expect(s.fx.workspace.active).toBe(second);
    expect(s.watcher.blocksAutoSave(first)).toBe(true);
    await s.fx.workspace.activate(first);
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
  });

  it("fenêtre sans le focus : la question attend le retour du focus", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    s.focus.value = false;
    s.rust.external(1, "v2 externe\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.choose).not.toHaveBeenCalled();
    s.focus.value = true;
    s.watcher.onFocus();
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
  });

  it("frappe pendant un rechargement automatique : rien n'est chargé, la question est posée", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    const gate = deferred<undefined>();
    s.rust.reloadGate = gate.promise;
    s.rust.external(1, "v2 externe\n");
    s.answers.push("safe");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.rust.reloads).toHaveLength(1);
    typeAtEnd(s.fx, tab, " moi");
    gate.resolve(undefined);
    s.rust.reloadGate = null;
    await settle();
    expect(tab.session.getMarkdown()).toBe("v1 moi\n");
    expect(s.choose).toHaveBeenCalledTimes(1);
    // La référence de Rust n'a pas bougé : la modification n'est pas oubliée.
    expect(s.rust.known.get(1)).toBe(FakeRust.stamp("v1\n"));
  });
});

describe("6.7 : fichier supprimé ou renommé ailleurs", () => {
  it("texte gardé, onglet « modifié », message ; réapparu identique : de nouveau « enregistré »", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    s.rust.external(1, null);
    s.watcher.onChanged([1]);
    await settle();
    expect(tab.session.getMarkdown()).toBe("v1\n");
    expect(tab.store.state.modified).toBe(true);
    expect(s.fx.infoMessages().join(" ")).toContain(t.watch.missing("doc1.md"));
    expect(s.watcher.blocksAutoSave(tab)).toBe(true);
    s.rust.external(1, "v1\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(tab.store.state.modified).toBe(false);
    expect(s.watcher.blocksAutoSave(tab)).toBe(false);
  });

  it("« Enregistrer » recrée le fichier au chemin d'origine ; une modification faite avant reste comptée", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    s.rust.external(1, null);
    s.watcher.onChanged([1]);
    await settle();
    expect(tab.store.state.modified).toBe(true);
    await save(s, tab);
    expect(s.fx.disk.files.get(1)).toBe("v1 moi\n");
    expect(tab.store.state.modified).toBe(false);
    expect(s.watcher.blocksAutoSave(tab)).toBe(false);
    // Fichier réapparu identique mais texte modifié : reste « modifié ».
    const other = await s.open(2, "a\n");
    typeAtEnd(s.fx, other, "b");
    s.rust.external(2, null);
    s.watcher.onChanged([2]);
    await settle();
    s.rust.external(2, "a\n");
    s.watcher.onChanged([2]);
    await settle();
    expect(other.store.state.modified).toBe(true);
  });

  it("la fermeture d'un onglet dont le fichier a disparu pose la question", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    s.rust.external(1, null);
    s.watcher.onChanged([1]);
    await settle();
    s.fx.disk.answers = ["cancel"];
    expect(await s.fx.workspace.closeTab(tab)).toBe(false);
    expect(s.fx.disk.asked).toEqual(["doc1.md"]);
  });
});

describe("6.7 : croisements (aucun rechargement ni question en double)", () => {
  it("enregistrement en cours : la vérification attend sa fin, et notre écriture ne déclenche rien", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    const hold = deferred<undefined>();
    s.fx.disk.hold = hold.promise;
    const saving = tab.files.save();
    await settle();
    const calls = s.rust.statusCalls.length;
    s.watcher.onChanged([1]);
    await settle();
    expect(s.rust.statusCalls).toHaveLength(calls);
    hold.resolve(undefined);
    s.fx.disk.hold = null;
    expect(await saving).toBe(true);
    s.rust.own(1, "v1 moi\n");
    await settle();
    expect(s.rust.statusCalls.length).toBeGreaterThan(calls);
    expect(s.choose).not.toHaveBeenCalled();
    expect(s.rust.reloads).toHaveLength(0);
  });

  it("question affichée : d'autres signalements n'en posent pas une seconde", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    const answer = deferred<Choice>();
    s.choose.mockImplementationOnce(() => answer.promise);
    s.rust.external(1, "v2\n");
    s.watcher.onChanged([1]);
    await settle();
    s.watcher.onChanged([1]);
    s.watcher.onFocus();
    void s.watcher.check(tab);
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
    answer.resolve("safe");
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
    expect(tab.session.getMarkdown()).toBe("v1 moi\n");
  });

  it("fermeture de la fenêtre en cours : rien avant la réponse ; fenêtre fermée : rien du tout", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    const gate = deferred<undefined>();
    s.fx.disk.questionGate = gate.promise;
    s.fx.disk.answers = ["discard"];
    const closing = s.fx.workspace.canCloseWindow();
    await settle();
    s.rust.external(1, "v2\n");
    s.watcher.onChanged([1]);
    await settle();
    const calls = s.rust.statusCalls.length;
    expect(s.choose).not.toHaveBeenCalled();
    gate.resolve(undefined);
    expect(await closing).toBe(true);
    await settle();
    expect(s.rust.statusCalls).toHaveLength(calls);
    expect(s.choose).not.toHaveBeenCalled();
  });

  it("fermeture refusée (« Annuler ») : la vérification a lieu ensuite", async () => {
    const s = setup();
    const tab = await s.open(1, "v1\n");
    typeAtEnd(s.fx, tab, " moi");
    const gate = deferred<undefined>();
    s.fx.disk.questionGate = gate.promise;
    s.fx.disk.answers = ["cancel"];
    const closing = s.fx.workspace.canCloseWindow();
    await settle();
    s.rust.external(1, "v2\n");
    s.watcher.onChanged([1]);
    await settle();
    expect(s.choose).not.toHaveBeenCalled();
    gate.resolve(undefined);
    expect(await closing).toBe(false);
    await settle();
    expect(s.choose).toHaveBeenCalledTimes(1);
  });

  it("document sans titre ou onglet fermé : rien", async () => {
    const s = setup();
    await s.watcher.check(s.fx.workspace.active);
    expect(s.rust.statusCalls).toHaveLength(0);
    const tab = await s.open(1, "v1\n");
    s.rust.external(1, "v2\n");
    await s.fx.workspace.closeTab(tab);
    s.watcher.onChanged([1]);
    await settle();
    expect(s.rust.reloads).toHaveLength(0);
  });
});

describe("6.7 : câblage dans main.ts", () => {
  it("signalements de Rust, retour du focus, questions après l'affichage de la fenêtre", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const main = readFileSync(join(import.meta.dirname, "..", "src", "main.ts"), "utf8");
    expect(main).toMatch(
      /tauriWatchApi\.onChanged\(\(docIds\) => \{\s*fileWatcher\.onChanged\(docIds\);/,
    );
    expect(main).toMatch(/if \(focused\) fileWatcher\.onFocus\(\);/);
    expect(main).toMatch(
      /choose: async \(text\) => \{\s*await revealed;\s*return choiceApi\.choose\(text\);/,
    );
    expect(main).toMatch(/hasFocus: \(\) => document\.hasFocus\(\)/);
  });
});
