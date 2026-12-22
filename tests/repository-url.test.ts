/**
 * R1 : le dépôt s'appelle EsyrisX/Velin (renommé par EsyrisX avant la v0.1.0). Plus
 * aucune adresse de l'ancien dépôt, sauf dans les textes historiques : la recette de
 * la supervision (docs/RECETTE-WINDOWS.md, jamais modifiée par le développeur) et les
 * entrées passées du CHANGELOG. L'identifiant io.github.marklite de la migration n'est
 * pas une adresse et reste.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");
const NEW = "https://github.com/EsyrisX/Velin";
// Écrit en deux morceaux pour que ce fichier ne se trouve pas lui-même.
const OLD = new RegExp(["github\\.com/EsyrisX/", "MarkLite\\b"].join(""), "iu");
const HISTORICAL = new Set(["docs/RECETTE-WINDOWS.md", "CHANGELOG.md"]);

describe("R1 : adresse du dépôt", () => {
  it("aucune adresse de l'ancien dépôt dans les fichiers suivis, sauf textes historiques", () => {
    const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter((f) => f !== "" && !/\.(png|ico|icns|svg|woff2?)$/u.test(f));
    const found = files.filter((f) => !HISTORICAL.has(f) && OLD.test(read(f)));
    expect(found).toEqual([]);
  });

  it("nouvelle adresse : « À propos », Cargo.toml, package.json, tauri.conf.json, documents", () => {
    expect(read("src", "ui", "brand.ts")).toContain(`REPOSITORY_URL = "${NEW}"`);
    expect(read("src-tauri", "Cargo.toml")).toContain(`repository = "${NEW}"`);
    const pkg = JSON.parse(read("package.json")) as {
      homepage: string;
      repository: { url: string };
    };
    expect(pkg.homepage).toBe(NEW);
    expect(pkg.repository.url).toBe(`${NEW}.git`);
    const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
      bundle: { homepage: string };
    };
    expect(conf.bundle.homepage).toBe(NEW);
    for (const doc of ["README.md", "CONTRIBUTING.md", "assets/brand/TRADEMARKS.md"]) {
      expect(read(doc), doc).toContain(NEW);
    }
  });
});
