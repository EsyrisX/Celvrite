// @vitest-environment jsdom
/**
 * V2 (0.4.0) : aperçu d'un document PMD (`src/pmd/view.ts`) et éléments d'interface
 * qui en dépendent :
 * - pages affichées seulement en `<img>` (adresses `blob:`), chargées une par une
 *   quand elles approchent de la zone visible, avec un texte alternatif ;
 * - la CSP n'est pas élargie ;
 * - bandeau (lecture seule, erreurs, « et N autres »), badges, barre d'état, menu
 *   d'export, barre de mise en forme, images déposées refusées.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleDrop } from "../src/commands/drop";
import { t } from "../src/i18n";
import type { PmdApi, PmdInfo, PmdPreview, PmdProblem } from "../src/ipc";
import { BANNER_MAX, createPmdView, renderPmdBanner } from "../src/pmd/view";
import { ActiveTabTarget } from "../src/state/active-tab";
import { createExportMenu } from "../src/ui/export-menu";
import { EXPORT_FORMATS } from "../src/export/formats";
import { createFormatToolbar } from "../src/ui/format-toolbar";
import { createStatusBar } from "../src/ui/status-bar";
import { createTabBar } from "../src/ui/tab-bar";
import { createTabsFixture, openedPmd, type TabsFixture } from "./helpers/tabs";

// jsdom n'a pas `scrollIntoView` (la barre d'onglets fait défiler l'onglet actif).
Element.prototype.scrollIntoView = (): void => undefined;

const flush = () => new Promise((r) => setTimeout(r, 0));

function problem(line: number | null, code = "unknown-id"): PmdProblem {
  return { code, message: `message ${code}`, bodyLine: line, fileLine: (line ?? 0) + 4 };
}

function info(over: Partial<PmdInfo> = {}): PmdInfo {
  return { state: "valid", readOnly: [], problems: [], hasLayout: false, ...over };
}

/** Fausse API : 3 pages A4 ; chaque page est un SVG reconnaissable. */
function fakeApi(
  preview: PmdPreview = {
    kind: "pages",
    count: 3,
    widthPt: "595.276",
    heightPt: "841.890",
    key: 0,
  },
) {
  const pages: number[] = [];
  const keys: number[] = [];
  const api: PmdApi = {
    preview: vi.fn(() => Promise.resolve(preview)),
    page: vi.fn((_docId: number, key: number, index: number) => {
      pages.push(index);
      keys.push(key);
      return Promise.resolve(
        `<svg xmlns="http://www.w3.org/2000/svg"><!-- page ${String(index)} --></svg>`,
      );
    }),
  };
  return { api, pages, keys };
}

/** Observation manuelle : `visible(i)` fait « apparaître » la page i. */
function manualObserver() {
  const callbacks = new Map<Element, () => void>();
  return {
    observe: (element: Element, _root: Element, onVisible: () => void) => {
      callbacks.set(element, onVisible);
      return () => callbacks.delete(element);
    },
    visible: (element: Element | undefined) => {
      if (!element) throw new Error("page absente");
      callbacks.get(element)?.();
    },
    count: () => callbacks.size,
  };
}

describe("V2 (0.4.0) : aperçu page par page", () => {
  it("pages en <img> blob:, chargées à la demande, avec texte alternatif", async () => {
    const { api, pages } = fakeApi();
    const observer = manualObserver();
    const urls: string[] = [];
    const view = createPmdView({
      api,
      observe: observer.observe,
      createUrl: (blob) => {
        expect(blob.type).toBe("image/svg+xml");
        urls.push(`blob:celvrite/${String(urls.length)}`);
        return urls.at(-1) ?? "";
      },
      revokeUrl: () => undefined,
    });
    view.show(7, info(), null);
    await flush();
    expect(view.element.querySelector(".ml-pmd-notice")?.textContent).toBe(t.pmd.notInteractive);
    const figures = [...view.element.querySelectorAll("figure")];
    expect(figures).toHaveLength(3);
    const imgs = [...view.element.querySelectorAll("img")];
    expect(imgs.map((img) => img.alt)).toEqual(["Page 1 sur 3", "Page 2 sur 3", "Page 3 sur 3"]);
    // Rien n'est demandé avant qu'une page n'approche de la zone visible.
    expect(pages).toEqual([]);
    expect(imgs.every((img) => img.getAttribute("src") === null)).toBe(true);
    observer.visible(figures[1]);
    await flush();
    expect(pages).toEqual([1]);
    expect(imgs[1]?.getAttribute("src")).toBe("blob:celvrite/0");
    // La page n'est jamais insérée dans le DOM : aucun SVG, aucun commentaire de page.
    expect(view.element.querySelector("svg")).toBeNull();
    expect(view.element.innerHTML).not.toContain("page 1");
    // Taille d'une page (points vers pixels), multipliée par le zoom en CSS.
    const list = view.element.querySelector<HTMLElement>(".ml-pmd-pages");
    expect(list?.style.getPropertyValue("--ml-pmd-page-width")).toBe(
      `${String(595.276 * (96 / 72))}px`,
    );
  });

  it("un autre document : adresses révoquées, observations arrêtées", async () => {
    const { api } = fakeApi();
    const observer = manualObserver();
    const revoked: string[] = [];
    const view = createPmdView({
      api,
      observe: observer.observe,
      createUrl: () => "blob:x",
      revokeUrl: (url) => revoked.push(url),
    });
    view.show(7, info(), null);
    await flush();
    observer.visible(view.element.querySelector("figure") ?? undefined);
    await flush();
    expect(observer.count()).toBe(3);
    const same = info();
    view.show(8, same, null);
    expect(revoked).toEqual(["blob:x"]);
    await flush();
    expect(observer.count()).toBe(3); // les 3 nouvelles pages seulement
    // Même document, même état : rien n'est refait.
    view.show(8, same, null);
    expect(api.preview).toHaveBeenCalledTimes(2);
  });

  it("E1 : corps modifié envoyé avec l'aperçu, clé redonnée pour chaque page", async () => {
    const { api, keys } = fakeApi({
      kind: "pages",
      count: 2,
      widthPt: "595.276",
      heightPt: "841.890",
      key: 41,
    });
    const observer = manualObserver();
    const view = createPmdView({ api, observe: observer.observe, createUrl: () => "blob:x" });
    const same = info();
    view.show(7, same, "# Modifié\n");
    await flush();
    expect(api.preview).toHaveBeenLastCalledWith(7, "# Modifié\n");
    const notices = [...view.element.querySelectorAll(".ml-pmd-notice")].map((p) => p.textContent);
    expect(notices).toEqual([t.pmd.notInteractive, t.pmd.previewUnsaved]);
    observer.visible(view.element.querySelector("figure") ?? undefined);
    await flush();
    expect(keys).toEqual([41]);
    // Même corps : rien n'est redemandé ; autre corps, ou fichier enregistré : si.
    view.show(7, same, "# Modifié\n");
    expect(api.preview).toHaveBeenCalledTimes(1);
    view.show(7, same, "# Autre\n");
    view.show(7, same, null);
    expect(api.preview).toHaveBeenCalledTimes(3);
    expect(api.preview).toHaveBeenLastCalledWith(7, null);
  });

  it("aperçu indisponible : la raison et les erreurs", async () => {
    const { api } = fakeApi({
      kind: "unavailable",
      reason: "layout",
      problems: [problem(1, "no-font")],
    });
    const view = createPmdView({ api, observe: manualObserver().observe });
    view.show(7, info(), null);
    await flush();
    expect(view.element.querySelector(".ml-pmd-unavailable")?.textContent).toBe(
      t.pmd.previewUnavailable.layout,
    );
    expect(view.element.querySelector("li")?.textContent).toBe(
      "ligne 1 : message no-font (no-font)",
    );
    expect(view.element.querySelector("img")).toBeNull();
  });

  it("page en échec : un message à sa place", async () => {
    const { api } = fakeApi();
    api.page = () => Promise.reject(new Error("perdue"));
    const observer = manualObserver();
    const view = createPmdView({ api, observe: observer.observe });
    view.show(7, info(), null);
    await flush();
    observer.visible(view.element.querySelector("figure") ?? undefined);
    await flush();
    expect(view.element.querySelector("figcaption")?.textContent).toBe(t.pmd.pageFailed(1));
  });
});

describe("V2 (0.4.0) : CSP inchangée", () => {
  it("img-src permet blob: (déjà avant la 0.4.0), rien n'est élargi", () => {
    const conf = JSON.parse(
      readFileSync(join(process.cwd(), "src-tauri/tauri.conf.json"), "utf8"),
    ) as { app: { security: { csp: string } } };
    expect(conf.app.security.csp).toBe(
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: asset: http://asset.localhost; connect-src ipc: http://ipc.localhost",
    );
  });
});

describe("V2 (0.4.0) : bandeau d'un document PMD", () => {
  const banner = () => document.createElement("div");

  it("erreurs : les premières, avec leur ligne du corps, puis « et N autres »", () => {
    const el = banner();
    const problems = [problem(3), problem(null, "bad-meta"), problem(9), problem(12), problem(15)];
    renderPmdBanner(el, { pmd: info({ state: "errors", problems }), pmdView: "preview" });
    expect(el.hidden).toBe(false);
    expect(el.classList.contains("ml-pmd-banner--errors")).toBe(true);
    const items = [...el.querySelectorAll("li")].map((li) => li.textContent);
    expect(items).toEqual([
      "ligne 3 : message unknown-id (unknown-id)",
      "hors du corps : message bad-meta (bad-meta)",
      "ligne 9 : message unknown-id (unknown-id)",
      `et ${String(problems.length - BANNER_MAX)} autres`,
    ]);
  });

  // Étape 4 (E1) : le rappel « lecture seule » du mode brut a disparu (le corps se
  // modifie) ; seules les raisons de lecture seule (décision 4) restent.
  it("lecture seule : la raison ; fichier valide : rien, en aperçu comme en brut", () => {
    const el = banner();
    renderPmdBanner(el, {
      pmd: info({ state: "readOnly", readOnly: ["comments"] }),
      pmdView: "raw",
    });
    expect(el.textContent).toBe(t.pmd.readOnlyComments);
    renderPmdBanner(el, {
      pmd: info({ state: "readOnly", readOnly: ["signature"] }),
      pmdView: "preview",
    });
    expect(el.textContent).toBe(t.pmd.readOnlySignature);
    renderPmdBanner(el, { pmd: info(), pmdView: "preview" });
    expect(el.hidden).toBe(true);
    renderPmdBanner(el, { pmd: info(), pmdView: "raw" });
    expect(el.hidden).toBe(true);
  });
});

describe("V2 (0.4.0) : interface autour d'un document PMD", () => {
  let fx: TabsFixture;
  afterEach(() => {
    fx.destroy();
  });

  const openPmd = async () => {
    fx = createTabsFixture();
    fx.disk.toOpen = [openedPmd(7, "# A\n", info())];
    const tab = await fx.workspace.open();
    if (!tab) throw new Error("onglet attendu");
    return tab;
  };

  it("badge « PMD » dans l'onglet (aussi pour les lecteurs d'écran) et barre d'état", async () => {
    const tab = await openPmd();
    const bar = createTabBar(fx.workspace);
    const badge = bar.element.querySelector<HTMLElement>(".ml-badge--pmd");
    expect(badge?.hidden).toBe(false);
    expect(badge?.textContent).toBe("PMD");
    expect(bar.element.querySelector(".ml-tabs__tab")?.getAttribute("aria-label")).toBe(
      `doc7.pmd, ${t.pmd.badgeTitle}`,
    );
    const status = createStatusBar(fx.workspace);
    const mode = status.element.querySelector(".ml-statusbar__mode");
    expect(mode?.textContent).toBe(t.pmd.statusPreview);
    await tab.modes.toggle();
    expect(mode?.textContent).toBe(t.pmd.statusRaw);
  });

  // Étape 4 (E1) : à l'étape 3, tous les boutons étaient désactivés pour un PMD ; un
  // PMD modifiable garde désormais la mise en forme du mode brut, sauf l'image.
  // X3 (0.4.0) : en aperçu, la barre est désactivée (le corps est masqué) : le test
  // passe d'abord en mode brut, où un PMD modifiable garde la mise en forme.
  it("barre de mise en forme : PMD modifiable, image désactivée avec sa raison", async () => {
    const tab = await openPmd();
    await tab.modes.toggle();
    const toolbar = createFormatToolbar(new ActiveTabTarget(fx.workspace));
    toolbar.update();
    const button = (label: string) =>
      toolbar.element.querySelector<HTMLElement>(`[aria-label="${label}"]`);
    expect(button(t.format.bold)?.getAttribute("aria-disabled")).toBe("false");
    const image = button(t.format.image);
    expect(image?.getAttribute("aria-disabled")).toBe("true");
    expect(image?.title).toContain(t.format.unavailable.imageInPmd);
    toolbar.destroy();
  });

  it("barre de mise en forme : PMD en lecture seule, tout désactivé avec la raison", async () => {
    fx = createTabsFixture();
    fx.disk.toOpen = [openedPmd(7, "# A\n", info({ state: "readOnly", readOnly: ["comments"] }))];
    await fx.workspace.open();
    const toolbar = createFormatToolbar(new ActiveTabTarget(fx.workspace));
    toolbar.update();
    const bold = toolbar.element.querySelector<HTMLElement>("[aria-disabled]");
    expect(bold?.getAttribute("aria-disabled")).toBe("true");
    expect(bold?.title).toContain(t.format.unavailable.readOnlyPmd);
    toolbar.destroy();
  });

  it("menu d'export : PMD indisponible avec sa raison, un clic ne fait rien", () => {
    const chosen: string[] = [];
    const menu = createExportMenu({ formats: EXPORT_FORMATS, onChoose: (id) => chosen.push(id) });
    menu.setUnavailable(new Map([["pmd", t.pmd.exportDisabled]]));
    const pmd = menu.element.querySelector<HTMLElement>('[data-format="pmd"]');
    expect(pmd?.getAttribute("aria-disabled")).toBe("true");
    expect(pmd?.title).toBe(t.pmd.exportDisabled);
    pmd?.click();
    expect(chosen).toEqual([]);
    menu.setUnavailable(new Map());
    expect(pmd?.hasAttribute("aria-disabled")).toBe(false);
    pmd?.click();
    expect(chosen).toEqual(["pmd"]);
  });

  it("images déposées sur un document PMD : refusées avec un message", async () => {
    const insertImage = vi.fn();
    const notices: string[] = [];
    await handleDrop(
      { x: 1, y: 1, items: [{ id: 1, name: "a.png", kind: "image" }] },
      {
        placeCursorAt: () => true,
        execute: () => true,
        focus: () => undefined,
        docId: () => 7,
        insertImage,
        openMarkdown: () => Promise.resolve(null),
        notify: (message) => notices.push(message),
        imagesRefused: () => t.pmd.noImages,
      },
    );
    expect(insertImage).not.toHaveBeenCalled();
    expect(notices).toEqual([t.pmd.noImages]);
  });
});
