import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings } from "../src/settings";

const storageWith = (value: string | null) => ({ getItem: () => value });

describe("réglages", () => {
  it("valeurs par défaut si rien n'est enregistré ou si le stockage est absent", () => {
    expect(loadSettings(storageWith(null))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("lit le mode par défaut enregistré", () => {
    expect(loadSettings(storageWith('{"defaultMode":"rich"}')).defaultMode).toBe("rich");
  });

  it("ignore les valeurs invalides sans planter", () => {
    expect(loadSettings(storageWith("pas du json"))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(storageWith('{"defaultMode":"wysiwyg"}'))).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(storageWith("null"))).toEqual(DEFAULT_SETTINGS);
    const throwing = {
      getItem: () => {
        throw new Error("refusé");
      },
    };
    expect(loadSettings(throwing)).toEqual(DEFAULT_SETTINGS);
  });

  it("enregistre en JSON et signale un échec", () => {
    const saved: Record<string, string> = {};
    expect(
      saveSettings(
        { setItem: (k, v) => (saved[k] = v) },
        { ...DEFAULT_SETTINGS, defaultMode: "rich", theme: "dark" },
      ),
    ).toBe(true);
    expect(saved[SETTINGS_KEY]).toBe(
      // I3 (0.5.0) : modifié. Nouveau réglage `pdfPage` (A4 par défaut).
      '{"defaultMode":"rich","theme":"dark","font":"system","fontSize":16,"zoom":100,"autoSave":false,"language":"system","pdfPage":"a4"}',
    );
    const full = {
      setItem: () => {
        throw new Error("plein");
      },
    };
    expect(saveSettings(full, DEFAULT_SETTINGS)).toBe(false);
  });

  it("6.9 : sauvegarde automatique désactivée sauf valeur exactement `true`", () => {
    const read = (value: unknown) =>
      loadSettings({ getItem: () => JSON.stringify({ autoSave: value }) }).autoSave;
    expect(DEFAULT_SETTINGS.autoSave).toBe(false);
    expect(read(true)).toBe(true);
    for (const other of [false, "true", 1, null, undefined, {}]) expect(read(other)).toBe(false);
  });
});
