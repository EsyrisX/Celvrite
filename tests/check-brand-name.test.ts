// N3 (0.2.0) : garde-fou de publication sur les images d'identité et les icônes
// (scripts/check-brand-name.mjs), appelé par le job « version » de release.yml.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FOLDERS, findOldName } from "../scripts/check-brand-name.mjs";

const root = process.cwd();
const script = join(root, "scripts", "check-brand-name.mjs");
// Écrit en morceaux, comme dans le script.
const OLD = ["Vel", "in"].join("");

/** Faux dépôt : assets/brand et src-tauri/icons. */
let repo = "";
beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), "celvrite-brand-"));
  for (const f of FOLDERS) mkdirSync(join(repo, f), { recursive: true });
  writeFileSync(join(repo, "assets/brand/icon.svg"), '<svg><path d="M0 0"/></svg>');
  writeFileSync(join(repo, "assets/brand/TRADEMARKS.md"), `formerly ${OLD}`); // pas une image
  writeFileSync(join(repo, "src-tauri/icons/32x32.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
});
afterAll(() => {
  if (repo !== "") rmSync(repo, { recursive: true, force: true });
});

describe("N3 : images sans l'ancien nom", () => {
  it("images propres : rien trouvé, le texte (TRADEMARKS.md) n'est pas une image", () => {
    expect(findOldName(repo)).toEqual([]);
  });

  it("trouve le mot en texte SVG, toute casse, et dans les métadonnées d'un PNG", () => {
    writeFileSync(join(repo, "assets/brand/logo.svg"), `<svg><text>${OLD}</text></svg>`);
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      Buffer.from(`tEXtTitle\0${OLD.toUpperCase()} icon`, "latin1"),
    ]);
    writeFileSync(join(repo, "src-tauri/icons/icon.png"), png);
    expect(findOldName(repo)).toEqual(["assets/brand/logo.svg", "src-tauri/icons/icon.png"]);
  });

  it("échec (code 1, ::error::) ; --warn : avertissement (::warning::), code 0", () => {
    writeFileSync(join(repo, "assets/brand/logo.svg"), `<svg><text>${OLD}</text></svg>`);
    const strict = spawnSync("node", [script], { cwd: repo, encoding: "utf8" });
    expect(strict.status).toBe(1);
    expect(strict.stdout).toMatch(/::error file=assets\/brand\/logo\.svg::/u);
    const warn = spawnSync("node", [script, "--warn"], { cwd: repo, encoding: "utf8" });
    expect(warn.status).toBe(0);
    expect(warn.stdout).toMatch(/::warning file=assets\/brand\/logo\.svg::/u);
  });

  it("dépôt actuel (pack de Celvrite, P1 et P2) : aucune image ne contient l'ancien nom", () => {
    expect(findOldName(root)).toEqual([]);
  });

  it("P4 : l'étape de release.yml passe, pour une étiquette comme pour un essai à blanc", () => {
    // Même commande que le job « version » (mode strict pour une étiquette poussée).
    for (const args of [[script], [script, "--warn"]]) {
      const run = spawnSync("node", args, { cwd: root, encoding: "utf8" });
      expect(run.status, args.join(" ")).toBe(0);
      expect(run.stdout).toContain("aucune trace de l'ancien nom");
      expect(run.stdout).not.toMatch(/::(error|warning)/u);
    }
  });

  it("release.yml : bloquant pour une étiquette, avertissement pour un essai à blanc", () => {
    const release = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
    const version = release.slice(
      release.indexOf("\n  version:\n"),
      release.indexOf("\n  tests:\n"),
    );
    expect(version).toContain(
      'if [ "$EVENT" = "push" ]; then\n            node scripts/check-brand-name.mjs\n',
    );
    expect(version).toContain("node scripts/check-brand-name.mjs --warn");
  });
});
