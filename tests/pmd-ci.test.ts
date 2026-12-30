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
    // P1 (0.5.0) : verdicts des SVG comparés à pmd pdf, jamais sautés en CI.
    expect(job).toContain("tests/pmd-svg-drawable.test.ts");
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

describe("C5 (0.4.0) : pmd_file.rs comparé à pmd, dépendances au même commit que l'outil", () => {
  const cargoToml = readFileSync(join(root, "src-tauri/Cargo.toml"), "utf8");
  const cargoLock = readFileSync(join(root, "src-tauri/Cargo.lock"), "utf8");

  it("le job pmd lance les tests de pmd_file.rs avec l'outil, comparaison jamais sautée", () => {
    expect(job).toContain('export PMD_BIN="$HOME/.pmd-tool/bin/pmd"');
    expect(job).toContain("cargo test --locked pmd_file -- --nocapture");
    expect(job).toContain("test pmd_file::fixture_tests::apercu_identique_a_pmd_svg ... ok");
    // E4 (0.4.0) : fichiers écrits par l'enregistrement d'un PMD, validés par l'outil.
    expect(job).toContain("cargo test --locked pmd_save_tests -- --nocapture");
    expect(job).toContain(
      "test commands::pmd_save_tests::enregistrer_reenregistre_la_section_layout ... ok",
    );
    // X1 (0.4.0) : export PDF fidèle, comparé à `pmd pdf`, jamais sauté.
    expect(job).toContain("test commands::pmd_save_tests::export_pdf_identique_a_pmd_pdf ... ok");
    // P5 (0.5.0) : nouvel export PDF, obligatoire aussi.
    expect(job).toContain(
      "test commands::pmd_save_tests::export_pdf_markdown_identique_a_pmd_pdf ... ok",
    );
    expect(job).toContain("La comparaison avec pmd pdf a été sautée");
  });

  it("pmd-parser et pmd-layout épinglés au commit de l'outil de la CI (décision 1)", () => {
    for (const crate of ["pmd-parser", "pmd-layout"]) {
      expect(cargoToml).toContain(
        `${crate} = { git = "https://github.com/portable-markdown/pmd-rs", rev = "${TOOL_REV}" }`,
      );
    }
    const sources = [
      ...cargoLock.matchAll(
        /source = "git\+https:\/\/github\.com\/portable-markdown\/pmd-rs\?rev=([0-9a-f]+)#([0-9a-f]+)"/gu,
      ),
    ];
    expect(sources.length).toBe(3); // pmd-parser, pmd-layout, pmd-style
    for (const [, rev, commit] of sources) {
      expect(rev).toBe(TOOL_REV);
      expect(commit).toBe(TOOL_REV);
    }
  });

  it("construction et tests Rust avec --locked (ci.yml et release.yml)", () => {
    const release = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
    expect(ci).toContain("run: cargo test --locked\n");
    // UR2 (0.5.1) : modifié. Sans clé privée dans ci.yml, tauri.unsigned.json
    // désactive les artefacts de mise à jour ; --locked reste passé à cargo.
    expect(ci).toContain(
      "run: pnpm tauri build --config src-tauri/tauri.unsigned.json -- --locked\n",
    );
    expect(release).toContain("run: cargo test --locked\n");
    expect(release).toContain('args: "-- --locked"');
    expect(release).toContain("args: --target universal-apple-darwin -- --locked");
  });
});
