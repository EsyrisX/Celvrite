// R4 (phase 7, étape 5) : l'entrée 0.1.0 du CHANGELOG existe, reste « non publiée »
// tant que la publication n'est pas faite, et précède l'historique par phase.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const changelog = readFileSync(join(process.cwd(), "CHANGELOG.md"), "utf8");
const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
  version: string;
};

describe("CHANGELOG.md", () => {
  it("a une entrée pour la version du dépôt, avant l'historique", () => {
    const entry = changelog.indexOf(`\n## [${pkg.version}] - `);
    const history = changelog.indexOf("\n## Historique du développement\n");
    expect(entry).toBeGreaterThan(0);
    expect(history).toBeGreaterThan(entry);
    // Une seule entrée de version, la première rubrique de niveau 2.
    expect(changelog.match(/\n## \[/gu)).toHaveLength(1);
    expect(changelog.indexOf("\n## ")).toBe(entry);
  });

  it("l'entrée 0.1.0 est datée « non publiée » et parle des installateurs non signés", () => {
    const start = changelog.indexOf("\n## [0.1.0] - non publiée\n");
    expect(start).toBeGreaterThan(0);
    const entry = changelog.slice(start, changelog.indexOf("\n## Historique"));
    for (const text of [
      "SmartScreen",
      "SHA256SUMS.txt",
      "MSI",
      "non testé à la main",
      "MarkLite",
    ]) {
      expect(entry, text).toContain(text);
    }
  });
});
