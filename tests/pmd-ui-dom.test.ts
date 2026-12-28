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
import type { Messages } from "../src/i18n/fr";
import type { PmdApi, PmdFileApi, PmdInfo, PmdSaveAsPick } from "../src/ipc";
import type { Tab } from "../src/state/workspace";
import { ActiveTabTarget, followActiveDocument } from "../src/state/active-tab";
import { createFormatToolbar } from "../src/ui/format-toolbar";
import { createPmdUi, showBodyForFind, type PmdUi } from "../src/ui/pmd-ui";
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

describe("X3 (0.4.0) : commandes d'un PMD en aperçu", () => {
  it("Rechercher : un PMD en aperçu passe d'abord en mode brut ; un .md ne change pas", async () => {
    const u = setup();
    const pmd = await openPmd(u);
    expect(pmd.store.state.pmdView).toBe("preview");
    await showBodyForFind(pmd);
    expect(pmd.store.state.pmdView).toBe("raw");
    await showBodyForFind(pmd);
    expect(pmd.store.state.pmdView).toBe("raw");
    const md = await openMarkdown(u);
    const mode = md.store.state.mode;
    await showBodyForFind(md);
    expect(md.store.state.mode).toBe(mode);
  });

  it("barre de mise en forme : désactivée en aperçu avec sa raison, active en brut", async () => {
    const u = setup();
    const pmd = await openPmd(u);
    const toolbar = createFormatToolbar(new ActiveTabTarget(u.fx.workspace));
    toolbar.update();
    const bold = toolbar.element.querySelector<HTMLElement>(`[aria-label="${t.format.bold}"]`);
    expect(bold?.getAttribute("aria-disabled")).toBe("true");
    expect(bold?.title).toContain(t.format.unavailable.pmdPreview);
    await pmd.modes.toggle();
    toolbar.update();
    expect(bold?.getAttribute("aria-disabled")).toBe("false");
    // Commande propre au mode formaté : la raison dit qu'un PMD n'en a pas encore.
    const addRow = toolbar.element.querySelector<HTMLElement>(
      `[aria-label="${t.format.tableAddRow}"]`,
    );
    expect(addRow?.title).toContain(t.format.unavailable.richOnlyPmd);
    toolbar.destroy();
  });
});

describe("X3 (0.4.0) : raisons des commandes désactivées d'un PMD, dans les deux langues", () => {
  it("chaque raison existe en français et en anglais, traduite", async () => {
    const { fr } = await import("../src/i18n/fr");
    const { en } = await import("../src/i18n/en");
    const reasons = (m: Messages): string[] => [
      m.pmd.saveReadOnly,
      m.pmd.exportDisabled,
      m.pmd.noImages,
      m.format.unavailable.readOnlyPmd,
      m.format.unavailable.imageInPmd,
      m.format.unavailable.pmdPreview,
      m.format.unavailable.richOnlyPmd,
    ];
    const [french, english] = [reasons(fr), reasons(en)];
    french.forEach((text, index) => {
      expect(text.length).toBeGreaterThan(0);
      expect(english[index]?.length).toBeGreaterThan(0);
      expect(english[index]).not.toBe(text);
    });
  });
});
