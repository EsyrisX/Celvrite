// @vitest-environment jsdom
/**
 * L3 : interface en anglais. Le réglage « Langue » est posé AVANT les imports
 * (`vi.hoisted`), comme si Celvrite démarrait avec « English » enregistré : le
 * dictionnaire est choisi au chargement de `src/i18n/index.ts`.
 *
 * Vérifie : dictionnaire actif, aucun texte français dans les composants
 * principaux (texte, `aria-label`, `title`, `placeholder`, `alt`), ni dans aucun
 * texte du dictionnaire anglais ; titres des dialogues natifs transmis à Rust en
 * anglais ; HTML exporté en `lang="en"`, neutre par ailleurs.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const { calls } = vi.hoisted(() => {
  localStorage.setItem("celvrite.settings", JSON.stringify({ language: "en" }));
  return { calls: [] as { cmd: string; args: unknown }[] };
});

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args: unknown) => {
    calls.push({ cmd, args });
    return Promise.resolve(null);
  },
}));

import { activeLanguage, activeLocale, t } from "../src/i18n";
import { en } from "../src/i18n/en";
import { fr } from "../src/i18n/fr";
import { tauriFileApi, tauriImageApi, type AppError } from "../src/ipc";
import { ActiveTabTarget } from "../src/state/active-tab";
import { createFormatToolbar } from "../src/ui/format-toolbar";
import { createTabBar } from "../src/ui/tab-bar";
import { createStatusBar } from "../src/ui/status-bar";
import { createFindPanel } from "../src/ui/find-panel";
import { createRecentMenu } from "../src/ui/recent-menu";
import { createExportMenu } from "../src/ui/export-menu";
import { createAboutSection, createBrandMark } from "../src/ui/brand";
import { openSettingsPanel } from "../src/ui/settings-panel";
import { createInsertDialogs } from "../src/ui/insert-dialogs";
import { createNotifier } from "../src/ui/notify";
import { errorMessage } from "../src/ui/errors";
import { windowTitle } from "../src/ui/title";
import { DEFAULT_SETTINGS } from "../src/settings";
import { EXPORT_FORMATS } from "../src/export/formats";
import { renderHtml } from "../src/export/render";
import { createTabsFixture, loadFile, type TabsFixture } from "./helpers/tabs";

/** Indices d'un texte français : lettres accentuées, guillemets français, mots courants. */
const FRENCH =
  /[àâäçéèêëîïôöûùüÿœæ«»]|\b(?:fichier|enregistrer|annuler|ouvrir|fermer|rechercher|remplacer|nouveau|gras|italique|lien|tableau|formule|diagramme|brut|onglet|sans titre|police|taille|ligne|colonne|mots?|oui|non)\b/iu;

/** Seule exception : le nom de la langue française dans la liste « Language ». */
const ALLOWED = new Set([en.settings.languages.fr]);

function frenchIn(root: Element): string[] {
  const found: string[] = [];
  const check = (text: string | null, where: string): void => {
    if (text === null || ALLOWED.has(text.trim())) return;
    if (FRENCH.test(text)) found.push(`${where} : ${text}`);
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    check(node.textContent, "texte");
  }
  for (const el of [root, ...root.querySelectorAll("*")]) {
    for (const attr of ["aria-label", "title", "placeholder", "alt", "aria-valuetext"]) {
      check(el.getAttribute(attr), attr);
    }
  }
  return found;
}

// jsdom n'a pas de défilement (barre d'onglets, menus).
Element.prototype.scrollIntoView = (): void => undefined;

let fx: TabsFixture | null = null;
afterEach(() => {
  fx?.destroy();
  fx = null;
  document.body.replaceChildren();
  calls.length = 0;
});

describe("L3 : Celvrite démarré en anglais", () => {
  it("le dictionnaire actif est l'anglais, dates et nombres en en-US", () => {
    expect(activeLanguage).toBe("en");
    expect(activeLocale).toBe("en-US");
    expect(t).toBe(en);
    expect(t.status.counts(1234, 5678)).toBe("1,234 words, 5,678 characters");
    expect(t.largeFile.message("a.md", 25 * 1024 * 1024)).toContain("25 MB");
    expect(
      t.recovery.message("a.md", Date.UTC(2026, 11, 22, 11, 0), {
        fileChanged: false,
        fileMissing: false,
      }),
    ).toMatch(/12\/22\/2026/u);
  });

  it('langue de la page : lang="en" posé au démarrage', async () => {
    await import("../src/theme-boot");
    expect(document.documentElement.lang).toBe("en");
  });

  it("M2 : titre posé par l'interface en anglais (le titre initial de tauri.conf.json est « Celvrite »)", () => {
    expect(windowTitle({ path: null, modified: false })).toBe("Untitled - Celvrite");
  });

  it("aucun texte du dictionnaire anglais n'est en français", () => {
    const strings: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (typeof value === "string") strings.push(value);
      else if (typeof value === "function") {
        const fn = value as (...a: unknown[]) => unknown;
        const args: unknown[] = Array.from({ length: fn.length }, () => "x");
        if (path === "drop.ignored" || path === "dialogs.unsavedManyMessage") args[0] = ["x"];
        if (path === "recovery.message") args[1] = 0;
        strings.push(String(fn(...args)));
      } else if (typeof value === "object" && value !== null) {
        for (const [k, v] of Object.entries(value)) walk(v, path === "" ? k : `${path}.${k}`);
      }
    };
    walk(
      { ...en, settings: { ...en.settings, languages: { ...en.settings.languages, fr: "" } } },
      "",
    );
    expect(strings.length).toBeGreaterThan(300);
    expect(strings.filter((s) => FRENCH.test(s))).toEqual([]);
    // Le test reconnaît bien le français.
    expect(FRENCH.test(fr.dialogs.unsavedTitle)).toBe(true);
    expect(FRENCH.test(fr.toolbar.save)).toBe(true);
  });

  it("composants principaux : barres, onglets, recherche, menus, « About », sans français", async () => {
    fx = createTabsFixture();
    loadFile(fx.workspace.active, 1, "# Title\n\nSome **text**.\n");
    const dialogs = createInsertDialogs({
      chooseImage: () => Promise.resolve(null),
      restoreFocus: () => undefined,
    });
    const toolbar = createFormatToolbar(new ActiveTabTarget(fx.workspace), {
      schedule: (update) => {
        update();
      },
      dialogs,
    });
    const panel = document.createElement("div");
    const tabs = createTabBar(fx.workspace, { panel });
    const status = createStatusBar(fx.workspace, {
      setTimer: (fn) => {
        fn();
      },
    });
    const find = createFindPanel({
      target: () => fx?.workspace.active.session.search ?? null,
      onTargetChange: () => undefined,
      focusEditor: () => undefined,
    });
    const recent = createRecentMenu({
      api: { list: () => Promise.resolve([]) },
      onOpen: () => undefined,
    });
    const exportMenu = createExportMenu({ formats: EXPORT_FORMATS, onChoose: () => undefined });
    const notices = document.createElement("div");
    const notify = createNotifier(notices);
    notify(errorMessage({ kind: "notFound", path: "/tmp/a.md" } satisfies AppError));
    document.body.append(
      createBrandMark(),
      toolbar.element,
      tabs.element,
      status.element,
      find.element,
      recent.element,
      exportMenu.element,
      createAboutSection(),
      notices,
    );
    find.open(true);
    recent.element.querySelector("button")?.click();
    exportMenu.element.querySelector("button")?.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.body.textContent).toContain(en.recent.empty);
    expect(document.body.textContent).toContain(en.errors.notFound("/tmp/a.md"));
    expect(document.querySelector(`[aria-label="${en.format.bold}"]`)).not.toBeNull();
    expect(frenchIn(document.body)).toEqual([]);
    toolbar.destroy();
  });

  it("panneau des paramètres et dialogue d'insertion, sans français (sauf « Français »)", async () => {
    const result = openSettingsPanel({
      current: () => DEFAULT_SETTINGS,
      apply: () => undefined,
      save: () => true,
      notifyError: () => undefined,
      restoreFocus: () => undefined,
    });
    const dialog = document.querySelector('[role="dialog"]');
    if (!dialog) throw new Error("panneau absent");
    expect(dialog.textContent).toContain(en.settings.language);
    expect(frenchIn(dialog)).toEqual([]);
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(await result).toBeNull();

    const link = createInsertDialogs({
      chooseImage: () => Promise.resolve(null),
      restoreFocus: () => undefined,
    }).table();
    const insert = document.querySelector('[role="dialog"]');
    if (!insert) throw new Error("dialogue absent");
    expect(frenchIn(insert)).toEqual([]);
    insert.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(await link).toBeNull();
  });

  it("titres et boutons des dialogues natifs transmis à Rust en anglais", async () => {
    await tauriFileApi.openDialog();
    await tauriFileApi.saveAs(null, "notes.md", { content: "", lineEnding: "lf", hasBom: false });
    await tauriFileApi.askUnsavedChanges("notes.md");
    await tauriImageApi.chooseImage(1);
    const texts = calls.map((c) => (c.args as { text?: Record<string, string> }).text);
    expect(texts).toEqual([
      // 0.4.0 (V1) : « Ouvrir » propose aussi les PMD (premier filtre : tous les documents).
      {
        title: en.dialogs.openTitle,
        filterName: en.dialogs.markdownFilter,
        documentsFilterName: "Documents (Markdown, PMD)",
        pmdFilterName: "Portable Markdown (PMD)",
      },
      { title: en.dialogs.saveAsTitle, filterName: en.dialogs.markdownFilter },
      {
        title: "Unsaved changes",
        message: "Do you want to save the changes made to “notes.md”?",
        save: "Save",
        discard: "Don't save",
        cancel: "Cancel",
      },
      { title: en.dialogs.chooseImageTitle, filterName: en.dialogs.imageFilter },
    ]);
  });

  it('M1 : export HTML : pas de lang sur <html> (langue du document inconnue), textes ajoutés en lang="en"', async () => {
    const { html } = await renderHtml(
      {
        markdown:
          "Texte[^1].\n\n[^1]: Une note.\n\n![](https://example.com/a.png) ![photo](https://example.com/b.png)\n",
        name: ".md",
        docId: 1,
      },
      { readImage: () => Promise.reject(new Error("aucune image")) },
      { fonts: (f) => Promise.resolve(f), fontSrc: "data:" },
    );
    // Le contenu est le texte de l'utilisateur (ici en français) : aucune langue annoncée.
    expect(html).toMatch(/^<!DOCTYPE html>\n<html>\n/u);
    expect(html).toContain('<meta name="generator" content="Celvrite">');
    expect(html).not.toMatch(/#3044ef|#3de7ab|#0c1930|assets\/brand/iu);
    const doc = new DOMParser().parseFromString(html, "text/html");
    expect(doc.documentElement.hasAttribute("lang")).toBe(false);
    // Seuls les textes ajoutés par l'export portent la langue de l'interface.
    expect(doc.querySelector("title")?.getAttribute("lang")).toBe("en");
    expect(doc.querySelector("title")?.textContent).toBe(en.export.untitled);
    const label = doc.getElementById("footnote-label");
    expect(label?.textContent).toBe(en.export.footnotes);
    expect(label?.getAttribute("lang")).toBe("en");
    const back = doc.querySelector("a[data-footnote-backref]");
    expect(back?.getAttribute("aria-label")).toBe(en.export.footnoteBack);
    expect(back?.getAttribute("lang")).toBe("en");
    const missing = [...doc.querySelectorAll(".ml-missing-image")];
    expect(missing.map((m) => [m.textContent, m.getAttribute("lang")])).toEqual([
      [en.export.missingImage(en.export.imageNoAlt), "en"],
      // Texte alternatif de l'utilisateur : pas de langue de l'interface.
      [en.export.missingImage("photo"), null],
    ]);
    // Le texte de l'utilisateur ne porte aucune langue.
    expect(doc.querySelectorAll("p[lang], li[lang]")).toHaveLength(0);
  });
});
