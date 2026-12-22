/**
 * D1 : README en anglais, captures sans métadonnées.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");
const readme = read("README.md");

/** Types des blocs d'un fichier PNG, dans l'ordre. */
function pngChunks(file: string): string[] {
  const data = readFileSync(file);
  expect(data.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const types: string[] = [];
  for (let i = 8; i < data.length;) {
    const length = data.readUInt32BE(i);
    types.push(data.subarray(i + 4, i + 8).toString("latin1"));
    i += 12 + length;
  }
  return types;
}

describe("D1 : README", () => {
  it("installateurs, avertissement SmartScreen, langue, licence", () => {
    for (const needle of [
      "Velin_<version>_x64-setup.exe",
      "Velin_<version>_x64_en-US.msi",
      "Velin_<version>_x64_fr-FR.msi",
      "#### Windows SmartScreen warning",
      "**More info**",
      "**Run anyway**",
      "SignPath Foundation",
      "## Interface language",
      "**Language**",
      "the next time Velin starts",
      "## Keyboard shortcuts",
      "## Files: encoding and line endings",
      "## Known limitations",
      "## Building from source",
      "assets/brand/TRADEMARKS.md",
      "THIRD-PARTY-NOTICES.md",
      "[MIT License](LICENSE)",
    ]) {
      expect(readme, needle).toContain(needle);
    }
    expect(readme).not.toMatch(/phase 1 sur 7/u);
  });

  it("chaque capture citée existe ; aucune capture inutilisée", () => {
    const cited = [...readme.matchAll(/\]\((assets\/screenshots\/[^)]+\.png)\)/gu)].map(
      (m) => m[1] ?? "",
    );
    expect(cited.length).toBeGreaterThanOrEqual(6);
    for (const file of cited) expect(existsSync(join(root, file)), file).toBe(true);
    const files = readdirSync(join(root, "assets", "screenshots")).map(
      (f) => `assets/screenshots/${f}`,
    );
    expect(files.sort()).toEqual([...new Set(cited)].sort());
  });

  it("captures : aucune métadonnée (seulement IHDR, IDAT, IEND)", () => {
    for (const file of readdirSync(join(root, "assets", "screenshots"))) {
      const chunks = pngChunks(join(root, "assets", "screenshots", file));
      expect(new Set(chunks), file).toEqual(new Set(["IHDR", "IDAT", "IEND"]));
    }
  });
});
