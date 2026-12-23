// P4 (0.3.0) : job CI de l'export PMD. L'outil `pmd` est épinglé au commit suivi par
// Celvrite, le même partout (CI, ARCHITECTURE.md, étude) ; les tests PMD y tournent
// avec PMD_REQUIRED=1 (jamais sautés) ; actions épinglées par empreinte, droits minimaux.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
const architecture = readFileSync(join(root, "ARCHITECTURE.md"), "utf8");
const TOOL_REV = "d2d8b89101725925fecb42447e7e737c010c9bab";
const SPEC_REV = "aad68c6";

/** Texte du job `pmd` (jusqu'au job suivant). */
const start = ci.indexOf("\n  pmd:\n");
const rest = ci.slice(start + 1);
const job = rest.slice(0, rest.slice(1).search(/\n {2}[a-z-]+:\n/u) + 1);

describe("P4 : job CI « Export PMD validé par pmd »", () => {
  it("Linux, droits en lecture seule", () => {
    expect(start).toBeGreaterThan(0);
    expect(job).toContain("runs-on: ubuntu-latest");
    expect(job).toMatch(/permissions:\n {6}contents: read\n/u);
  });

  it("pmd installé au commit épinglé, binaire en cache sous une clé qui le contient", () => {
    expect(job).toContain(`PMD_REV: ${TOOL_REV}`);
    expect(job).toContain("cargo install --git https://github.com/portable-markdown/pmd-rs");
    expect(job).toContain('--rev "$PMD_REV" --locked');
    expect(job).toContain("pmd-cli");
    expect(job).toMatch(/key: pmd-cli-\$\{\{ env\.PMD_REV \}\}/u);
  });

  it("tests PMD avec PMD_REQUIRED=1 (pmd check et pmd pdf jamais sautés)", () => {
    expect(job).toContain('PMD_REQUIRED: "1"');
    expect(job).toContain("tests/pmd-references.test.ts");
  });

  it("actions épinglées par empreinte de commit (version en commentaire)", () => {
    const uses = [...job.matchAll(/uses: ([^\s]+)(.*)/gu)];
    expect(uses.length).toBeGreaterThan(0);
    for (const [, ref, comment] of uses) {
      expect(ref, ref).toMatch(/@[0-9a-f]{40}$/u);
      expect(comment, ref).toMatch(/# v\d/u);
    }
  });

  it("ARCHITECTURE.md cite les révisions suivies de la spécification et de l'outil", () => {
    expect(architecture).toContain(TOOL_REV);
    expect(architecture).toContain(SPEC_REV);
  });
});
