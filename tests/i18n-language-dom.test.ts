// @vitest-environment jsdom
/**
 * L3 : choix de la langue (système français, anglais, autre ; réglage forcé ;
 * réglage invalide), réglage « Langue » du panneau (appliqué au démarrage suivant,
 * annoncé dans la langue choisie), titres des dialogues natifs en français.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const { calls } = vi.hoisted(() => ({ calls: [] as { cmd: string; args: unknown }[] }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args: unknown) => {
    calls.push({ cmd, args });
    return Promise.resolve(null);
  },
}));

import {
  LANGUAGE_CHOICES,
  isLanguageChoice,
  resolveLanguage,
  systemLanguage,
} from "../src/i18n/language";
import { activeLanguage, t } from "../src/i18n";
import { en } from "../src/i18n/en";
import { fr } from "../src/i18n/fr";
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  loadSettings,
  normalizeSettings,
  type Settings,
} from "../src/settings";
import { openSettingsPanel } from "../src/ui/settings-panel";
import { tauriFileApi, tauriImageApi } from "../src/ipc";

afterEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  calls.length = 0;
  vi.unstubAllGlobals();
});

describe("L3 : langue du système et réglage", () => {
  it("langue du système : le français si la première langue est du français, sinon l'anglais", () => {
    expect(systemLanguage({ languages: ["fr-FR", "en"] })).toBe("fr");
    expect(systemLanguage({ languages: ["fr"] })).toBe("fr");
    expect(systemLanguage({ languages: ["fr-CA"] })).toBe("fr");
    expect(systemLanguage({ language: "FR_be" })).toBe("fr");
    expect(systemLanguage({ languages: ["en-GB", "fr-FR"] })).toBe("en");
    expect(systemLanguage({ languages: ["de-DE"] })).toBe("en");
    expect(systemLanguage({ languages: ["fy-NL"] })).toBe("en"); // frison, pas du français
    expect(systemLanguage({ languages: [], language: "fr-FR" })).toBe("fr");
    expect(systemLanguage({ language: "" })).toBe("en");
    expect(systemLanguage(undefined)).toBe("en");
  });

  it("réglage : « Comme le système », Français ou English", () => {
    expect(LANGUAGE_CHOICES).toEqual(["system", "fr", "en"]);
    expect(resolveLanguage("system", "fr")).toBe("fr");
    expect(resolveLanguage("system", "en")).toBe("en");
    expect(resolveLanguage("fr", "en")).toBe("fr");
    expect(resolveLanguage("en", "fr")).toBe("en");
    for (const bad of ["de", "FR", "", null, 3, undefined])
      expect(isLanguageChoice(bad)).toBe(false);
  });

  it("réglage invalide ou absent : « Comme le système », sans perdre les autres réglages", () => {
    expect(DEFAULT_SETTINGS.language).toBe("system");
    expect(normalizeSettings({ language: "en" }).language).toBe("en");
    const odd = normalizeSettings({ language: "klingon", theme: "dark" });
    expect(odd.language).toBe("system");
    expect(odd.theme).toBe("dark");
    // Réglages d'avant L3 (sans langue) : rien ne change.
    localStorage.setItem(SETTINGS_KEY, '{"theme":"dark","fontSize":18}');
    expect(loadSettings(localStorage)).toEqual({
      ...DEFAULT_SETTINGS,
      theme: "dark",
      fontSize: 18,
    });
  });
});

describe("L3 : langue choisie au démarrage (chargement de src/i18n)", () => {
  const boot = async (system: readonly string[], stored: unknown) => {
    vi.stubGlobal("navigator", { languages: system, language: system[0] });
    if (stored !== undefined) localStorage.setItem(SETTINGS_KEY, JSON.stringify(stored));
    vi.resetModules();
    const i18n = await import("../src/i18n");
    return {
      language: i18n.activeLanguage,
      locale: i18n.activeLocale,
      // X4 (0.4.0) : `messagesFor` a disparu (l'autre dictionnaire se charge à la
      // demande) ; même vérification avec le module du dictionnaire.
      isEn: i18n.t === (await import("../src/i18n/en")).en,
    };
  };

  it.each<[string, readonly string[], unknown, "fr" | "en"]>([
    ["système français, rien d'enregistré", ["fr-FR"], undefined, "fr"],
    ["système anglais", ["en-US"], {}, "en"],
    ["système allemand : anglais", ["de-DE"], { language: "system" }, "en"],
    ["réglage forcé English sur un système français", ["fr-FR"], { language: "en" }, "en"],
    ["réglage forcé Français sur un système allemand", ["de-DE"], { language: "fr" }, "fr"],
    ["réglage invalide : comme le système", ["fr-FR"], { language: "es" }, "fr"],
    ["réglage invalide, système anglais", ["en-US"], { language: 42 }, "en"],
  ])("%s", async (_name, system, stored, expected) => {
    const result = await boot(system, stored);
    expect(result.language).toBe(expected);
    expect(result.locale).toBe(expected === "fr" ? "fr-FR" : "en-US");
    expect(result.isEn).toBe(expected === "en");
  });

  it("stockage illisible : comme le système, sans exception", async () => {
    vi.stubGlobal("navigator", { languages: ["en-US"] });
    localStorage.setItem(SETTINGS_KEY, "pas du json");
    vi.resetModules();
    expect((await import("../src/i18n")).activeLanguage).toBe("en");
  });
});

describe("L3 : réglage « Langue » du panneau", () => {
  const open = (current: Settings = DEFAULT_SETTINGS) => {
    const infos: string[] = [];
    const applied: Settings[] = [];
    const result = openSettingsPanel({
      current: () => current,
      apply: (s) => applied.push(s),
      save: () => true,
      notifyError: () => undefined,
      notifyInfo: (m) => infos.push(m),
      restoreFocus: () => undefined,
      languages: { active: "fr", system: "fr" },
    });
    return { result, infos, applied };
  };
  const languageSelect = (): HTMLSelectElement => {
    const el = document.querySelector('[name="language"]');
    if (!(el instanceof HTMLSelectElement)) throw new Error("champ Langue absent");
    return el;
  };
  const choose = (value: string): void => {
    languageSelect().value = value;
    languageSelect().dispatchEvent(new Event("change", { bubbles: true }));
  };
  const message = (): string => document.querySelector(".ml-dialog__message")?.textContent ?? "";
  const save = (): void => {
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === t.settings.save)
      ?.click();
  };

  it("premier champ, trois choix écrits dans leur langue, aide « au prochain démarrage »", () => {
    void open();
    const select = languageSelect();
    expect([...select.options].map((o) => [o.value, o.textContent])).toEqual([
      ["system", "Comme le système"],
      ["fr", "Français"],
      ["en", "English"],
    ]);
    expect(select.value).toBe("system");
    expect(document.querySelector("[name]")).toBe(select);
    expect(
      document.getElementById(select.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toBe(fr.settings.languageHint);
    select.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });

  // X4 (0.4.0) : le dictionnaire anglais se charge à la demande : le message arrive
  // une fois chargé (quelques millisecondes) ; le test attend ce chargement.
  const loaded = async (): Promise<void> => {
    for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  };
  it("English choisi : annoncé en anglais ; retour au français : message effacé", async () => {
    void open();
    choose("en");
    await loaded();
    expect(message()).toBe(en.settings.languageRestart);
    choose("system");
    await loaded();
    expect(message()).toBe("");
    choose("fr");
    await loaded();
    expect(message()).toBe("");
    languageSelect().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });

  it("enregistré : pas de changement à chaud, message dans la langue choisie", async () => {
    const p = open();
    choose("en");
    save();
    expect((await p.result)?.language).toBe("en");
    expect(p.infos).toEqual([en.settings.languageRestart]);
    // L'interface reste en français jusqu'au prochain démarrage.
    expect(activeLanguage).toBe("fr");
    expect(t).toBe(fr);
    expect(document.documentElement.lang).not.toBe("en");
  });

  it("langue inchangée : aucun message", async () => {
    const p = open({ ...DEFAULT_SETTINGS, language: "fr" });
    choose("system"); // système français = langue active
    save();
    expect((await p.result)?.language).toBe("system");
    expect(p.infos).toEqual([]);
  });

  it("« Réinitialiser » remet « Comme le système »", async () => {
    const p = open({ ...DEFAULT_SETTINGS, language: "en" });
    [...document.querySelectorAll("button")]
      .find((b) => b.textContent === t.settings.reset)
      ?.click();
    expect(languageSelect().value).toBe("system");
    save();
    expect((await p.result)?.language).toBe("system");
  });
});

describe("L3 : dialogues natifs en français", () => {
  it("titres, filtres et boutons transmis à Rust en français", async () => {
    expect(activeLanguage).toBe("fr");
    await tauriFileApi.openDialog();
    await tauriFileApi.askUnsavedChanges("notes.md");
    await tauriImageApi.chooseImage(1);
    expect(calls.map((c) => (c.args as { text?: unknown }).text)).toEqual([
      // 0.4.0 (V1) : « Ouvrir » propose aussi les PMD (premier filtre : tous les documents).
      {
        title: "Ouvrir un document (Markdown ou PMD)",
        filterName: "Fichiers Markdown",
        documentsFilterName: "Documents (Markdown, PMD)",
        pmdFilterName: "Portable Markdown (PMD)",
      },
      {
        title: "Modifications non enregistrées",
        message: "Voulez-vous enregistrer les modifications apportées à « notes.md » ?",
        save: "Enregistrer",
        discard: "Ne pas enregistrer",
        cancel: "Annuler",
      },
      { title: fr.dialogs.chooseImageTitle, filterName: fr.dialogs.imageFilter },
    ]);
  });
});
