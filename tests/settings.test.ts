import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  IGNORED_UPDATE_KEY,
  SETTINGS_KEY,
  loadIgnoredUpdate,
  loadSettings,
  saveIgnoredUpdate,
  saveSettings,
} from "../src/settings";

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
      // UF2 (0.5.1) : modifié. Nouveau réglage `updates` (pas encore choisi : null).
      '{"defaultMode":"rich","theme":"dark","font":"system","fontSize":16,"zoom":100,"autoSave":false,"language":"system","pdfPage":"a4","updates":null}',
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

  it("UF2 (0.5.1) : choix des mises à jour, « pas encore choisi » sauf valeur connue", () => {
    const read = (value: unknown) =>
      loadSettings({ getItem: () => JSON.stringify({ updates: value }) }).updates;
    expect(DEFAULT_SETTINGS.updates).toBeNull();
    for (const choice of ["auto", "notify", "never"]) expect(read(choice)).toBe(choice);
    for (const other of [true, "Auto", "always", 1, null, undefined, {}]) {
      expect(read(other)).toBeNull();
    }
  });

  it("UF2 (0.5.1, décision 12) : version ignorée, gardée à part et validée", () => {
    const saved: Record<string, string> = {};
    expect(saveIgnoredUpdate({ setItem: (k, v) => (saved[k] = v) }, "0.5.2")).toBe(true);
    expect(saved).toEqual({ [IGNORED_UPDATE_KEY]: "0.5.2" });
    expect(IGNORED_UPDATE_KEY).not.toBe(SETTINGS_KEY);
    expect(loadIgnoredUpdate({ getItem: () => "0.5.2" })).toBe("0.5.2");
    for (const bad of [null, "", "0.5.2 <b>", "x".repeat(65)]) {
      expect(loadIgnoredUpdate({ getItem: () => bad })).toBeNull();
    }
    const throwing = {
      getItem: (): string => {
        throw new Error("refusé");
      },
    };
    expect(loadIgnoredUpdate(throwing)).toBeNull();
    expect(loadIgnoredUpdate(null)).toBeNull();
    expect(
      saveIgnoredUpdate(
        {
          setItem: () => {
            throw new Error("plein");
          },
        },
        "0.5.2",
      ),
    ).toBe(false);
  });
});
