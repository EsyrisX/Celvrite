// E3 (0.1.1) : scripts/check-glibc.sh, appelé par release.yml sur les paquets Linux.
// Exécuté seulement sous Linux avec readelf (les autres systèmes de la CI le sautent).
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function has(tool: string): boolean {
  return spawnSync("sh", ["-c", `command -v ${tool}`]).status === 0;
}

const usable = process.platform === "linux" && has("readelf") && has("file");
const script = join(process.cwd(), "scripts/check-glibc.sh");

describe.runIf(usable)("scripts/check-glibc.sh", () => {
  // Un programme du système, lié à glibc, comme exemple d'ELF.
  const dir = mkdtempSync(join(tmpdir(), "velin-glibc-"));
  copyFileSync("/bin/ls", join(dir, "ls"));

  it("donne la glibc minimale d'un dossier et accepte une limite suffisante", () => {
    const out = execFileSync("sh", [script, "99.0", dir], { encoding: "utf8" });
    expect(out).toMatch(/glibc 2\.\d+ au minimum/u);
    expect(out).toMatch(/glibc minimale des paquets : 2\.\d+ \(limite : 99\.0\)/u);
  });

  it("échoue si la glibc exigée dépasse la limite", () => {
    const run = spawnSync("sh", [script, "2.0", dir], { encoding: "utf8" });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/::error::.* exige glibc 2\.\d+, plus que 2\.0/u);
  });

  it("échoue sans fichier ELF, et sans arguments", () => {
    const empty = mkdtempSync(join(tmpdir(), "velin-glibc-empty-"));
    expect(spawnSync("sh", [script, "2.35", empty]).status).toBe(1);
    expect(spawnSync("sh", [script]).status).toBe(2);
  });
});
