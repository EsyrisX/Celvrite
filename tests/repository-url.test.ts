/**
 * R1 (phase 7), puis N1 (0.2.0) : le dépôt s'appelle EsyrisX/Celvrite (EsyrisX/MarkLite
 * jusqu'à la v0.1.0, puis EsyrisX/Velin jusqu'à la 0.2.0 ; GitHub redirige les
 * anciennes adresses). Plus aucune adresse des anciens dépôts, sauf dans les textes
 * historiques : la recette de la supervision (docs/RECETTE-WINDOWS.md, jamais
 * modifiée par le développeur), les entrées passées du CHANGELOG et l'historique de
 * ROADMAP.md (liens des releases de Velin). Les identifiants io.github.marklite et
 * io.github.esyrisx.velin de la migration ne sont pas des adresses et restent.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");
const NEW = "https://github.com/EsyrisX/Celvrite";
// Écrit en deux morceaux pour que ce fichier ne se trouve pas lui-même.
const OLD = new RegExp(["github\\.com/EsyrisX/", "(MarkLite|Velin)\\b"].join(""), "iu");
const HISTORICAL = new Set(["docs/RECETTE-WINDOWS.md", "CHANGELOG.md", "ROADMAP.md"]);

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
    // X5 (0.4.0) : plus de `homepage` dans Cargo.toml. Les installateurs (deb, rpm,
    // NSIS, MSI) prennent `bundle.homepage` de tauri.conf.json, Cargo.toml n'étant
    // qu'un repli (tauri-utils 2.11) ; « À propos » utilise REPOSITORY_URL.
    expect(read("src-tauri", "Cargo.toml")).not.toMatch(/^homepage\s*=/mu);
    for (const doc of ["README.md", "CONTRIBUTING.md", "assets/brand/TRADEMARKS.md"]) {
      expect(read(doc), doc).toContain(NEW);
    }
  });
});
