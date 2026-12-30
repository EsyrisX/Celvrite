// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SETTINGS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  SETTINGS_KEY,
  browserStorage,
  loadSettings,
  normalizeSettings,
  saveSettings,
  type Settings,
} from "../src/settings";
import { openSettingsPanel, parseSettings, type SettingsPanelDeps } from "../src/ui/settings-panel";
import { FONT_STACKS, applyEditorAppearance } from "../src/ui/appearance";
import { isDialogOpen } from "../src/ui/dialog";
import { ZOOM_MAX, ZOOM_MIN, createZoom } from "../src/ui/zoom";
import { createTabsFixture, opened, type TabsFixture } from "./helpers/tabs";
import { t } from "../src/i18n";

const read = (...parts: string[]) =>
  readFileSync(join(import.meta.dirname, "..", ...parts), "utf8");

function field<E extends HTMLElement>(name: string, type: new () => E): E {
  const el = document.querySelector(`[name="${name}"]`);
  if (!(el instanceof type)) throw new Error(`champ ${name} introuvable`);
  return el;
}
const select = (name: string) => field(name, HTMLSelectElement);
const input = (name: string) => field(name, HTMLInputElement);

function buttonNamed(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  if (!found) throw new Error(`bouton « ${label} » introuvable`);
  return found;
}

function choose(name: string, value: string): void {
  const el = select(name);
  el.value = value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function typeIn(name: string, value: string): void {
  const el = input(name);
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function key(target: Element, k: string, init: KeyboardEventInit = {}): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }),
  );
}

function panel(current: Settings = DEFAULT_SETTINGS) {
  const applied: Settings[] = [];
  const saved: Settings[] = [];
  const errors: string[] = [];
  let canSave = true;
  const deps: SettingsPanelDeps = {
    current: () => current,
    apply: (s) => applied.push(s),
    save: (s) => {
      saved.push(s);
      return canSave;
    },
    notifyError: (m) => errors.push(m),
    restoreFocus: vi.fn(),
  };
  return {
    deps,
    applied,
    saved,
    errors,
    failSaves: () => {
      canSave = false;
    },
    open: () => openSettingsPanel(deps),
  };
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("4.14 : panneau de paramètres", () => {
  it("dialogue accessible : rôle, titre, focus sur le premier champ, champs étiquetés", async () => {
    const p = panel();
    const result = p.open();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(
      document.getElementById(dialog?.getAttribute("aria-labelledby") ?? "")?.textContent,
    ).toBe(t.settings.title);
    // L3 : le premier champ est désormais « Langue ».
    expect(document.activeElement).toBe(select("language"));
    for (const name of ["language", "theme", "font", "fontSize", "zoom", "defaultMode"]) {
      const el = document.querySelector<HTMLElement>(`[name="${name}"]`);
      expect(document.querySelector(`label[for="${el?.id ?? ""}"]`)?.textContent).toBeTruthy();
    }
    key(select("language"), "Escape");
    expect(await result).toBeNull();
    expect(isDialogOpen()).toBe(false);
    expect(p.deps.restoreFocus).toHaveBeenCalled();
  });

  it("Tab et Maj+Tab restent dans le dialogue, listes de choix comprises", () => {
    void panel().open();
    const reset = buttonNamed(t.settings.reset);
    const save = buttonNamed(t.settings.save);
    save.focus();
    key(save, "Tab");
    expect(document.activeElement).toBe(select("language"));
    key(select("language"), "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(save);
    expect(reset).toBeTruthy();
    key(save, "Escape");
  });

  it("chaque changement valide est appliqué immédiatement (tous les onglets)", async () => {
    const p = panel();
    const result = p.open();
    choose("theme", "dark");
    expect(p.applied.at(-1)?.theme).toBe("dark");
    typeIn("fontSize", "1"); // saisie en cours : rien n'est appliqué
    expect(p.applied).toHaveLength(1);
    typeIn("fontSize", "18");
    expect(p.applied.at(-1)).toMatchObject({ theme: "dark", fontSize: 18 });
    choose("font", "serif");
    typeIn("zoom", "120");
    choose("defaultMode", "rich");
    buttonNamed(t.settings.save).click();
    const value = await result;
    expect(value).toEqual({
      theme: "dark",
      font: "serif",
      fontSize: 18,
      zoom: 120,
      defaultMode: "rich",
      autoSave: false,
      language: "system",
      // I3 (0.5.0) : modifié. Nouveau réglage, valeur par défaut.
      pdfPage: "a4",
      // UF2 (0.5.1) : modifié. Nouveau réglage : pas encore choisi, et le reste.
      updates: null,
    });
    expect(p.saved).toEqual([value]);
  });

  it("valeur hors bornes : refusée avec un message, rien n'est enregistré", () => {
    const p = panel();
    void p.open();
    typeIn("fontSize", String(FONT_SIZE_MAX + 1));
    buttonNamed(t.settings.save).click();
    expect(isDialogOpen()).toBe(true);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(
      t.settings.fontSizeInvalid(FONT_SIZE_MIN, FONT_SIZE_MAX),
    );
    expect(input("fontSize").getAttribute("aria-invalid")).toBe("true");
    expect(p.saved).toEqual([]);
    typeIn("fontSize", "16");
    typeIn("zoom", "105"); // pas un multiple de 10
    buttonNamed(t.settings.save).click();
    expect(isDialogOpen()).toBe(true);
    key(input("zoom"), "Escape");
  });

  it("Annuler (ou Échap) rétablit les valeurs de l'ouverture", async () => {
    const current: Settings = { ...DEFAULT_SETTINGS, theme: "light", fontSize: 20 };
    const p = panel(current);
    const result = p.open();
    choose("theme", "dark");
    typeIn("fontSize", "14");
    buttonNamed(t.settings.cancel).click();
    expect(await result).toBeNull();
    expect(p.applied.at(-1)).toBe(current);
    expect(p.saved).toEqual([]);
  });

  it("Réinitialiser remet les valeurs par défaut, appliquées aussitôt", async () => {
    const p = panel({
      defaultMode: "rich",
      theme: "dark",
      font: "mono",
      fontSize: 22,
      zoom: 150,
      autoSave: true,
      language: "en",
      // I3 (0.5.0) : modifié. Réinitialisé lui aussi (vérifié plus bas).
      pdfPage: "letter",
      // UF2 (0.5.1) : modifié. Nouveau réglage, que « Réinitialiser » ne change pas
      // (test à part, plus bas) : ici à sa valeur par défaut pour comparer au reste.
      updates: null,
    });
    const result = p.open();
    buttonNamed(t.settings.reset).click();
    expect(select("theme").value).toBe("system");
    expect(input("fontSize").value).toBe(String(DEFAULT_SETTINGS.fontSize));
    expect(p.applied.at(-1)).toEqual(DEFAULT_SETTINGS);
    expect(document.querySelector(".ml-dialog__message")?.textContent).toBe(t.settings.resetDone);
    buttonNamed(t.settings.save).click();
    expect(await result).toEqual(DEFAULT_SETTINGS);
  });

  it("enregistrement impossible : réglages appliqués, message d'erreur", async () => {
    const p = panel();
    p.failSaves();
    const result = p.open();
    choose("theme", "dark");
    buttonNamed(t.settings.save).click();
    expect((await result)?.theme).toBe("dark");
    expect(p.errors).toEqual([t.settings.saveFailed]);
  });

  it("6.9 : sauvegarde automatique, désactivée par défaut, réglable et enregistrée", async () => {
    const p = panel();
    const result = p.open();
    const names = [...document.querySelectorAll("[name]")].map((el) => el.getAttribute("name"));
    expect(names).toEqual([
      "language",
      "theme",
      "font",
      "fontSize",
      "zoom",
      "defaultMode",
      "autoSave",
      // I3 (0.5.0) : modifié. Page du PDF.
      "pdfPage",
      // UF2 (0.5.1) : modifié. Mises à jour au lancement, en dernier.
      "updates",
    ]);
    expect(DEFAULT_SETTINGS.autoSave).toBe(false);
    expect(select("autoSave").value).toBe("off");
    choose("autoSave", "on");
    expect(p.applied.at(-1)?.autoSave).toBe(true);
    buttonNamed(t.settings.save).click();
    expect((await result)?.autoSave).toBe(true);
  });

  it("parseSettings : bornes de la taille et du zoom, comme le zoom actuel", () => {
    const base = {
      language: "system",
      theme: "system",
      font: "system",
      fontSize: "16",
      zoom: "100",
      defaultMode: "raw",
      autoSave: "off",
      // I3 (0.5.0) : modifié. Nouveau réglage.
      pdfPage: "a4",
      // UF2 (0.5.1) : modifié. Nouveau réglage (« ask » : pas encore choisi).
      updates: "ask",
    };
    expect(parseSettings(base).ok).toBe(true);
    expect(parseSettings({ ...base, updates: "toujours" }).ok).toBe(false);
    expect(parseSettings({ ...base, pdfPage: "a3" }).ok).toBe(false);
    expect(parseSettings({ ...base, zoom: String(ZOOM_MIN - 10) }).ok).toBe(false);
    expect(parseSettings({ ...base, zoom: String(ZOOM_MAX + 10) }).ok).toBe(false);
    expect(parseSettings({ ...base, zoom: String(ZOOM_MAX) }).ok).toBe(true);
    expect(parseSettings({ ...base, fontSize: "16.5" }).ok).toBe(false);
    expect(parseSettings({ ...base, fontSize: "" }).ok).toBe(false);
    expect(parseSettings({ ...base, theme: "violet" }).ok).toBe(false);
  });
});

describe("UF2 (0.5.1) : mises à jour dans les Paramètres", () => {
  it("mêmes trois choix et même texte que la question ; « pas encore choisi » le garde", async () => {
    const p = panel();
    const result = p.open();
    const field = select("updates");
    expect([...field.options].map((o) => o.value)).toEqual(["ask", "auto", "notify", "never"]);
    expect([...field.options].map((o) => o.textContent).slice(1)).toEqual([
      t.updates.choices.auto,
      t.updates.choices.notify,
      t.updates.choices.never,
    ]);
    expect(field.value).toBe("ask");
    const hint = document.getElementById(field.getAttribute("aria-describedby") ?? "");
    expect(hint?.textContent).toContain(t.updates.explanation);
    buttonNamed(t.settings.save).click();
    expect((await result)?.updates).toBeNull();
  });

  it("choix déjà fait : trois choix seulement, modifiable et enregistré", async () => {
    const p = panel({ ...DEFAULT_SETTINGS, updates: "auto" });
    const result = p.open();
    expect([...select("updates").options].map((o) => o.value)).toEqual(["auto", "notify", "never"]);
    expect(select("updates").value).toBe("auto");
    choose("updates", "never");
    buttonNamed(t.settings.save).click();
    expect((await result)?.updates).toBe("never");
    expect(p.saved.at(-1)?.updates).toBe("never");
  });

  it("« Réinitialiser » ne change pas le choix des mises à jour", async () => {
    const p = panel({ ...DEFAULT_SETTINGS, theme: "dark", updates: "notify" });
    const result = p.open();
    buttonNamed(t.settings.reset).click();
    expect(select("theme").value).toBe("system");
    expect(select("updates").value).toBe("notify");
    buttonNamed(t.settings.save).click();
    expect(await result).toEqual({ ...DEFAULT_SETTINGS, updates: "notify" });
  });
});

describe("4.14 : polices et apparence", () => {
  it("uniquement des polices système ou locales, aucune police distante", () => {
    for (const stack of Object.values(FONT_STACKS)) expect(stack).not.toMatch(/url\(|https?:/);
    for (const file of [
      ["src", "styles", "main.css"],
      ["src", "editor", "rich.css"],
    ]) {
      expect(read(...file)).not.toMatch(/@font-face|@import|url\(\s*["']?https?:/);
    }
  });

  it("police et taille posées sur la racine (tous les onglets)", () => {
    const root = document.createElement("div");
    applyEditorAppearance(root, { font: "serif", fontSize: 20 });
    expect(root.style.getPropertyValue("--ml-font-editor")).toBe(FONT_STACKS.serif);
    expect(root.style.getPropertyValue("--ml-editor-size")).toBe("20px");
  });

  it("zoom par défaut : niveau imposé borné, Ctrl+0 y revient", () => {
    let defaultZoom = 130;
    const levels: number[] = [];
    const zoom = createZoom(
      (l) => levels.push(l),
      defaultZoom,
      () => defaultZoom,
    );
    zoom.zoomIn();
    zoom.reset();
    expect(zoom.level).toBe(130);
    zoom.set(ZOOM_MAX + 100);
    expect(zoom.level).toBe(ZOOM_MAX);
    defaultZoom = 100;
    zoom.reset();
    expect(levels).toEqual([140, 130, ZOOM_MAX, 100]);
  });
});

describe("4.14 : stockage indisponible", () => {
  it("chaque valeur invalide retombe seule sur sa valeur par défaut", () => {
    const s = normalizeSettings({
      defaultMode: "rich",
      theme: 3,
      font: "comic",
      fontSize: 99,
      zoom: 105,
    });
    expect(s).toEqual({ ...DEFAULT_SETTINGS, defaultMode: "rich" });
  });

  it("localStorage absent, ou qui lève une exception : valeurs par défaut, aucune erreur", () => {
    const throwing = {
      getItem: () => {
        throw new DOMException("refusé", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("plein", "QuotaExceededError");
      },
    };
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(throwing)).toEqual(DEFAULT_SETTINGS);
    expect(saveSettings(null, DEFAULT_SETTINGS)).toBe(false);
    expect(saveSettings(throwing, DEFAULT_SETTINGS)).toBe(false);
  });

  it("l'accès même à window.localStorage lève : browserStorage renvoie null", () => {
    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("refusé", "SecurityError");
    });
    expect(browserStorage()).toBeNull();
    spy.mockRestore();
  });

  it("démarrage avec un localStorage qui lève : thème et apparence par défaut, sans exception", async () => {
    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("refusé", "SecurityError");
    });
    vi.resetModules();
    const boot = await import("../src/theme-boot");
    expect(boot.bootSettings).toEqual(DEFAULT_SETTINGS);
    expect(document.documentElement.dataset.theme).toMatch(/^(light|dark)$/);
    expect(document.documentElement.style.getPropertyValue("--ml-editor-size")).toBe("16px");
    spy.mockRestore();
  });
});

describe("4.14 : de bout en bout, mode par défaut « formaté » (critère A2)", () => {
  let fx: TabsFixture;
  let settings: Settings;
  const richContent: string[] = [];

  beforeEach(() => {
    richContent.length = 0;
    localStorage.clear();
    settings = loadSettings(browserStorage());
    fx = createTabsFixture({
      defaultMode: () => settings.defaultMode,
      onRichContent: (md) => richContent.push(md),
    });
  });
  afterEach(() => {
    fx.destroy();
    localStorage.clear();
  });

  it("réglé dans le panneau puis gros fichier et fichier à risque : restent en brut, jamais confiés à Milkdown", async () => {
    // 1. Le panneau passe le mode par défaut à « formaté » et l'enregistre.
    const result = openSettingsPanel({
      current: () => settings,
      apply: (s) => {
        settings = s;
      },
      save: (s) => saveSettings(browserStorage(), s),
      notifyError: () => undefined,
      restoreFocus: () => undefined,
    });
    choose("defaultMode", "rich");
    buttonNamed(t.settings.save).click();
    await result;
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      defaultMode: "rich",
    });
    // Relu comme au prochain démarrage.
    settings = loadSettings(browserStorage());
    expect(settings.defaultMode).toBe("rich");

    const big = `# Gros\n\n${"Ligne de texte assez longue pour remplir. ".repeat(3000)}\n`;
    expect(big.length).toBeGreaterThan(100 * 1024);
    const risky = "---\ntitle: risque\n---\n\nTexte\n";
    fx.disk.toOpen = [
      opened(1, "Premier\n"), // remplit l'onglet vide de départ
      opened(2, big),
      opened(3, risky),
      opened(4, "Ordinaire\n"),
    ];
    await fx.workspace.open();
    const bigTab = await fx.workspace.open();
    const riskyTab = await fx.workspace.open();
    expect(bigTab?.session.mode).toBe("raw");
    expect(riskyTab?.session.mode).toBe("raw");
    expect(bigTab?.session.getMarkdown()).toBe(big);
    expect(riskyTab?.session.getMarkdown()).toBe(risky);
    // Milkdown n'a analysé ni l'un ni l'autre.
    expect(richContent.some((md) => md === big || md === risky)).toBe(false);

    // Témoin : un fichier ordinaire s'ouvre bien en mode formaté.
    const plain = await fx.workspace.open();
    expect(plain?.session.mode).toBe("rich");
    expect(richContent).toContain("Ordinaire\n");
  });
});
