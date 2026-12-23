// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  WINDOW_BACKGROUND,
  createThemeController,
  resolveTheme,
  type Theme,
  type ThemeChoice,
} from "../src/ui/theme";
import { revealWindow, syncNativeTheme, type NativeWindow } from "../src/ui/native-window";
import { DEFAULT_SETTINGS, loadSettings } from "../src/settings";

/** Requête média simulée : `set` déclenche l'événement `change`. */
function fakeMedia(matches: boolean) {
  const listeners: (() => void)[] = [];
  return {
    matches,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.push(listener);
    },
    set(value: boolean) {
      this.matches = value;
      for (const l of listeners) l();
    },
  };
}

const root = (): HTMLElement => document.createElement("html");

describe("4.12 : thème résolu", () => {
  it("system suit le système, light et dark sont imposés", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("pose data-theme dès la création, avant tout écouteur", () => {
    const el = root();
    createThemeController({ root: el, media: fakeMedia(true) }, "system");
    expect(el.dataset.theme).toBe("dark");
  });

  it("sans matchMedia : le système vaut « clair »", () => {
    const el = root();
    createThemeController({ root: el, media: null }, "system");
    expect(el.dataset.theme).toBe("light");
  });

  it("« system » suit un changement du système en direct ; un choix manuel non", () => {
    const el = root();
    const media = fakeMedia(false);
    const theme = createThemeController({ root: el, media }, "system");
    media.set(true);
    expect(el.dataset.theme).toBe("dark");
    theme.set("light");
    expect(el.dataset.theme).toBe("light");
    media.set(false);
    media.set(true);
    expect(el.dataset.theme).toBe("light");
    theme.set("system");
    expect(el.dataset.theme).toBe("dark");
  });

  it("onChange : appelé tout de suite puis à chaque changement", () => {
    const calls: [Theme, ThemeChoice][] = [];
    const theme = createThemeController({ root: root(), media: fakeMedia(false) }, "system");
    theme.onChange((t, c) => calls.push([t, c]));
    theme.set("dark");
    theme.set("dark"); // même choix : rien
    expect(calls).toEqual([
      ["light", "system"],
      ["dark", "dark"],
    ]);
  });
});

describe("4.12 : fenêtre native", () => {
  const native = () => {
    const calls: string[] = [];
    const api: NativeWindow = {
      setWindowBackground: (c) => (calls.push(`window ${c}`), Promise.resolve()),
      setWebviewBackground: (c) => (calls.push(`webview ${c}`), Promise.resolve()),
      setTheme: (t) => (calls.push(`theme ${String(t)}`), Promise.resolve()),
      show: () => (calls.push("show"), Promise.resolve()),
    };
    return { api, calls };
  };

  it("les deux fonds natifs prennent la couleur du thème ; « system » laisse la barre de titre suivre l'OS", async () => {
    const { api, calls } = native();
    await syncNativeTheme(api, "dark", "system");
    expect(calls).toEqual([
      `window ${WINDOW_BACKGROUND.dark}`,
      `webview ${WINDOW_BACKGROUND.dark}`,
      "theme null",
    ]);
    calls.length = 0;
    await syncNativeTheme(api, "light", "light");
    expect(calls).toContain("theme light");
  });

  it("un échec natif est ignoré (aucune exception non gérée)", async () => {
    const failing: NativeWindow = {
      setWindowBackground: () => Promise.reject(new Error("non")),
      setWebviewBackground: () => Promise.reject(new Error("non")),
      setTheme: () => Promise.reject(new Error("non")),
      show: () => Promise.reject(new Error("non")),
    };
    await expect(syncNativeTheme(failing, "dark", "dark")).resolves.toBeUndefined();
    await expect(revealWindow(failing, Promise.reject(new Error("non")))).resolves.toBeUndefined();
  });

  it("la fenêtre n'est affichée qu'après l'alignement des fonds natifs", async () => {
    const { api, calls } = native();
    let release = (): void => undefined;
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    const shown = revealWindow(api, ready);
    await Promise.resolve();
    expect(calls).toEqual([]);
    release();
    await shown;
    expect(calls).toEqual(["show"]);
  });
});

describe("4.12 : démarrage sans flash", () => {
  const read = (...parts: string[]) =>
    readFileSync(join(import.meta.dirname, "..", ...parts), "utf8");

  it("theme-boot est le premier import de main.ts", () => {
    const firstImport = read("src", "main.ts")
      .split("\n")
      .find((line) => line.startsWith("import "));
    expect(firstImport).toBe('import { bootSettings, theme } from "./theme-boot";');
  });

  it("theme-boot pose le thème enregistré à son évaluation", async () => {
    localStorage.setItem("celvrite.settings", JSON.stringify({ theme: "dark" }));
    vi.resetModules();
    await import("../src/theme-boot");
    expect(document.documentElement.dataset.theme).toBe("dark");
    localStorage.clear();
  });

  it("aucun script en ligne dans index.html (la CSP l'interdit)", () => {
    expect(read("index.html")).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
  });

  it("fenêtre créée masquée, affichage et fonds autorisés par les permissions", () => {
    const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
      app: { windows: { visible?: boolean }[] };
    };
    for (const w of conf.app.windows) expect(w.visible).toBe(false);
    const caps = JSON.parse(read("src-tauri", "capabilities", "default.json")) as {
      permissions: string[];
    };
    expect(caps.permissions).toEqual(
      expect.arrayContaining([
        "core:window:allow-show",
        "core:window:allow-set-background-color",
        "core:webview:allow-set-webview-background-color",
        "core:window:allow-set-theme",
      ]),
    );
    // Rust affiche la fenêtre si le front ne l'a pas fait (erreur au démarrage).
    expect(read("src-tauri", "src", "lib.rs")).toMatch(/REVEAL_FALLBACK[\s\S]*window\.show\(\)/);
  });

  it("réglage de thème invalide : « system », sans perdre les autres réglages", () => {
    const s = loadSettings({ getItem: () => '{"theme":"violet","defaultMode":"rich"}' });
    expect(s.theme).toBe(DEFAULT_SETTINGS.theme);
    expect(s.defaultMode).toBe("rich");
  });
});
