// @vitest-environment jsdom
/** R1 : F5, Ctrl+F5, Ctrl+R, Ctrl+Maj+R ne rechargent jamais la page. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { installReloadGuard, isReloadKey } from "../src/commands/reload-guard";
import { openDialog } from "../src/ui/dialog";

const k = (
  key: string,
  mods: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } = {},
) => ({
  key,
  ctrlKey: mods.ctrlKey ?? false,
  metaKey: mods.metaKey ?? false,
  shiftKey: mods.shiftKey ?? false,
});

describe("R1 : isReloadKey", () => {
  it.each([
    k("F5"),
    k("F5", { ctrlKey: true }),
    k("F5", { shiftKey: true }),
    k("r", { ctrlKey: true }),
    k("R", { ctrlKey: true, shiftKey: true }),
    k("r", { metaKey: true }),
    k("R", { metaKey: true, shiftKey: true }),
    k("BrowserRefresh"),
  ])("%j recharge : intercepté", (e) => {
    expect(isReloadKey(e)).toBe(true);
  });

  it.each([k("r"), k("R", { shiftKey: true }), k("F4"), k("F6"), k("e", { ctrlKey: true })])(
    "%j : pas concerné",
    (e) => {
      expect(isReloadKey(e)).toBe(false);
    },
  );
});

describe("R1 : installReloadGuard (phase de capture, avant tout)", () => {
  // Installé une fois sur la fenêtre de jsdom, AVANT l'écouteur « application ».
  installReloadGuard(window);
  const app = vi.fn();
  window.addEventListener("keydown", app, { capture: true });

  const press = (target: EventTarget, key: string, mods: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods });
    target.dispatchEvent(event);
    return event;
  };

  it.each([
    ["F5", {}],
    ["F5", { ctrlKey: true }],
    ["r", { ctrlKey: true }],
    ["R", { ctrlKey: true, shiftKey: true }],
  ] as const)("%s %j : empêché, aucun autre écouteur ne le voit", (key, mods) => {
    app.mockClear();
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    document.body.append(editor);
    const event = press(editor, key, mods);
    expect(event.defaultPrevented).toBe(true);
    expect(app).not.toHaveBeenCalled();
    editor.remove();
  });

  it("aussi pendant un dialogue d'insertion (champ ayant le focus)", () => {
    void openDialog({
      title: "t",
      fields: [{ name: "a", label: "A" }],
      validate: () => ({ ok: true, value: 1 }),
    });
    const input = document.querySelector("input");
    if (!input) throw new Error("champ absent");
    expect(press(input, "F5").defaultPrevented).toBe(true);
    expect(press(input, "r", { ctrlKey: true }).defaultPrevented).toBe(true);
    press(input, "Escape");
  });

  it("les autres touches passent normalement", () => {
    app.mockClear();
    const event = press(document.body, "s", { ctrlKey: true });
    expect(event.defaultPrevented).toBe(false);
    expect(app).toHaveBeenCalledTimes(1);
  });
});

describe("R1 : menu contextuel « Actualiser » hors des zones de saisie", () => {
  const menu = (target: Element) => {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("barre d'outils, onglets : menu de la page supprimé", () => {
    const button = document.createElement("button");
    document.body.append(button);
    expect(menu(button)).toBe(true);
    expect(menu(document.body)).toBe(true);
    button.remove();
  });

  it("éditeur et champs : menu d'édition conservé", () => {
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    const line = document.createElement("span");
    editor.append(line);
    const input = document.createElement("input");
    document.body.append(editor, input);
    expect(menu(line)).toBe(false);
    expect(menu(input)).toBe(false);
    editor.remove();
    input.remove();
  });
});

describe("R1 : raccourcis du navigateur désactivés dans WebView2", () => {
  it("browserAcceleratorKeys: false dans tauri.conf.json", () => {
    const conf = JSON.parse(
      readFileSync(join(import.meta.dirname, "..", "src-tauri", "tauri.conf.json"), "utf8"),
    ) as { app: { windows: { browserAcceleratorKeys?: boolean }[] } };
    for (const w of conf.app.windows) expect(w.browserAcceleratorKeys).toBe(false);
  });

  it("main.ts installe la protection en tout premier", () => {
    const main = readFileSync(join(import.meta.dirname, "..", "src", "main.ts"), "utf8");
    const body = main.slice(main.indexOf("function main(): void {"));
    const firstStatement = body
      .split("\n")
      .slice(1)
      .find((line) => /^\s+[a-zA-Z]/.test(line));
    expect(firstStatement?.trim()).toBe("installReloadGuard(window);");
  });
});
