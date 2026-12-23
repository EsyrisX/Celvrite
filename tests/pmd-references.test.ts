// P3 (0.3.0) : fichiers PMD de référence. Chaque fixture Markdown (tests/fixtures/*.md),
// docs/demo.md et un document piégé (tests/fixtures/pmd/piege.md : BOM, CRLF, CR,
// lignes %PMD:, HTML, javascript:, œ, U+202F, emphase sur ponctuation, définitions
// inutilisées, ancres, front matter, formules avec \,) sont exportés et comparés octet
// pour octet à tests/fixtures/pmd/<nom>.pmd.
//
// Regénérer après un changement voulu : PMD_UPDATE=1 pnpm vitest run tests/pmd-references.test.ts
// puis relire le diff.
//
// Validation par l'outil de référence `pmd` (commit d2d8b89) : `pmd check` ET `pmd pdf`
// sur chaque fichier (`check` seul ne voit ni police absente ni glyphe manquant).
// Sautée si `pmd` est absent, SAUF avec PMD_REQUIRED=1 (CI) : elle échoue alors.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { producePmd } from "../src/export/pmd-writer";
import { fixtureServices, pmdTool } from "./helpers/pmd";

const root = process.cwd();
const FIXTURES = join(root, "tests", "fixtures");
const OUT = join(FIXTURES, "pmd");
const update = process.env.PMD_UPDATE === "1";

/** Documents exportés : fixtures (hors README, sorties .rich.md et 01, refusé), démo, piège. */
const REFUSED = new Set(["01-basics.md"]);
const SOURCES: { name: string; path: string }[] = [
  ...readdirSync(FIXTURES)
    .filter((f) => f.endsWith(".md") && !f.endsWith(".rich.md") && f !== "README.md")
    .filter((f) => !REFUSED.has(f))
    .sort()
    .map((f) => ({ name: basename(f, ".md"), path: join(FIXTURES, f) })),
  { name: "demo", path: join(root, "docs", "demo.md") },
  { name: "piege", path: join(OUT, "piege.md") },
];

async function exportOf(path: string): Promise<string> {
  const result = await producePmd(
    { markdown: readFileSync(path, "utf8"), name: basename(path), docId: 1 },
    fixtureServices(path),
  );
  if (result.kind !== "file") throw new Error(`${path} : export refusé`);
  return result.content;
}

describe("P3 : fichiers PMD de référence", () => {
  for (const source of SOURCES) {
    it(`${source.name}.pmd`, async () => {
      const content = await exportOf(source.path);
      const file = join(OUT, `${source.name}.pmd`);
      if (update) writeFileSync(file, content);
      expect(content).toBe(readFileSync(file, "utf8"));
      // Format du fichier : UTF-8 sans BOM, LF seulement, première et dernière lignes.
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(false);
      expect(bytes.includes(0x0d)).toBe(false);
      expect(content.startsWith("%PMD-0.1\n%PMD:meta\n")).toBe(true);
      expect(content.endsWith("\n%PMD:end\n")).toBe(true);
    });
  }

  it("aucun fichier de référence orphelin", () => {
    const expected = SOURCES.map((s) => `${s.name}.pmd`).sort();
    expect(
      readdirSync(OUT)
        .filter((f) => f.endsWith(".pmd"))
        .sort(),
    ).toEqual(expected);
  });
});

const tool = pmdTool();
const required = process.env.PMD_REQUIRED === "1";

describe("P3 : outil de référence pmd disponible si PMD_REQUIRED=1", () => {
  it("pmd trouvé (PMD_BIN ou PATH)", () => {
    if (required) expect(tool, "pmd introuvable alors que PMD_REQUIRED=1").not.toBeNull();
  });
});

describe.skipIf(tool === null)("P3 : validation par pmd check et pmd pdf", () => {
  let dir = "";
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "celvrite-pmd-"));
  });
  afterAll(() => {
    if (dir !== "") rmSync(dir, { recursive: true, force: true });
  });
  it.each(SOURCES.map((s) => s.name))("%s.pmd : check et pdf", (name) => {
    const file = join(OUT, `${name}.pmd`);
    const check = spawnSync(tool ?? "pmd", ["check", file], { encoding: "utf8" });
    expect(check.stdout + check.stderr).toContain(": ok");
    expect(check.status).toBe(0);
    const pdf = spawnSync(tool ?? "pmd", ["pdf", file, join(dir, `${name}.pdf`)], {
      encoding: "utf8",
    });
    expect(pdf.stdout + pdf.stderr).toMatch(/\d+ pages?, \d+ bytes/u);
    expect(pdf.status).toBe(0);
  });
});
