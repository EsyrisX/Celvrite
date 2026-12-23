/**
 * D5 : nom et logo réservés. LICENSE (MIT) reste celui du code ; le pack d'identité
 * est décrit à part (assets/brand/TRADEMARKS.md), mentionné par le README.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (...p: string[]): string =>
  readFileSync(join(import.meta.dirname, "..", ...p), "utf8");

describe("D5 : nom et logo réservés", () => {
  it("LICENSE reste la licence MIT d'EsyrisX", () => {
    const license = read("LICENSE");
    expect(license).toMatch(/^MIT License\n\nCopyright \(c\) 2026 EsyrisX\n/u);
  });

  it("TRADEMARKS.md réserve le nom et chaque fichier du pack", () => {
    const text = read("assets", "brand", "TRADEMARKS.md");
    expect(text.replace(/\s+/gu, " ")).toContain("not licensed under the MIT License");
    for (const file of [
      "icon.svg",
      "logo.svg",
      "logo-dark.svg",
      "favicon.svg",
      "favicon.ico",
      "icon-1024.png",
      "icon.ico",
      "icon.icns",
    ]) {
      expect(text, file).toContain(`\`${file}\``);
    }
    expect(text).toContain("src-tauri/icons/");
  });
});
