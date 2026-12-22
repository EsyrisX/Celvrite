/**
 * Règle de CLAUDE.md, étendue en phase 5 : rien en dehors de `src/editor/`
 * n'importe CodeMirror, Milkdown, KaTeX, Mermaid, le surligneur (lowlight, highlight.js)
 * ni l'analyseur Markdown (micromark, mdast, remark). Imports statiques et
 * dynamiques compris.
 *
 * 6.12 : seconde zone, `src/export/` (rendu de l'export HTML et PDF) : KaTeX, remark,
 * mdast / hast, unified et le surligneur y sont permis, jamais CodeMirror ni Milkdown.
 * Ses modules de rendu ne sont chargés que par `import()` (test ci-dessous, et
 * `check-bundle` pour le paquet produit).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "src");
const EDITOR_ONLY =
  /^(@codemirror\/|@lezer\/|@milkdown\/|katex|lowlight|highlight\.js|micromark|mdast-|hast-|remark-|unified|mermaid|@mermaid-js\/)/;
/** Ce que `src/export/` ne peut jamais importer (les éditeurs). */
const NEVER_IN_EXPORT = /^(@codemirror\/|@lezer\/|@milkdown\/)/;
/** Modules de `src/export/` qui peuvent être importés statiquement d'ailleurs. */
const EXPORT_LIGHT = new Set(["formats", "types", "print-frame"]);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : name.endsWith(".ts") ? [path] : [];
  });
}

function imports(source: string): string[] {
  const found: string[] = [];
  for (const match of source.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
    if (match[1]) found.push(match[1]);
  }
  return found;
}

describe("frontières des imports", () => {
  const all = files(SRC);

  it("trouve des fichiers des deux côtés", () => {
    expect(all.some((f) => f.includes(join("src", "editor")))).toBe(true);
    expect(all.some((f) => !f.includes(join("src", "editor")))).toBe(true);
  });

  it("hors de src/editor/ : ni CodeMirror, ni Milkdown, ni KaTeX, ni surligneur", () => {
    const offenders = all
      .filter((file) => !relative(SRC, file).startsWith("editor"))
      .filter((file) => !relative(SRC, file).startsWith("export"))
      .flatMap((file) =>
        imports(readFileSync(file, "utf8"))
          .filter((spec) => EDITOR_ONLY.test(spec))
          .map((spec) => `${relative(SRC, file)} : ${spec}`),
      );
    expect(offenders).toEqual([]);
  });

  it("6.12 : src/export/ n'importe ni CodeMirror ni Milkdown (ni un module qui les importe)", () => {
    const offenders = all
      .filter((file) => relative(SRC, file).startsWith("export"))
      .flatMap((file) =>
        imports(readFileSync(file, "utf8"))
          .filter(
            (spec) =>
              NEVER_IN_EXPORT.test(spec) ||
              /editor\/(?:rich|raw)(?:-[a-z-]+)?$/.test(spec) ||
              spec.endsWith("editor/types"),
          )
          .map((spec) => `${relative(SRC, file)} : ${spec}`),
      );
    expect(offenders).toEqual([]);
  });

  it("6.12 : le rendu de l'export n'est importé statiquement que par src/export/", () => {
    for (const file of all.filter((f) => !relative(SRC, f).startsWith("export"))) {
      const source = readFileSync(file, "utf8");
      const statics = [
        ...source.matchAll(/^import\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm),
      ].map((m) => m[1] ?? "");
      const heavy = statics.filter((spec) => {
        const match = /export\/([a-z-]+)$/.exec(spec);
        return match?.[1] !== undefined && !EXPORT_LIGHT.has(match[1]);
      });
      expect(heavy, relative(SRC, file)).toEqual([]);
    }
  });

  it("Mermaid : importé seulement par mermaid-render.ts, lui-même chargé par import()", () => {
    for (const file of all) {
      const name = relative(SRC, file);
      const source = readFileSync(file, "utf8");
      const statics = [
        ...source.matchAll(/^import\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm),
      ].map((m) => m[1] ?? "");
      if (name !== join("editor", "mermaid-render.ts")) {
        expect(
          statics.filter((spec) => /^(mermaid|@mermaid-js\/)/.test(spec)),
          name,
        ).toEqual([]);
      }
      expect(
        statics.filter((spec) => spec.endsWith("mermaid-render")),
        name,
      ).toEqual([]);
    }
  });

  it("KaTeX et les grammaires ne sont importés que dynamiquement", () => {
    for (const file of all) {
      const source = readFileSync(file, "utf8");
      const staticImports = [
        ...source.matchAll(/^import\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm),
      ]
        .map((m) => m[1] ?? "")
        .filter((spec) => /^(katex|highlight\.js\/lib\/languages)/.test(spec));
      expect(staticImports, relative(SRC, file)).toEqual([]);
    }
  });
});
