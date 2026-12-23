// @vitest-environment jsdom
/**
 * P2 : parties de l'interface chargées à la demande (recherche, dialogues
 * d'insertion, paramètres, export). Premier appui (bouton ou raccourci) : chargement
 * puis ouverture ; pas de double ouverture pendant le chargement ; un échec donne un
 * message et laisse l'application utilisable (nouvel essai possible).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { lazyModule } from "../src/ui/lazy";
import { createLazyFindPanel, createLazyInsertDialogs } from "../src/ui/lazy-ui";
import type { FindPanel, FindPanelDeps } from "../src/ui/find-panel";
import type { InsertDialogs } from "../src/ui/insert-dialogs";
import type { EditCommand } from "../src/editor/types";
import { en } from "../src/i18n/en";
import { fr } from "../src/i18n/fr";

const read = (...p: string[]): string =>
  readFileSync(join(import.meta.dirname, "..", ...p), "utf8");

/** Promesse résolue à la main (chargement en cours). */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

const findDeps: FindPanelDeps = {
  target: () => null,
  onTargetChange: () => undefined,
  focusEditor: () => undefined,
};

function fakeFindModule() {
  const opened: boolean[] = [];
  let open = false;
  const panel: FindPanel = {
    element: document.createElement("div"),
    open: (replace) => {
      opened.push(replace);
      open = true;
    },
    close: () => {
      open = false;
    },
    get isOpen() {
      return open;
    },
  };
  const createFindPanel = vi.fn(() => panel);
  return {
    module: { createFindPanel } as unknown as typeof import("../src/ui/find-panel"),
    opened,
    createFindPanel,
    panel,
  };
}

describe("P2 : lazyModule", () => {
  it("un seul chargement, partagé par les appels simultanés, puis gardé", async () => {
    const d = deferred<{ v: number }>();
    const loader = vi.fn(() => d.promise);
    const onError = vi.fn();
    const m = lazyModule(loader, onError);
    const a = m.load();
    const b = m.load();
    d.resolve({ v: 1 });
    expect(await a).toEqual({ v: 1 });
    expect(await b).toEqual({ v: 1 });
    expect(await m.load()).toEqual({ v: 1 });
    expect(m.current).toEqual({ v: 1 });
    expect(loader).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("échec : message, null, puis un nouvel appel réessaie", async () => {
    const loader = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("fichier manquant"))
      .mockResolvedValueOnce("ok");
    const onError = vi.fn();
    const m = lazyModule(loader, onError);
    expect(await m.load()).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(m.current).toBeNull();
    expect(await m.load()).toBe("ok");
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe("P2 : recherche chargée au premier Ctrl+F / Ctrl+H", () => {
  it("premier appui : chargée, placée, ouverte ; appuis pendant le chargement : une seule ouverture", async () => {
    const d = deferred<typeof import("../src/ui/find-panel")>();
    const fake = fakeFindModule();
    const mount = vi.fn();
    const panel = createLazyFindPanel(findDeps, mount, vi.fn(), () => d.promise);
    expect(panel.isOpen).toBe(false);
    panel.open(false); // Ctrl+F
    panel.open(true); // Ctrl+H avant la fin du chargement
    panel.open(false);
    expect(mount).not.toHaveBeenCalled();
    d.resolve(fake.module);
    await flush();
    expect(fake.createFindPanel).toHaveBeenCalledTimes(1);
    expect(mount).toHaveBeenCalledTimes(1);
    expect(mount).toHaveBeenCalledWith(fake.panel.element);
    // Une seule ouverture, avec « Remplacer » puisque Ctrl+H a été demandé.
    expect(fake.opened).toEqual([true]);
    expect(panel.isOpen).toBe(true);
    // Ensuite : appel direct, sans attente.
    panel.close();
    expect(panel.isOpen).toBe(false);
    panel.open(false);
    expect(fake.opened).toEqual([true, false]);
  });

  it("échec du chargement : message, rien d'ouvert ; le nouvel essai fonctionne", async () => {
    const fake = fakeFindModule();
    const onError = vi.fn();
    const load = vi
      .fn<() => Promise<typeof import("../src/ui/find-panel")>>()
      .mockRejectedValueOnce(new Error("fichier manquant"))
      .mockResolvedValueOnce(fake.module);
    const mount = vi.fn();
    const panel = createLazyFindPanel(findDeps, mount, onError, load);
    panel.open(false);
    await flush();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(mount).not.toHaveBeenCalled();
    expect(panel.isOpen).toBe(false);
    panel.close(); // Échap : sans effet, sans erreur
    panel.open(false);
    await flush();
    expect(mount).toHaveBeenCalledTimes(1);
    expect(panel.isOpen).toBe(true);
  });

  it("vraie recherche : le module se charge et son panneau s'ouvre", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const panel = createLazyFindPanel(
      findDeps,
      (el) => {
        host.append(el);
      },
      vi.fn(),
    );
    panel.open(true);
    await vi.waitFor(() => {
      expect(panel.isOpen).toBe(true);
    });
    expect(host.querySelector('[role="search"]')).not.toBeNull();
    host.remove();
  });
});

describe("P2 : dialogues d'insertion chargés au premier usage", () => {
  const link: EditCommand = { id: "link", href: "https://example.com", text: "x" };
  function fakeInsertModule() {
    const pending = deferred<EditCommand | null>();
    const dialogs: InsertDialogs = {
      link: vi.fn(() => pending.promise),
      image: vi.fn(() => Promise.resolve(null)),
      codeBlock: vi.fn(() => Promise.resolve(null)),
      table: vi.fn(() => Promise.resolve(null)),
    };
    const createInsertDialogs = vi.fn(() => dialogs);
    return {
      module: { createInsertDialogs } as unknown as typeof import("../src/ui/insert-dialogs"),
      dialogs,
      pending,
      createInsertDialogs,
    };
  }
  const deps = { chooseImage: () => Promise.resolve(null), restoreFocus: () => undefined };

  it("Ctrl+K deux fois : un seul dialogue ; la commande du premier est rendue", async () => {
    const d = deferred<typeof import("../src/ui/insert-dialogs")>();
    const fake = fakeInsertModule();
    const lazy = createLazyInsertDialogs(deps, vi.fn(), () => d.promise);
    const first = lazy.link();
    const second = lazy.link(); // pendant le chargement
    d.resolve(fake.module);
    expect(await second).toBeNull();
    await flush();
    expect(fake.dialogs.link).toHaveBeenCalledTimes(1);
    expect(await lazy.table()).toBeNull(); // dialogue de lien encore ouvert : rien
    fake.pending.resolve(link);
    expect(await first).toEqual(link);
    expect(fake.createInsertDialogs).toHaveBeenCalledTimes(1);
    // Ensuite, un autre dialogue s'ouvre normalement.
    await lazy.table();
    expect(fake.dialogs.table).toHaveBeenCalledTimes(1);
  });

  it("échec du chargement : rien n'est inséré, message ; nouvel essai possible", async () => {
    const fake = fakeInsertModule();
    const onError = vi.fn();
    const load = vi
      .fn<() => Promise<typeof import("../src/ui/insert-dialogs")>>()
      .mockRejectedValueOnce(new Error("fichier manquant"))
      .mockResolvedValueOnce(fake.module);
    const lazy = createLazyInsertDialogs(deps, onError, load);
    expect(await lazy.image()).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(await lazy.image()).toBeNull();
    expect(fake.dialogs.image).toHaveBeenCalledTimes(1);
  });
});

describe("P2 : câblage dans main.ts", () => {
  const main = read("src", "main.ts");

  it("aucun import statique des parties chargées à la demande", () => {
    for (const module of [
      "./ui/settings-panel",
      "./ui/insert-dialogs",
      "./ui/find-panel",
      "./commands/export",
      "./export/print-frame",
    ]) {
      expect(main, module).not.toMatch(new RegExp(`^import \\{[^}]*\\} from "${module}";`, "mu"));
    }
    for (const module of ["./ui/settings-panel", "./commands/export", "./export/print-frame"]) {
      expect(main, module).toContain(`import("${module}")`);
    }
  });

  it("paramètres et export : pas de double ouverture pendant le chargement ; message en cas d'échec", () => {
    expect(main).toMatch(/if \(settingsOpen\) return;/u);
    expect(main).toMatch(/if \(exportLoading\) return;/u);
    for (const what of ["settings", "find", "insert", "export"]) {
      expect(main).toContain(`loadFailed(t.loading.${what})`);
    }
  });

  it("messages d'échec dans les deux langues", () => {
    expect(fr.loading.failed(fr.loading.find)).toBe(
      "Impossible de charger la recherche. Vos documents ne sont pas touchés ; réessayez, ou redémarrez Celvrite.",
    );
    expect(en.loading.failed(en.loading.settings)).toBe(
      "Could not load the settings panel. Your documents are not affected; try again, or restart Celvrite.",
    );
  });
});
