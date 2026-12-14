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
});
