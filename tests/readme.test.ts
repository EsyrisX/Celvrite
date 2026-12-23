/**
 * D1 : README en anglais, captures sans métadonnées.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");
const readme = read("README.md");

/** Types des blocs d'un fichier PNG, dans l'ordre. */
function pngChunks(file: string): string[] {
  const data = readFileSync(file);
  expect(data.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const types: string[] = [];
  for (let i = 8; i < data.length;) {
    const length = data.readUInt32BE(i);
    types.push(data.subarray(i + 4, i + 8).toString("latin1"));
    i += 12 + length;
  }
  return types;
}

describe("D1 : README", () => {
  it("installateurs, avertissement SmartScreen, langue, licence", () => {
    for (const needle of [
      "Celvrite_<version>_x64-setup.exe",
      "Celvrite_<version>_x64_en-US.msi",
      "Celvrite_<version>_x64_fr-FR.msi",
      "#### Windows SmartScreen warning",
      "**More info**",
      "**Run anyway**",
      "SignPath Foundation",
      "## Interface language",
      "**Language**",
      "the next time Celvrite starts",
      "## Keyboard shortcuts",
      "## Files: encoding and line endings",
      "## Known limitations",
      "## Building from source",
      "assets/brand/TRADEMARKS.md",
      "THIRD-PARTY-NOTICES.md",
      "[MIT License](LICENSE)",
    ]) {
      expect(readme, needle).toContain(needle);
    }
    expect(readme).not.toMatch(/phase 1 sur 7/u);
  });

  it("chaque capture citée existe ; aucune capture inutilisée", () => {
    const cited = [...readme.matchAll(/\]\((assets\/screenshots\/[^)]+\.png)\)/gu)].map(
      (m) => m[1] ?? "",
    );
    expect(cited.length).toBeGreaterThanOrEqual(6);
    for (const file of cited) expect(existsSync(join(root, file)), file).toBe(true);
    const files = readdirSync(join(root, "assets", "screenshots")).map(
      (f) => `assets/screenshots/${f}`,
    );
    expect(files.sort()).toEqual([...new Set(cited)].sort());
  });

  it("captures : aucune métadonnée (seulement IHDR, IDAT, IEND)", () => {
    for (const file of readdirSync(join(root, "assets", "screenshots"))) {
      const chunks = pngChunks(join(root, "assets", "screenshots", file));
      expect(new Set(chunks), file).toEqual(new Set(["IHDR", "IDAT", "IEND"]));
    }
  });
});

describe("S5 (0.1.1), puis P3 (0.2.0) : logo du README selon le thème du visiteur", () => {
  const readme = readFileSync(join(root, "README.md"), "utf8");

  it("en tête, <picture> : logo-dark.svg en thème sombre, logo.svg en clair et en repli", () => {
    expect(
      readme.startsWith(
        [
          '<p align="center">',
          "  <picture>",
          '    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/logo-dark.svg">',
          '    <img src="assets/brand/logo.svg" alt="Celvrite" width="280">',
          "  </picture>",
          "</p>",
          "",
        ].join("\n"),
      ),
    ).toBe(true);
  });

  it("les deux variantes : mot en tracés, sombre (#111827) pour le clair, blanc pour le sombre", () => {
    const light = readFileSync(join(root, "assets", "brand", "logo.svg"), "utf8");
    const dark = readFileSync(join(root, "assets", "brand", "logo-dark.svg"), "utf8");
    for (const svg of [light, dark]) {
      expect(svg).not.toMatch(/<text|<script|href=|<image|<foreignObject/iu);
      expect(svg).toMatch(/fill="#3044EF"/u);
      expect(svg).toMatch(/fill="#3DE7AB"/u);
    }
    expect(light).toMatch(/fill="#111827"/u);
    expect(dark).toMatch(/fill="#FFFFFF"/iu);
  });

  it("aucune autre image du logo sans sa variante (pas d'<img> du logo hors <picture>)", () => {
    const logos = [...readme.matchAll(/(?:src|srcset)="assets\/brand\/(logo[^"]*\.svg)"/gu)].map(
      (m) => m[1],
    );
    expect(logos).toEqual(["logo-dark.svg", "logo.svg"]);
  });
});

describe("G4 (0.1.2) : désinstallation expliquée pour chaque système", () => {
  const readme = readFileSync(join(root, "README.md"), "utf8");
  const start = readme.indexOf("\n### Uninstalling\n");
  const part = readme.slice(start, readme.indexOf("\n## ", start));

  it("sous-section de l'installation, pour Windows, Linux et macOS", () => {
    expect(start).toBeGreaterThan(readme.indexOf("\n## Installation\n"));
    for (const text of [
      "**Windows**",
      "**Linux**",
      "**macOS**",
      "sudo apt remove celvrite",
      "AppImage",
    ]) {
      expect(part, text).toContain(text);
    }
  });

  it("H1 : noms de paquets .deb et .rpm = ceux que produit Tauri", () => {
    // Source : tauri-bundler 2.11.1 (utilisé par la CLI 2.13.1), linux/debian.rs
    // (`Package:`) et linux/rpm.rs (nom du paquet) : heck::AsKebabCase(productName).
    // Le nom du FICHIER .rpm garde, lui, productName tel quel (Celvrite-<v>-1.x86_64.rpm).
    const conf = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8")) as {
      productName: string;
    };
    const kebab = conf.productName
      .replace(/([a-z0-9])([A-Z])/gu, "$1-$2")
      .split(/[^A-Za-z0-9]+/u)
      .filter((w) => w !== "")
      .join("-")
      .toLowerCase();
    expect(kebab).toBe("celvrite");
    const cited = [...part.matchAll(/sudo (?:apt|dnf|zypper) remove (\S+?)`/gu)].map((m) => m[1]);
    expect(cited).toHaveLength(3);
    for (const name of cited) expect(name).toBe(kebab);
  });

  it("dossiers de données nommés d'après l'identifiant de l'application", () => {
    const conf = JSON.parse(readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8")) as {
      identifier: string;
    };
    expect(part).toContain(`\`${conf.identifier}\``);
    expect(readme).toContain("[Uninstalling](#uninstalling)");
  });
});
