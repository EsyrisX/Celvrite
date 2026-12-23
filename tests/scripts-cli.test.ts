// F1 (0.2.0) : les scripts de publication lancés en ligne de commande, comme dans
// release.yml. Leur test « suis-je le programme lancé ? » comparait import.meta.url à
// `file://${process.argv[1]}`, toujours faux sous Windows (CI rouge, run 51334605311) :
// le script ne faisait rien, sans erreur. Chacun doit produire sa sortie, sur les
// trois systèmes.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectedFiles } from "../scripts/release-files.mjs";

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
  for (const name of expectedFiles("9.9.9")) writeFileSync(join(dir, name), name);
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

  it("release-files.mjs écrit SHA256SUMS.txt et l'affiche", () => {
    const result = run("release-files.mjs", ["9.9.9", dir]);
    expect(result.status).toBe(0);
    expect(result.out.trimEnd().split("\n")).toHaveLength(7);
    expect(readFileSync(join(dir, "SHA256SUMS.txt"), "utf8")).toBe(result.out);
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
