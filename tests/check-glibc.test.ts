// E3 (0.1.1) : scripts/check-glibc.sh, appelé par release.yml sur les paquets Linux.
// Exécuté seulement sous Linux avec readelf (les autres systèmes de la CI le sautent).
//
// F1 (étape 1 bis) : le corps d'un `describe` est exécuté à la collecte, même quand
// `describe.runIf` saute le bloc. Toute préparation (fichiers, dossiers) va donc dans
// `beforeAll`, le nettoyage dans `afterAll` : rien ne s'exécute hors Linux.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

function has(tool: string): boolean {
  return spawnSync("sh", ["-c", `command -v ${tool}`]).status === 0;
}

const usable = process.platform === "linux" && has("readelf") && has("file");
const script = join(process.cwd(), "scripts/check-glibc.sh");

describe.runIf(usable)("scripts/check-glibc.sh", () => {
  // Un programme du système, lié à glibc, comme exemple d'ELF.
  let dir = "";
  let empty = "";
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "celvrite-glibc-"));
    copyFileSync("/bin/ls", join(dir, "ls"));
    empty = mkdtempSync(join(tmpdir(), "celvrite-glibc-empty-"));
  });
  afterAll(() => {
    for (const d of [dir, empty]) if (d !== "") rmSync(d, { recursive: true, force: true });
  });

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
    expect(spawnSync("sh", [script, "2.35", empty]).status).toBe(1);
    expect(spawnSync("sh", [script]).status).toBe(2);
  });
});
