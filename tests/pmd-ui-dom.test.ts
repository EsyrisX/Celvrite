// @vitest-environment jsdom
/**
 * F1 (0.4.0, recette 41.11) : quand le document actif n'est pas un PMD, le volet de
 * l'aperçu PMD est masqué (pas seulement vidé) : sinon il occupe toute la hauteur et
 * repousse l'éditeur Markdown sous la barre d'état. Avec de vrais onglets, le vrai
 * module de l'aperçu (`src/pmd/view.ts`) et `followActiveDocument`, comme `main.ts` :
 * (a) activation d'un onglet Markdown ; (b) le même onglet devient Markdown après
 * « Enregistrer sous » en `.md` ; (c) session restaurée : un PMD en aperçu, puis un
 * `.md` actif. Retour sur l'onglet PMD : l'aperçu est de nouveau affiché.
 */
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import type { PmdApi, PmdFileApi, PmdInfo, PmdSaveAsPick } from "../src/ipc";
import { followActiveDocument } from "../src/state/active-tab";
import type { Tab } from "../src/state/workspace";
import { createPmdUi, type PmdUi } from "../src/ui/pmd-ui";
import { createTabsFixture, opened, openedPmd, type TabsFixture } from "./helpers/tabs";

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};

const info = (): PmdInfo => ({ state: "valid", readOnly: [], problems: [], hasLayout: false });

// Aperçu « indisponible » : le volet est créé et affiché comme avec des pages, sans
// charger de page (jsdom ne sait pas lire un `Blob` sous Vitest).
const api: PmdApi = {
  preview: () => Promise.resolve({ kind: "unavailable", reason: "layout", problems: [] }),
  page: () => Promise.reject(new Error("aucune page demandée dans ce test")),
};

/** Double de `pmd_save_as_*` : « Enregistrer sous » en `.md`. */
const toMarkdown: PmdFileApi = {
  save: () => Promise.resolve({ kind: "saved", info: info(), layoutRecorded: false }),
  pickSaveAs: (): Promise<PmdSaveAsPick> =>
    Promise.resolve({ token: 1, format: "markdown", name: "doc7.md", losses: [] }),
  writeSaveAs: () => Promise.resolve({ kind: "saved", docId: 7, path: "/doc7.md", pmd: null }),
};

interface Ui {
  fx: TabsFixture;
  ui: PmdUi;
  host: HTMLElement;
  banner: HTMLElement;
  mode: HTMLElement;
  focused: string[];
  /** Le chargement du module de l'aperçu attend `release()` (session restaurée). */
  release: () => void;
}

let current: Ui | null = null;
afterEach(() => {
  current?.fx.destroy();
  current?.banner.remove();
  current = null;
});

function setup(options: { holdModule?: boolean } = {}): Ui {
  const fx = createTabsFixture({ pmdFiles: toMarkdown });
  const host = fx.host;
  host.classList.add("ml-editor");
  const banner = document.createElement("div");
  document.body.append(banner);
  const mode = document.createElement("button");
  const focused: string[] = [];
  let release = (): void => undefined;
  const hold = options.holdModule
    ? new Promise<void>((r) => {
        release = r;
      })
    : Promise.resolve();
  const ui = createPmdUi({
    editorHost: host,
    banner,
    modeButton: mode,
    setSaveDisabled: () => undefined,
    setSaveAsDisabled: () => undefined,
    setExportUnavailable: () => undefined,
    loadModule: async () => {
      await hold;
      return import("../src/pmd/view");
    },
    api,
    current: () => fx.workspace.active.store.state,
    body: () => fx.workspace.active.session.snapshot().content,
    focusEditor: () => {
      focused.push("editor");
    },
  });
  followActiveDocument(fx.workspace, (state) => {
    ui.apply(state);
  });
  current = { fx, ui, host, banner, mode, focused, release };
  return current;
}

async function openPmd(u: Ui): Promise<Tab> {
  u.fx.disk.toOpen.push(openedPmd(7, "# Rapport\n", info()));
  const tab = await u.fx.workspace.open();
  if (!tab) throw new Error("onglet attendu");
  return tab;
}

async function openMarkdown(u: Ui): Promise<Tab> {
  u.fx.disk.toOpen.push(opened(8, "# Notes\n"));
  const tab = await u.fx.workspace.open();
  if (!tab) throw new Error("onglet attendu");
  return tab;
}

/** L'aperçu PMD est affiché : volet visible, éditeur brut masqué par le CSS. */
function expectPreview(u: Ui): void {
  expect(u.ui.view?.element.hidden).toBe(false);
  expect(u.host.dataset.pmdView).toBe("preview");
  expect(u.mode.textContent).toBe(t.pmd.previewButton);
}

/** L'éditeur Markdown est visible : volet PMD masqué, aucun état PMD restant. */
function expectMarkdown(u: Ui): void {
  expect(u.ui.view === null || u.ui.view.element.hidden).toBe(true);
  expect(u.host.dataset.pmdView).toBeUndefined();
  expect(u.banner.hidden).toBe(true);
  expect(u.mode.textContent).toBe(t.toolbar.richMode);
  expect(u.mode.getAttribute("aria-pressed")).toBe("false");
}

describe("F1 (0.4.0) : volet de l'aperçu PMD masqué pour un document Markdown", () => {
  it("(a) onglet PMD en aperçu, puis un onglet Markdown, puis retour", async () => {
    const u = setup();
    const pmd = await openPmd(u);
    await flush();
    expectPreview(u);
    await openMarkdown(u);
    await flush();
    expectMarkdown(u);
    await u.fx.workspace.activate(pmd);
    await flush();
    expectPreview(u);
  });

  it("(b) le même onglet devient Markdown après « Enregistrer sous » en .md", async () => {
    const u = setup();
    const tab = await openPmd(u);
    await flush();
    expectPreview(u);
    expect(await tab.files.saveAs()).toBe(true);
    await flush();
    expect(tab.store.state.pmd).toBeNull();
    expectMarkdown(u);
  });

  it("(c) session restaurée : PMD en aperçu puis .md actif, avant et après le chargement de l'aperçu", async () => {
    const u = setup({ holdModule: true });
    const pmd = await openPmd(u);
    await openMarkdown(u);
    u.release();
    await flush();
    expectMarkdown(u);
    await u.fx.workspace.activate(pmd);
    await flush();
    expectPreview(u);
    // Le module déjà chargé : même résultat.
    await u.fx.workspace.activate(u.fx.workspace.tabs[1] ?? pmd);
    await flush();
    expectMarkdown(u);
  });

  it("le focus ne reste pas dans le volet masqué", async () => {
    const u = setup();
    await openPmd(u);
    await flush();
    u.ui.view?.element.focus();
    expect(document.activeElement).toBe(u.ui.view?.element);
    await openMarkdown(u);
    await flush();
    expect(u.focused).toContain("editor");
  });
});
