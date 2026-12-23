// G2 (0.1.2) : section « Code signing policy » exigée par SignPath Foundation
// (https://signpath.org/terms) : dans le README (page d'accueil du projet), liée
// depuis l'installation, et dans les notes de version (pages de téléchargement).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");
const readme = read("README.md");
const notes = read(".github", "release-notes.md");
const release = read(".github", "workflows", "release.yml");
const flat = (t: string): string => t.replaceAll("**", "").replace(/\s+/gu, " ");

const ATTRIBUTION = "Free code signing provided by SignPath.io, certificate by SignPath Foundation";
const PROFILE = "[EsyrisX](https://github.com/EsyrisX)";

/** Texte de la section `## <titre>` du README, jusqu'à la suivante. */
function section(text: string, title: string): string {
  const start = text.indexOf(`\n## ${title}\n`);
  expect(start, title).toBeGreaterThan(0);
  const next = text.indexOf("\n## ", start + 1);
  return next < 0 ? text.slice(start) : text.slice(start, next);
}

describe("G2 : Code signing policy (README)", () => {
  const policy = section(readme, "Code signing policy");

  it("titre exact et phrase d'attribution exacte de SignPath", () => {
    expect(readme).toContain("\n## Code signing policy\n");
    expect(policy).toContain(ATTRIBUTION);
  });

  it("rôles de l'équipe : authors, reviewers, approvers, tous EsyrisX (profil GitHub)", () => {
    for (const role of ["Authors (committers)", "Reviewers", "Approvers"]) {
      const row = new RegExp(`\\| ${role.replace(/[()]/gu, "\\$&")} +\\| ([^|]+?) +\\|`, "u").exec(
        policy,
      );
      expect(row?.[1], role).toBe(PROFILE);
    }
  });

  it("approbation manuelle, construction par release.yml, lien vers la confidentialité", () => {
    const text = flat(policy);
    expect(text).toContain("approved manually by EsyrisX");
    expect(policy).toContain("(.github/workflows/release.yml)");
    expect(text).toContain("No binary built on a personal computer is ever signed");
    expect(policy).toContain("[Privacy](#privacy)");
  });

  it("tant que release.yml ne signe pas, la politique dit « planned » et « not signed »", () => {
    const signing = /signpath/iu.test(release);
    if (!signing) {
      expect(flat(policy)).toContain("Status: planned.");
      expect(flat(policy)).toContain("The installers published so far are not signed.");
    }
  });

  it("liée depuis l'avertissement SmartScreen de l'installation", () => {
    const smartscreen = readme.slice(readme.indexOf("#### Windows SmartScreen warning"));
    expect(smartscreen.slice(0, smartscreen.indexOf("\n### "))).toContain(
      "[Code signing policy](#code-signing-policy)",
    );
  });
});

describe("G2 : Code signing policy (notes de version)", () => {
  it("section au titre exact, qui renvoie à la politique du README", () => {
    expect(notes).toContain("\n## Code signing policy\n");
    const part = section(notes, "Code signing policy");
    expect(part).toContain("(https://github.com/EsyrisX/Celvrite#code-signing-policy)");
    if (!/signpath/iu.test(release)) expect(flat(part)).toContain("are not signed");
  });
});

describe("G5 : docs/SIGNPATH.md", () => {
  const doc = read("docs", "SIGNPATH.md");

  it("couvre les 18 conditions de SignPath Foundation, et ce qui reste à faire", () => {
    const rows = [...doc.matchAll(/^\| (\d+) +\|/gmu)].map((m) => Number(m[1]));
    expect(rows).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    for (const text of ["Double authentification", "SIGNPATH_API_TOKEN", "release.yml", "notify"]) {
      expect(doc, text).toContain(text);
    }
  });
});
