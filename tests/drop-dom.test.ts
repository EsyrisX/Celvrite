// @vitest-environment jsdom
/**
 * 5.6 : glisser-déposer. Garde-fou (la page n'est jamais remplacée), images
 * insérées dans l'ordre (brut et formaté), `.md` ouvert par le même chemin que
 * « Ouvrir », autres éléments ignorés avec un message ; le front ne voit aucun chemin.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TextSelection } from "@milkdown/kit/prose/state";
import { altFromName, handleDrop, type DropDeps } from "../src/commands/drop";
import { installDropGuard } from "../src/commands/drop-guard";
import type { ChosenImage, DocId, DropPayload, OpenOutcome } from "../src/ipc";
import { t } from "../src/i18n";
import type { Tab } from "../src/state/workspace";
import { createTabsFixture, loadFile, opened, rawView, type TabsFixture } from "./helpers/tabs";

const root = join(import.meta.dirname, "..");

describe("5.6 : la page n'est jamais remplacée", () => {
  it("dragover et drop non traités sont annulés (fichier, lien, texte)", () => {
    const win = new EventTarget() as unknown as Window;
    installDropGuard(win);
    for (const type of ["dragover", "drop"]) {
      const event = new Event(type, { cancelable: true });
      win.dispatchEvent(event);
      expect(event.defaultPrevented, type).toBe(true);
    }
  });

  it("dans la vraie fenêtre : un dépôt sur la barre d'outils est annulé", () => {
    installDropGuard(window);
    const toolbar = document.createElement("div");
    document.body.append(toolbar);
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    toolbar.dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);
    toolbar.remove();
  });

  it("main.ts installe le garde-fou juste après la protection R1", () => {
    const main = readFileSync(join(root, "src", "main.ts"), "utf8");
    const body = main.slice(main.indexOf("function main(): void {"));
    const statements = body
      .split("\n")
      .slice(1)
      .filter((line) => /^\s+[a-zA-Z]/.test(line))
      .map((line) => line.trim());
    expect(statements.slice(0, 2)).toEqual([
      "installReloadGuard(window);",
      "installDropGuard(window);",
    ]);
  });

  it("tauri.conf.json : les fichiers déposés vont à Rust (dragDropEnabled)", () => {
    const conf = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8")) as {
      app: { windows: { dragDropEnabled?: boolean }[] };
    };
    for (const w of conf.app.windows) expect(w.dragDropEnabled).toBe(true);
  });

  it("Rust refuse toute navigation hors de l'application (garde branchée)", () => {
    const lib = readFileSync(join(root, "src-tauri", "src", "lib.rs"), "utf8");
    expect(lib).toContain(".plugin(navigation_guard())");
    expect(lib).toContain("drop::navigation_allowed(url");
  });
});

describe("5.6 : traitement d'un dépôt", () => {
  let fx: TabsFixture;
  let notices: { message: string; kind: string }[];
  let inserted: { docId: DocId | null; dropId: number }[];
  let openedIds: number[];
  let links: Record<number, ChosenImage | Error>;

  const payload = (items: DropPayload["items"]): DropPayload => ({ items, x: 10, y: 20 });

  function deps(tab: () => Tab): DropDeps {
    return {
      // Sous jsdom, pas de mise en page : `posAtCoords` donne une position sans
      // rapport avec le point. Le curseur reste où le test l'a mis ; le point de
      // dépôt est vérifié dans l'application compilée.
      placeCursorAt: () => false,
      execute: (command) => tab().session.execute(command),
      focus: () => undefined,
      docId: () => tab().store.state.docId,
      insertImage: (docId, dropId) => {
        inserted.push({ docId, dropId });
        const link = links[dropId];
        // Tauri rejette avec l'objet AppError sérialisé.
        if (!link || link instanceof Error)
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
          return Promise.reject({ kind: "notAnImage", path: "x" });
        return Promise.resolve(link);
      },
      openMarkdown: async (dropId) => {
        openedIds.push(dropId);
        return fx.workspace.openDropped(dropId);
      },
      notify: (message, kind) => notices.push({ message, kind }),
    };
  }

  beforeEach(() => {
    notices = [];
    inserted = [];
    openedIds = [];
    links = {
      1: { markdownPath: "images/a.png", absolute: false },
      2: { markdownPath: "images/b%20c.jpg", absolute: false },
    };
    const files: Record<number, OpenOutcome> = {
      7: opened(70, "# Déposé\n"),
      8: { kind: "alreadyOpen", docId: 1 },
    };
    fx = createTabsFixture({
      openDropped: (dropId) => {
        const outcome = files[dropId];
        if (outcome) return Promise.resolve(outcome);
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        return Promise.reject({ kind: "unknownDrop", path: "" });
      },
    });
  });

  afterEach(() => {
    fx.destroy();
  });

  it("mode brut : images insérées dans l'ordre, au curseur, pour le document affiché", async () => {
    const tab = fx.workspace.active;
    loadFile(tab, 1, "Avant\n");
    rawView(tab).dispatch({ selection: { anchor: 5 } }); // fin de « Avant »
    await handleDrop(
      payload([
        { id: 1, name: "a.png", kind: "image" },
        { id: 2, name: "b c.jpg", kind: "image" },
      ]),
      deps(() => fx.workspace.active),
    );
    expect(inserted).toEqual([
      { docId: 1, dropId: 1 },
      { docId: 1, dropId: 2 },
    ]);
    expect(tab.session.getMarkdown()).toBe("Avant![a](images/a.png)![b c](images/b%20c.jpg)\n");
    expect(notices).toEqual([]);
  });

  it("mode formaté : images insérées dans l'ordre", async () => {
    const tab = fx.workspace.active;
    loadFile(tab, 1, "Avant\n");
    await tab.modes.switchTo("rich");
    const pm = fx.richView();
    pm.dispatch(pm.state.tr.setSelection(TextSelection.create(pm.state.doc, 6)));
    await handleDrop(
      payload([
        { id: 1, name: "a.png", kind: "image" },
        { id: 2, name: "b c.jpg", kind: "image" },
      ]),
      deps(() => fx.workspace.active),
    );
    expect(tab.session.getMarkdown()).toBe("Avant![a](images/a.png)![b c](images/b%20c.jpg)\n");
  });

  it("une image refusée par Rust : message d'erreur, les autres sont insérées", async () => {
    const tab = fx.workspace.active;
    loadFile(tab, 1, "");
    await handleDrop(
      payload([
        { id: 3, name: "faux.png", kind: "image" },
        { id: 1, name: "a.png", kind: "image" },
      ]),
      deps(() => fx.workspace.active),
    );
    expect(tab.session.getMarkdown()).toContain("![a](images/a.png)");
    expect(notices).toEqual([{ message: t.errors.notAnImage("x"), kind: "error" }]);
  });

  it("document jamais enregistré : chemin absolu et message d'information", async () => {
    links[1] = { markdownPath: "file:///home/moi/a.png", absolute: true };
    await handleDrop(
      payload([{ id: 1, name: "a.png", kind: "image" }]),
      deps(() => fx.workspace.active),
    );
    expect(inserted).toEqual([{ docId: null, dropId: 1 }]);
    expect(fx.workspace.active.session.getMarkdown()).toContain("![a](file:///home/moi/a.png)");
    expect(notices).toEqual([{ message: t.drop.absoluteUnsaved, kind: "info" }]);
  });

  it("fichier .md : ouvert dans un onglet ; déjà ouvert : onglet réactivé", async () => {
    const first = fx.workspace.active;
    loadFile(first, 1, "# Un\n");
    await handleDrop(
      payload([{ id: 7, name: "depose.md", kind: "markdown" }]),
      deps(() => fx.workspace.active),
    );
    expect(fx.workspace.tabs).toHaveLength(2);
    expect(fx.workspace.active.store.state.docId).toBe(70);
    expect(fx.workspace.active.session.getMarkdown()).toBe("# Déposé\n");
    await handleDrop(
      payload([{ id: 8, name: "un.md", kind: "markdown" }]),
      deps(() => fx.workspace.active),
    );
    expect(fx.workspace.active).toBe(first);
    expect(fx.workspace.tabs).toHaveLength(2);
    expect(openedIds).toEqual([7, 8]);
  });

  it("dossiers et autres fichiers : ignorés, avec un message qui les nomme", async () => {
    const before = fx.workspace.active.session.getMarkdown();
    await handleDrop(
      payload([
        { id: 0, name: "photos", kind: "folder" },
        { id: 0, name: "rapport.pdf", kind: "other" },
      ]),
      deps(() => fx.workspace.active),
    );
    expect(fx.workspace.active.session.getMarkdown()).toBe(before);
    expect(notices).toEqual([{ message: t.drop.ignored(["photos", "rapport.pdf"]), kind: "info" }]);
    expect(inserted).toEqual([]);
  });

  it("texte alternatif : nom sans extension", () => {
    expect(altFromName("chat roux.png")).toBe("chat roux");
    expect(altFromName("archive.tar.gz")).toBe("archive.tar");
    expect(altFromName(".cache")).toBe(".cache");
    expect(altFromName("sans")).toBe("sans");
  });
});
