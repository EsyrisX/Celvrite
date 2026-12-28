import { describe, expect, it } from "vitest";
import { fileNameFromPath, windowTitle } from "../src/ui/title";

describe("fileNameFromPath", () => {
  it("gère les chemins Unix et Windows", () => {
    expect(fileNameFromPath("/home/user/notes.md")).toBe("notes.md");
    expect(fileNameFromPath("C:\\Users\\User\\cours.markdown")).toBe("cours.markdown");
    expect(fileNameFromPath("seul.md")).toBe("seul.md");
  });
});

describe("windowTitle", () => {
  it("affiche « Sans titre » pour un nouveau document", () => {
    expect(windowTitle({ path: null, modified: false })).toBe("Sans titre - Celvrite");
  });

  it("ajoute ● quand le document est modifié", () => {
    expect(windowTitle({ path: "/a/b.md", modified: true })).toBe("● b.md - Celvrite");
  });
});
