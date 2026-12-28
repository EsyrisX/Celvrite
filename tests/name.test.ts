/**
 * N1 (0.2.0) : le projet s'appelle Celvrite (anciennement Velin, et MarkLite pendant le
 * développement). Plus aucune occurrence de l'ancien nom « Velin » dans les fichiers
 * suivis, sauf les exceptions ci-dessous, chacune justifiée.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");

// Écrit en morceaux pour que ce fichier ne se trouve pas lui-même. Mot entier, toute
// casse ; `relativeLinks` ou `highlightActiveLine` ne sont pas concernés.
const OLD_NAME = new RegExp(["(?<![A-Za-z0-9])", "vel", "in(?![a-z])"].join(""), "iu");

/** Fichiers où l'ancien nom reste partout : textes historiques ou en attente. */
const WHOLE_FILES = new Map<string, string>([
  ["CHANGELOG.md", "entrées passées (versions 0.1.x publiées sous le nom Velin)"],
  ["ROADMAP.md", "historique des phases et des versions 0.1.x"],
  ["docs/RECETTE-WINDOWS.md", "recettes passées (rédigées par la supervision)"],
  [".github/whats-new/0.1.0.md", "notes de la v0.1.0, publiée sous le nom Velin"],
  [".github/whats-new/0.1.1.md", "notes de la v0.1.1, publiée sous le nom Velin"],
  [".github/whats-new/0.2.0.md", "notes du renommage (Velin → Celvrite)"],
  // S3 (0.3.0) : phrase demandée pour qui utilise encore Velin (renvoi aux notes 0.2.0).
  [".github/whats-new/0.3.0.md", "renvoie les utilisateurs de Velin aux notes de la 0.2.0"],
  // X6 (0.4.0) : même phrase, et sa copie proposée pour relecture dans docs/.
  [".github/whats-new/0.4.0.md", "renvoie les utilisateurs de Velin aux notes de la 0.2.0"],
  ["docs/NOTES-VERSION-0.4.0.md", "copie des notes de la 0.4.0 (même phrase)"],
  ["tests/release-notes.test.ts", "vérifie ces notes du renommage, donc les cite"],
  ["tests/name.test.ts", "ce test : la liste blanche nomme les anciennes versions"],
  ["scripts/check-brand-name.mjs", "garde-fou N3 : son message nomme l'ancien nom à retirer"],
  ["tests/repository-url.test.ts", "interdit les adresses des anciens dépôts, donc les cite"],
  ["src-tauri/src/migrate.rs", "migration depuis Velin : anciens identifiants et dossiers"],
  // Récrit à chaque étape ; sa partie historique cite les étapes passées.
  ["HANDOVER.md", "document de suivi, réécrit à chaque étape"],
]);

/**
 * Ailleurs, une ligne peut citer l'ancien nom seulement si elle en parle comme d'un
 * ancien nom (mention historique, identifiant de la migration, paquet à désinstaller).
 */
const HISTORICAL_LINE =
  /formerly|anciennement|ancien|former|previous|migration|io\.github\.esyrisx\.velin|`velin`/iu;

/**
 * Un document peut aussi garder une section historique entière entre deux
 * commentaires `<!-- ancien-nom:début … -->` et `<!-- ancien-nom:fin -->`.
 */
const SECTION_START = "<!-- ancien-nom:début";
const SECTION_END = "<!-- ancien-nom:fin -->";

const BINARY = /\.(png|ico|icns|woff2?|ttf)$/u;

describe("N1 : nom Celvrite", () => {
  it("plus aucune occurrence de l'ancien nom, hors exceptions justifiées", () => {
    const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" })
      .split("\n")
      .filter((f) => f !== "" && !BINARY.test(f) && !WHOLE_FILES.has(f));
    const found: string[] = [];
    for (const f of files) {
      let historical = false;
      read(f)
        .split("\n")
        .forEach((line, i) => {
          if (line.startsWith(SECTION_START)) historical = true;
          if (line.startsWith(SECTION_END)) historical = false;
          if (!historical && OLD_NAME.test(line) && !HISTORICAL_LINE.test(line)) {
            found.push(`${f}:${i + 1}: ${line.trim().slice(0, 100)}`);
          }
        });
    }
    expect(found).toEqual([]);
  });

  it("chaque exception existe encore (sinon la retirer de la liste)", () => {
    const tracked = new Set(
      execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n"),
    );
    for (const f of WHOLE_FILES.keys()) expect(tracked.has(f), f).toBe(true);
  });

  it("nom, identifiant, paquet, crate, fenêtre, association, journal, réglages", () => {
    const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
      productName: string;
      identifier: string;
      app: { windows: { title: string }[] };
      bundle: { fileAssociations: { name: string }[] };
    };
    expect(conf.productName).toBe("Celvrite");
    expect(conf.identifier).toBe("io.github.esyrisx.celvrite");
    expect(conf.app.windows[0]?.title).toBe("Celvrite");
    // V1 (0.4.0) : association des fichiers .pmd (Portable Markdown), au nom de Celvrite.
    expect(conf.bundle.fileAssociations.map((a) => a.name)).toEqual([
      "Celvrite.Markdown",
      "Celvrite.PortableMarkdown",
    ]);
    expect((JSON.parse(read("package.json")) as { name: string }).name).toBe("celvrite");
    const cargo = read("src-tauri", "Cargo.toml");
    expect(cargo).toMatch(/^name = "celvrite"$/mu);
    expect(cargo).toMatch(/^name = "celvrite_lib"$/mu);
    expect(read("src-tauri", "src", "main.rs")).toContain("celvrite_lib::run()");
    expect(read("src-tauri", "src", "lib.rs")).toContain('file_name: Some("celvrite".into())');
    expect(read("src", "settings", "index.ts")).toContain('SETTINGS_KEY = "celvrite.settings"');
    expect(read("src-tauri", "src", "fs_ops.rs")).toContain('suffix(".celvrite-tmp")');
    expect(read("index.html")).toContain("<title>Celvrite</title>");
  });
});
