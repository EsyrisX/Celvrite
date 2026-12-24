// R4 (phase 7, étape 5) puis E2 (0.1.1, étape 1) : entrées de version du CHANGELOG.
// La plus récente en premier ; au plus une entrée « non publiée », en tête ; une
// version publiée porte sa date (AAAA-MM-JJ) ; l'historique par phase vient après.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const changelog = readFileSync(join(process.cwd(), "CHANGELOG.md"), "utf8");
const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
  version: string;
};

const headings = [...changelog.matchAll(/\n## \[(\d+\.\d+\.\d+)\] - (.+)\n/gu)].map((m) => ({
  version: m[1] ?? "",
  when: m[2] ?? "",
  index: m.index,
}));

/** Texte d'une entrée de version, jusqu'à la rubrique de niveau 2 suivante. */
function entry(version: string): string {
  const start = changelog.indexOf(`\n## [${version}] - `);
  expect(start, version).toBeGreaterThan(0);
  const next = changelog.indexOf("\n## ", start + 1);
  return changelog.slice(start, next);
}

describe("CHANGELOG.md", () => {
  it("les entrées de version précèdent l'historique, la plus récente en premier", () => {
    const history = changelog.indexOf("\n## Historique du développement\n");
    expect(headings.length).toBeGreaterThanOrEqual(2);
    expect(changelog.indexOf("\n## ")).toBe(headings[0]?.index);
    for (const h of headings) expect(h.index).toBeLessThan(history);
    const order = headings.map((h) => h.version.split(".").map(Number));
    for (let i = 1; i < order.length; i++) {
      const [a, b] = [order[i - 1] ?? [], order[i] ?? []];
      const cmp =
        (a[0] ?? 0) - (b[0] ?? 0) || (a[1] ?? 0) - (b[1] ?? 0) || (a[2] ?? 0) - (b[2] ?? 0);
      expect(cmp, `${headings[i - 1]?.version} avant ${headings[i]?.version}`).toBeGreaterThan(0);
    }
  });

  it("au plus une entrée « non publiée », en tête ; les autres sont datées", () => {
    const unpublished = headings.filter((h) => h.when === "non publiée");
    expect(unpublished.length).toBeLessThanOrEqual(1);
    if (unpublished.length === 1) expect(headings[0]?.when).toBe("non publiée");
    for (const h of headings.filter((x) => x.when !== "non publiée")) {
      expect(h.when, h.version).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    }
  });

  it("la version du dépôt a une entrée, ou la version non publiée qui la remplace", () => {
    // N4 (0.2.0) : la 0.1.2 n'a jamais été publiée ; son entrée est devenue une
    // partie de la 0.2.0, et les fichiers de version passent à 0.2.0 à la sortie.
    const versions = headings.map((h) => h.version);
    if (!versions.includes(pkg.version)) {
      const top = headings[0];
      expect(top?.when).toBe("non publiée");
      const [a, b] = [
        top?.version.split(".").map(Number) ?? [],
        pkg.version.split(".").map(Number),
      ];
      const cmp =
        (a[0] ?? 0) - (b[0] ?? 0) || (a[1] ?? 0) - (b[1] ?? 0) || (a[2] ?? 0) - (b[2] ?? 0);
      expect(cmp).toBeGreaterThan(0);
    }
  });

  // C6 (0.4.0, étape 2) : la 0.3.0, publiée le 24/12/2026, était restée « non publiée »
  // (oubli de la sortie) ; l'introduction donnait encore l'ancien nom du projet.
  it("0.3.0 publiée le 2026-12-24 ; l'introduction nomme Celvrite", () => {
    expect(headings.find((h) => h.version === "0.3.0")?.when).toBe("2026-12-24");
    expect(entry("0.3.0")).not.toContain("La date sera posée");
    const intro = changelog.slice(0, changelog.indexOf("\n## "));
    expect(intro).toContain("Toutes les modifications notables de Celvrite");
  });

  /**
   * C6 (0.4.0) : la dernière version publiée n'est jamais « non publiée ».
   *
   * « Dernière version publiée » = la version du `package.json` de `origin/main` :
   * `main` n'avance qu'à la sortie d'une version (CLAUDE.md, « Règles Git »). Pas la
   * plus récente étiquette `v*` : pendant que release.yml construit `v<X.Y.Z>`, cette
   * version est encore « non publiée » (sa date est posée après la publication), et
   * le test échouerait dans la publication elle-même. La CI récupère `origin/main`
   * (`fetch-depth: 0` dans ci.yml et release.yml).
   */
  it("la dernière version publiée (package.json de origin/main) est datée", () => {
    let mainPkg: string;
    try {
      mainPkg = execFileSync("git", ["show", "origin/main:package.json"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {
      throw new Error("origin/main introuvable : faire `git fetch origin` (CI : fetch-depth 0)");
    }
    const published = (JSON.parse(mainPkg) as { version: string }).version;
    const heading = headings.find((h) => h.version === published);
    expect(heading, `entrée ${published} absente du CHANGELOG`).toBeDefined();
    expect(heading?.when, `${published} est sur main mais « non publiée »`).toMatch(
      /^\d{4}-\d{2}-\d{2}$/u,
    );
  });

  // P2 (0.3.0, étape 1) : la 0.2.0, publiée le 23/12/2026, n'est plus « non publiée »,
  // et la phrase « La date sera posée après la publication » a disparu.
  it("0.1.0, 0.1.1 et 0.2.0 sont publiées le 2026-12-23 ; 0.1.2 abandonnée", () => {
    expect(headings.find((h) => h.version === "0.1.0")?.when).toBe("2026-12-23");
    expect(headings.find((h) => h.version === "0.1.1")?.when).toBe("2026-12-23");
    expect(headings.find((h) => h.version === "0.2.0")?.when).toBe("2026-12-23");
    expect(entry("0.2.0")).not.toContain("La date sera posée");
    expect(headings.find((h) => h.version === "0.1.2")).toBeUndefined();
    const first = entry("0.1.0");
    for (const text of [
      "SmartScreen",
      "SHA256SUMS.txt",
      "MSI",
      "non testé à la main",
      "MarkLite",
    ]) {
      expect(first, text).toContain(text);
    }
  });
});
