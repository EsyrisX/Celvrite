// C4 (0.4.0) : les fichiers fabriqués de tests/fixtures/pmd-edit/ sont ceux que donne
// scripts/pmd-edit-fixtures.mjs (pas de modification à la main qui s'écarterait du
// script). Les fichiers copiés de la spécification ou produits par `pmd` ne sont pas
// refaits ici : ils ont leur provenance dans tests/fixtures/pmd-edit/README.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildFixtures, OUT } from "../scripts/pmd-edit-fixtures.mjs";

const base = readFileSync(join(process.cwd(), "tests/fixtures/pmd/06-front-matter.pmd"), "utf8");

describe("fichiers de référence fabriqués (C4, 0.4.0)", () => {
  const files = buildFixtures(base);

  it("couvrent les pièges de la section 3.3 de l'étude et les SVG piégés", () => {
    expect(files.length).toBe(15);
    expect(files.map(([path]) => path)).toContain("svg-pieges.pmd");
  });

  it.each(files.map(([path, content]) => ({ path, content })))(
    "$path : identique à la version du dépôt",
    ({ path, content }) => {
      const want =
        typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(content);
      expect(readFileSync(join(OUT, path)).equals(want)).toBe(true);
    },
  );
});
