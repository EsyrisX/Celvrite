// @vitest-environment jsdom
/**
 * P1 (0.5.0, décision D6) : une image SVG que `pmd-layout` ne dessine pas (texte,
 * dégradé, motif, et tout ce que `drawing.rs` refuse à d2d8b89) est remplacée par son
 * texte alternatif, avec une perte annoncée. Défaut de la 0.3.0 : l'export PMD la
 * gardait sans rien dire, `pmd check` l'acceptait, mais `pmd pdf` la refusait.
 *
 * Les verdicts de `svgDrawable` sont comparés à ceux de l'outil `pmd` (même commit
 * que l'application) sur chaque cas : sautés si `pmd` est absent, obligatoires avec
 * PMD_REQUIRED=1 (CI).
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { producePmd } from "../src/export/pmd-writer";
import { svgDrawable } from "../src/export/svg-drawable";
import type { ExportSource } from "../src/export/types";
import { fixtureServices, pmdTool } from "./helpers/pmd";

const tool = pmdTool();
const required = process.env.PMD_REQUIRED === "1";
const dir = mkdtempSync(join(tmpdir(), "celvrite-svg-"));
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

const svg = (inside: string, root = 'width="40" height="20" viewBox="0 0 40 20"'): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${inside}</svg>`;
const rect = (attrs = ""): string => `<rect width="10" height="5" ${attrs}/>`;

/** Cas refusés par `pmd-layout` (drawing.rs à d2d8b89). */
const REFUSED: Record<string, string> = {
  texte: svg('<text x="1" y="10">Légende</text>'),
  dégradé: svg(
    '<defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>' +
      rect('fill="url(#g)"'),
  ),
  "dégradé du trait": svg(rect('fill="none" stroke="url(#g)"')),
  motif: svg(
    '<defs><pattern id="p" width="2" height="2"><rect width="1" height="1"/></pattern></defs>' +
      rect('style="fill: url(#p)"'),
  ),
  image: svg('<image href="data:image/png;base64,AAAA" width="4" height="4"/>'),
  use: svg('<use href="#a"/>'),
  style: svg("<style>rect { fill: red }</style>" + rect()),
  foreignObject: svg('<foreignObject width="10" height="10"></foreignObject>'),
  "svg imbriqué": svg('<svg viewBox="0 0 1 1"/>'),
  "couleur nommée inconnue": svg(rect('fill="rebeccapurple"')),
  "couleur hsl": svg(rect('fill="hsl(0, 100%, 50%)"')),
  "clip-path": svg(rect('clip-path="url(#c)"')),
  filtre: svg(rect('style="filter: blur(2px)"')),
  masque: svg(rect('mask="url(#m)"')),
  marqueur: svg('<path d="M0 0 L5 5" stroke="black" marker-end="url(#m)"/>'),
  "opacité d'un groupe": svg('<g opacity="0.5">' + rect() + "</g>"),
  "opacité d'une forme remplie et tracée": svg(rect('stroke="red" opacity="0.5"')),
  "unité em": svg('<rect width="1em" height="1"/>'),
  "trait en em": svg(rect('stroke="red" stroke-width="1em"')),
  preserveAspectRatio: svg(rect(), 'viewBox="0 0 40 20" preserveAspectRatio="xMinYMin"'),
  "sans taille": svg(rect(), ""),
  "pas du XML": "<svg><rect></svg>",
  "racine autre": '<html xmlns="http://www.w3.org/1999/xhtml"/>',
  "chemin illisible": svg('<path d="L 1 1"/>'),
  "transformation illisible": svg(rect('transform="spin(1)"')),
  "opacité illisible": svg(rect('opacity="moitié"')),
  "rx auto": svg(rect('rx="auto"')),
  "pourcentage de rayon": svg('<circle r="10%"/>'),
  "points impairs": svg('<polyline points="0 0 1"/>'),
  "DTD interne": '<!DOCTYPE svg [<!ENTITY a "b">]>' + svg(rect()),
};

/** Cas dessinés par `pmd-layout` : l'image est gardée. */
const DRAWN: Record<string, string> = {
  "paysage de la démo": readFileSync(
    join(__dirname, "..", "docs", "images", "landscape.svg"),
    "utf8",
  ),
  formes: svg(
    rect('fill="#abc"') +
      '<circle cx="5" cy="5" r="3" fill="rgb(10, 20, 30)"/>' +
      '<ellipse cx="5" cy="5" rx="3" ry="2" fill="navy"/>' +
      '<line x1="0" y1="0" x2="5" y2="5" stroke="black"/>' +
      '<polyline points="0,0 1,1 2,0" stroke="teal" fill="none"/>' +
      '<polygon points="0 0 1 1 2 0" fill="currentColor"/>',
  ),
  chemin: svg(
    '<path d="M1 1 h5 v5 H1 Z m2 2 l1 1 c1 1 2 2 3 3 s1 1 2 2 q1 1 2 2 t1 1 a2 2 0 0 1 3 3 z" ' +
      'fill="none" stroke="#000" stroke-width="0.5" stroke-dasharray="1 2" ' +
      'stroke-linecap="round" stroke-linejoin="bevel"/>',
  ),
  "groupe et transformations": svg(
    '<g transform="translate(2 3) rotate(10, 1, 1) scale(2) skewX(5)" fill="red">' +
      rect('style="fill-opacity: 50%; stroke: none"') +
      "</g>",
  ),
  "défini mais jamais utilisé": svg(
    '<defs><linearGradient id="g"/></defs><title>T</title><desc>D</desc>' +
      "<metadata>m</metadata>" +
      rect(),
  ),
  "texte masqué": svg('<text display="none">caché</text>' + rect()),
  "groupe masqué": svg('<g style="display: none"><text>caché</text></g>' + rect()),
  "pourcentages et unités": svg('<rect x="10%" y="1mm" width="50%" height="2pt"/>'),
  "taille sans viewBox": svg(rect(), 'width="40px" height="2cm"'),
  "opacité d'une forme seulement remplie": svg(rect('opacity="0.5"')),
  "aucune valeur refusée": svg(rect('clip-path="none" mix-blend-mode="normal"')),
  étirée: svg(rect(), 'viewBox="0 0 40 20" preserveAspectRatio="none"'),
  "commentaire et CDATA": svg("<!-- c --><![CDATA[x]]>" + rect()),
};

describe("P1 (0.5.0) : svgDrawable suit pmd-layout (drawing.rs, d2d8b89)", () => {
  for (const [name, text] of Object.entries(REFUSED)) {
    it(`refusé : ${name}`, () => {
      expect(svgDrawable(new TextEncoder().encode(text))).toBe(false);
    });
  }
  for (const [name, text] of Object.entries(DRAWN)) {
    it(`dessiné : ${name}`, () => {
      expect(svgDrawable(new TextEncoder().encode(text))).toBe(true);
    });
  }
  it("refusé : pas de l'UTF-8", () => {
    expect(svgDrawable(new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0xff, 0x3e]))).toBe(false);
  });
});

// --- Export PMD : image remplacée par son texte, perte annoncée -------------------

function exportWith(svgText: string): ReturnType<typeof producePmd> {
  const source: ExportSource = {
    markdown: "# Schéma\n\nAvant ![Le schéma](schema.svg) après.\n",
    name: "schema.md",
    docId: 1,
  };
  return producePmd(source, {
    ...fixtureServices(join(__dirname, "fixtures", "schema.md")),
    readImage: () =>
      Promise.resolve({ mime: "image/svg+xml", bytes: new TextEncoder().encode(svgText) }),
  });
}

describe("P1 (0.5.0) : export PMD d'une image SVG", () => {
  it("défaut reproduit : SVG avec du texte, remplacé par son texte alternatif, perte annoncée", async () => {
    const result = await exportWith(REFUSED.texte ?? "");
    expect(result.kind).toBe("file");
    if (result.kind !== "file") return;
    expect(result.losses.get("svgNotDrawn")).toBe(1);
    expect(result.content).not.toContain("%PMD:asset image-1");
    expect(result.content).toContain("Avant Le schéma après.");
  });

  it("SVG dessinable : gardé, aucune perte", async () => {
    const result = await exportWith(DRAWN.formes ?? "");
    if (result.kind !== "file") throw new Error(result.kind);
    expect(result.losses.size).toBe(0);
    expect(result.content).toContain("%PMD:asset image-1 image/svg+xml base64");
    expect(result.content).toContain("![Le schéma](asset:image-1)");
  });
});

// --- Comparaison avec l'outil pmd ---------------------------------------------------

/** demo.pmd de référence, avec `image-1` remplacée par `svgText`. */
function demoWith(svgText: string): string {
  const demo = readFileSync(join(__dirname, "fixtures", "pmd", "demo.pmd"), "utf8");
  const head = "%PMD:asset image-1 image/svg+xml base64\n";
  const at = demo.indexOf(head);
  const end = demo.indexOf("%PMD:end\n", at);
  const base64 = Buffer.from(svgText, "utf8")
    .toString("base64")
    .replace(/(.{76})/gu, "$1\n");
  return `${demo.slice(0, at)}${head}${base64.replace(/\n?$/u, "\n")}${demo.slice(end)}`;
}

/** Tous les cas, comparés à l'outil (liste faite hors du `describe` conditionnel). */
const CASES: [string, string][] = [...Object.entries(REFUSED), ...Object.entries(DRAWN)];

describe.skipIf(tool === null && !required)("P1 (0.5.0) : mêmes verdicts que pmd pdf", () => {
  it("outil pmd disponible", () => {
    expect(tool).not.toBeNull();
  });
  it.each(CASES)("même verdict : %s", (name, text) => {
    const file = join(dir, `${name.replace(/[^a-z]/giu, "_")}.pmd`);
    writeFileSync(file, demoWith(text));
    const check = spawnSync(tool ?? "pmd", ["check", file], { encoding: "utf8" });
    const pdf = spawnSync(tool ?? "pmd", ["pdf", file, `${file}.pdf`], { encoding: "utf8" });
    // Un cas que `pmd check` refuse déjà (taille, XML) n'est jamais écrit : seul
    // compte que svgDrawable ne garde pas une image que pmd pdf refuserait.
    const tooled = check.status === 0 && pdf.status === 0;
    expect(svgDrawable(new TextEncoder().encode(text)), `${check.stdout}${pdf.stderr}`).toBe(
      tooled,
    );
  });
});
