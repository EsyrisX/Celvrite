// F1 (0.2.0) : les scripts de publication lancés en ligne de commande, comme dans
// release.yml. Leur test « suis-je le programme lancé ? » comparait import.meta.url à
// `file://${process.argv[1]}`, toujours faux sous Windows (CI rouge, run 51334605311) :
// le script ne faisait rien, sans erreur. Chacun doit produire sa sortie, sur les
// trois systèmes.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectedFiles, tauriFiles } from "../scripts/release-files.mjs";

const root = process.cwd();
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };

/** Lance un script par son chemin absolu (forme de process.argv[1] sous Windows aussi). */
function run(script: string, args: string[] = []): { status: number | null; out: string } {
  const result = spawnSync(process.execPath, [join(root, "scripts", script), ...args], {
    cwd: root,
    encoding: "utf8",
  });
  return { status: result.status, out: result.stdout + result.stderr };
}

let dir = "";
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "celvrite-cli-"));
  for (const name of expectedFiles()) writeFileSync(join(dir, name), name);
});
afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true });
});

describe("F1 : scripts de publication en ligne de commande", () => {
  it("check-release-version.mjs affiche la version, refuse une étiquette fausse", () => {
    expect(run("check-release-version.mjs")).toEqual({ status: 0, out: `${pkg.version}\n` });
    const wrong = run("check-release-version.mjs", ["v0.0.0"]);
    expect(wrong.status).toBe(1);
    expect(wrong.out).toContain("::error::");
  });

  // R1 (0.5.0) : modifié. Sous-commande `check` (noms stables, sans version).
  it("release-files.mjs écrit SHA256SUMS.txt et l'affiche", () => {
    const result = run("release-files.mjs", ["check", dir]);
    expect(result.status).toBe(0);
    expect(result.out.trimEnd().split("\n")).toHaveLength(7);
    expect(readFileSync(join(dir, "SHA256SUMS.txt"), "utf8")).toBe(result.out);
  });

  it("release-files.mjs stable : renomme, ou refuse sans rien déplacer (R1)", () => {
    const work = mkdtempSync(join(tmpdir(), "celvrite-stable-"));
    try {
      const built = tauriFiles("9.9.9")
        .filter((f) => f.os === "Linux")
        .map((f) => join(work, f.tauri));
      for (const path of built) writeFileSync(path, "x");
      const out = join(work, "installers");
      // Faute introduite : un fichier en trop. Refus, rien n'est déplacé.
      const extra = join(work, "Celvrite_9.9.9_arm64.deb");
      writeFileSync(extra, "x");
      const refused = run("release-files.mjs", ["stable", "9.9.9", "Linux", out, ...built, extra]);
      expect(refused.status).toBe(1);
      expect(refused.out).toContain("::error::fichier inattendu : Celvrite_9.9.9_arm64.deb");
      expect(built.every((p) => existsSync(p))).toBe(true);
      expect(existsSync(out)).toBe(false);
      // Sans la faute : les trois fichiers ont leur nom stable.
      expect(run("release-files.mjs", ["stable", "9.9.9", "Linux", out, ...built]).status).toBe(0);
      expect(readdirSync(out).sort()).toEqual([
        "Celvrite-linux-amd64.AppImage",
        "Celvrite-linux-amd64.deb",
        "Celvrite-linux-x86_64.rpm",
      ]);
      expect(run("release-files.mjs", ["9.9.9", dir]).status).toBe(2);
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  });

  it("release-notes.mjs produit les notes, refuse une version sans nouveautés", () => {
    const result = run("release-notes.mjs", ["0.1.1"]);
    expect(result.status).toBe(0);
    expect(result.out).toContain("## What's new in 0.1.1");
    const missing = run("release-notes.mjs", ["9.9.9"]);
    expect(missing.status).toBe(1);
    expect(missing.out).toContain("::error::");
  });

  it("check-brand-name.mjs annonce son résultat", () => {
    const result = run("check-brand-name.mjs");
    expect(result.status).toBe(0);
    expect(result.out).toContain("Images d'identité");
  });
});
