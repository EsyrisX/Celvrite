import { describe, expect, it } from "vitest";
import { matchShortcut, type KeyLike } from "../src/commands/shortcuts";

const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe("matchShortcut", () => {
  it("reconnaît les raccourcis fichier avec Ctrl", () => {
    expect(matchShortcut(key("n", { ctrlKey: true }))).toBe("file.new");
    expect(matchShortcut(key("o", { ctrlKey: true }))).toBe("file.open");
    expect(matchShortcut(key("s", { ctrlKey: true }))).toBe("file.save");
    expect(matchShortcut(key("S", { ctrlKey: true, shiftKey: true }))).toBe("file.saveAs");
  });

  it("5.4 : les raccourcis de tableau ne sont pas pris par l'écouteur global", () => {
    // Ils sont traités par le mode formaté, dans un tableau seulement (rich-table.ts).
    expect(matchShortcut(key("Enter", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchShortcut(key("Backspace", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchShortcut(key("Enter", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(matchShortcut(key("Backspace", { ctrlKey: true, altKey: true }))).toBeNull();
  });

  it("0.6.0 (étape 2) : Ctrl+Maj+C copie le bloc de code ; Ctrl+C reste la copie ordinaire", () => {
    expect(matchShortcut(key("C", { ctrlKey: true, shiftKey: true }))).toBe("code.copy");
    expect(matchShortcut(key("C", { metaKey: true, shiftKey: true }))).toBe("code.copy");
    expect(matchShortcut(key("c", { ctrlKey: true }))).toBeNull();
    expect(matchShortcut(key("c", { ctrlKey: true, altKey: true }))).toBeNull();
  });

  it("Ctrl+E bascule entre les modes", () => {
    expect(matchShortcut(key("e", { ctrlKey: true }))).toBe("view.toggleMode");
    expect(matchShortcut(key("E", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });

  it("accepte Cmd sous macOS", () => {
    expect(matchShortcut(key("s", { metaKey: true }))).toBe("file.save");
  });

  it("ignore les touches sans modificateur ou avec Alt", () => {
    expect(matchShortcut(key("s"))).toBeNull();
    expect(matchShortcut(key("s", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(matchShortcut(key("x", { ctrlKey: true }))).toBeNull();
  });

  it("3.8 : Ctrl+B, Ctrl+I, Ctrl+K (sans Maj)", () => {
    expect(matchShortcut(key("b", { ctrlKey: true }))).toBe("format.bold");
    expect(matchShortcut(key("i", { ctrlKey: true }))).toBe("format.italic");
    expect(matchShortcut(key("k", { ctrlKey: true }))).toBe("format.link");
    expect(matchShortcut(key("B", { ctrlKey: true, shiftKey: true }))).toBeNull();
    expect(matchShortcut(key("b"))).toBeNull();
  });

  it("3.8 : zoom, y compris pavé numérique et clavier AZERTY", () => {
    expect(matchShortcut(key("+", { ctrlKey: true, shiftKey: true }))).toBe("view.zoomIn");
    expect(matchShortcut(key("=", { ctrlKey: true }))).toBe("view.zoomIn");
    expect(matchShortcut(key("+", { ctrlKey: true, code: "NumpadAdd" }))).toBe("view.zoomIn");
    expect(matchShortcut(key("-", { ctrlKey: true }))).toBe("view.zoomOut");
    expect(matchShortcut(key("-", { ctrlKey: true, code: "NumpadSubtract" }))).toBe("view.zoomOut");
    expect(matchShortcut(key("0", { ctrlKey: true }))).toBe("view.zoomReset");
    // AZERTY : Ctrl+à (touche physique du 0).
    expect(matchShortcut(key("à", { ctrlKey: true, code: "Digit0" }))).toBe("view.zoomReset");
    expect(matchShortcut(key("0", { ctrlKey: true, code: "Numpad0" }))).toBe("view.zoomReset");
    expect(matchShortcut(key("+"))).toBeNull();
  });

  it("4.11 : Ctrl+W, Ctrl+Tab, Ctrl+Maj+Tab, Ctrl+F, Ctrl+H", () => {
    expect(matchShortcut(key("w", { ctrlKey: true }))).toBe("tab.close");
    expect(matchShortcut(key("Tab", { ctrlKey: true }))).toBe("tab.next");
    expect(matchShortcut(key("Tab", { ctrlKey: true, shiftKey: true }))).toBe("tab.previous");
    expect(matchShortcut(key("f", { ctrlKey: true }))).toBe("find.open");
    expect(matchShortcut(key("h", { ctrlKey: true }))).toBe("find.replace");
    expect(matchShortcut(key("Tab"))).toBe(null);
    expect(matchShortcut(key("w", { metaKey: true }))).toBe("tab.close");
  });

  it("4.13 : Ctrl+Maj+F bascule le mode concentration (Ctrl+F reste la recherche)", () => {
    expect(matchShortcut(key("F", { ctrlKey: true, shiftKey: true }))).toBe("view.focus");
    expect(matchShortcut(key("f", { metaKey: true, shiftKey: true }))).toBe("view.focus");
    expect(matchShortcut(key("f", { ctrlKey: true }))).toBe("find.open");
    expect(matchShortcut(key("F", { ctrlKey: true, shiftKey: true, altKey: true }))).toBe(null);
    expect(matchShortcut(key("Escape"))).toBe(null);
  });

  it("4.11 : F5 et Ctrl+R ne sont pas des commandes (la protection R1 les arrête avant)", () => {
    expect(matchShortcut(key("r", { ctrlKey: true }))).toBe(null);
    expect(matchShortcut(key("F5"))).toBe(null);
  });
});
