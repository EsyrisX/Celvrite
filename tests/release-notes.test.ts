// R3 (phase 7, étape 5) : modèle des notes de version (.github/release-notes.md),
// rempli par scripts/release-notes.mjs dans release.yml.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { expectedFiles, SUMS_FILE } from "../scripts/release-files.mjs";
import { renderNotes } from "../scripts/release-notes.mjs";

const template = readFileSync(join(process.cwd(), ".github/release-notes.md"), "utf8");

describe("notes de version (R3)", () => {
  const notes = renderNotes(template, "0.1.0");
  // Texte suivi, sans retours à la ligne ni gras, pour chercher des phrases.
  const prose = notes.replaceAll("**", "").replace(/\s+/gu, " ");

  it("aucun marqueur oublié", () => {
    expect(notes).not.toContain("{{");
    expect(() => renderNotes("{{AUTRE}}", "0.1.0")).toThrow(/marqueur/u);
  });

  it("nomme chaque fichier joint, et SHA256SUMS.txt", () => {
    for (const name of expectedFiles("0.1.0")) expect(notes).toContain(name);
    expect(notes).toContain(SUMS_FILE);
  });

  it("contient les avertissements et la mise à jour depuis MarkLite", () => {
    for (const text of [
      "SmartScreen",
      "More info",
      "Run anyway",
      "SignPath",
      "Gatekeeper",
      "not signed and not notarized",
      "not been tested by hand",
      "Get-FileHash",
      "sha256sum --check",
      "shasum -a 256",
      "Upgrading from MarkLite",
      "uninstall MarkLite",
      "recent files",
      "recovery copies",
    ]) {
      expect(prose, text).toContain(text);
    }
  });

  it("liens vers le dépôt Velin, figés sur l'étiquette", () => {
    expect(notes).toContain("https://github.com/EsyrisX/Velin/blob/v0.1.0/CHANGELOG.md");
    expect(notes).not.toMatch(/MarkLite\/|marklite\//iu);
  });
});
