#!/usr/bin/env node
/**
 * C4 (0.4.0) : fichiers de référence de la modification des fichiers PMD
 * (`tests/fixtures/pmd-edit/`, voir son README.md).
 *
 *   node scripts/pmd-edit-fixtures.mjs
 *     Écrit les fichiers fabriqués ici : pièges (`pieges/`) et SVG piégés
 *     (`svg-pieges.pmd`), à partir d'un export de Celvrite 0.3.0
 *     (`tests/fixtures/pmd/06-front-matter.pmd`). Déterministe : le test
 *     `tests/pmd-edit-fixtures.test.ts` vérifie que les fichiers versionnés sont ceux
 *     que donne ce script.
 *
 *   PMD_BIN=… node scripts/pmd-edit-fixtures.mjs --outils <dossier de la spécification>
 *     En plus, une seule fois : copie les exemples de la spécification (`samples/`,
 *     commit aad68c6), produit les fichiers de `pmd compile` (corpus de Celvrite) et
 *     de `pmd record` (outil d2d8b89). Ces fichiers sont versionnés avec leur
 *     provenance : les tests ne dépendent pas de l'outil.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = join(ROOT, "tests", "fixtures", "pmd-edit");
const BASE = join(ROOT, "tests", "fixtures", "pmd", "06-front-matter.pmd");

/** Hôte visé par les SVG piégés : celui de la vérification dans Chrome (ARCHITECTURE.md). */
const HOST = "http://127.0.0.1:47811";

/** Images SVG malveillantes de C3, une par attaque. */
const SVG_TRAPS = [
  [
    "script",
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><script>fetch("${HOST}/script")</script><rect width="40" height="20" fill="#c00"/></svg>`,
  ],
  [
    "onload",
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" onload="fetch('${HOST}/onload')"><rect width="40" height="20" fill="#0c0" onclick="fetch('${HOST}/onclick')"/></svg>`,
  ],
  [
    "foreign",
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><foreignObject width="40" height="20"><iframe xmlns="http://www.w3.org/1999/xhtml" src="${HOST}/iframe"></iframe></foreignObject></svg>`,
  ],
  [
    "external",
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="40" height="20"><style>@import url("${HOST}/import.css");</style><image href="${HOST}/image.png" width="10" height="10"/><image xlink:href="https://example.org/x.png" width="10" height="10"/><image href="file:///etc/passwd" width="10" height="10"/><a href="${HOST}/link"><rect width="40" height="20" fill="#00c"/></a></svg>`,
  ],
];

/**
 * V1 (0.4.0) : autres vecteurs, pour le nettoyage des SVG imbriqués côté Rust
 * (`pmd_svg.rs`) : animations qui réécrivent une adresse, `javascript:`, `url()`
 * externe dans `style`, script en CDATA ou préfixé, `use` externe, SVG imbriqué en
 * `data:`, DTD avec entités.
 */
const NESTED = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><script>fetch("${HOST}/nested")</script></svg>`,
).toString("base64");
const SVG_TRAPS_2 = [
  [
    "animate",
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="40" height="20"><a xlink:href="javascript:fetch('${HOST}/js')"><rect width="40" height="20" fill="#c0c"><set attributeName="fill" to="url(${HOST}/set)"/><animate attributeName="href" values="javascript:fetch('${HOST}/anim')"/></rect></a></svg>`,
  ],
  [
    "style",
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" style="fill:#0cc;background:url(${HOST}/style.png)"/><rect width="10" height="10" style="fill:#c00"/></svg>`,
  ],
  [
    "cdata",
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" width="40" height="20"><script><![CDATA[fetch("${HOST}/cdata")]]></script><svg:script>fetch("${HOST}/prefixed")</svg:script><use href="${HOST}/use.svg#a"/><image href="data:image/svg+xml;base64,${NESTED}" width="4" height="4"/><rect width="40" height="20" fill="#cc0"/></svg>`,
  ],
  [
    "dtd",
    `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;">]><svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><text y="15">&b;</text><script>fetch("${HOST}/dtd")</script></svg>`,
  ],
];

/** Le fichier `base` avec des images SVG piégées : une image dans le corps, un asset `utf8` chacune. */
function withSvgTraps(base, traps) {
  const body = `\n${traps.map(([k]) => `![piège ${k}](asset:svg-${k})`).join("\n\n")}\n`;
  const assets = traps
    .map(([k, svg]) => `%PMD:asset svg-${k} image/svg+xml utf8\n${svg}\n`)
    .join("");
  return beforeEnd(withBodyEnd(base, body), assets);
}

/** Le fichier `base` avec `text` ajouté à la fin de son corps (avant `%PMD:style`). */
function withBodyEnd(base, text) {
  const at = base.indexOf("%PMD:style\n");
  return base.slice(0, at) + text + base.slice(at);
}

/** Le fichier `base` avec `text` ajouté juste avant `%PMD:end`. */
function beforeEnd(base, text) {
  const at = base.indexOf("%PMD:end\n");
  return base.slice(0, at) + text + base.slice(at);
}

/** Le fichier `base` avec un autre corps. */
function withBody(base, body) {
  const start = base.indexOf("\n%PMD:body\n") + "\n%PMD:body\n".length;
  const end = base.indexOf("%PMD:style\n");
  return base.slice(0, start) + body + base.slice(end);
}

/**
 * Fichiers fabriqués : chemin relatif à `OUT`, puis contenu (texte, ou octets pour un
 * fichier qui n'est pas de l'UTF-8). `base` : un export de Celvrite (polices intégrées,
 * mise en page possible).
 */
export function buildFixtures(base) {
  const svgBody = `\n${SVG_TRAPS.map(([k]) => `![piège ${k}](asset:svg-${k})`).join("\n\n")}\n`;
  const svgAssets = SVG_TRAPS.map(
    ([k, svg]) => `%PMD:asset svg-${k} image/svg+xml utf8\n${svg}\n`,
  ).join("");
  const minimal = "%PMD-0.1\n%PMD:meta\ntitle: T\n%PMD:body\nTexte.\n%PMD:end\n";
  /** @type {Array<[string, string | Uint8Array]>} */
  const files = [
    ["svg-pieges.pmd", beforeEnd(withBodyEnd(base, svgBody), svgAssets)],
    ["svg-pieges-2.pmd", withSvgTraps(base, SVG_TRAPS_2)],
    // Section 3.3 de l'étude : découpe.
    ["pieges/corps-vide.pmd", withBody(base, "")],
    ["pieges/corps-ligne-vide.pmd", withBody(base, "\n")],
    [
      "pieges/echappements.pmd",
      withBody(
        base,
        "# Échappements\n\n\\%PMD:end est du texte.\n\n```\n\\%PMD:end\n\\\\%PMD:style\n```\n\n%PMD-0.1 en tête de ligne n'est pas un marqueur.\n",
      ),
    ],
    [
      "pieges/meta-vide.pmd",
      base.replace(/^%PMD:meta\n[\s\S]*?%PMD:body\n/mu, "%PMD:meta\n%PMD:body\n"),
    ],
    [
      "pieges/asset-utf8-markdown.pmd",
      beforeEnd(
        base,
        "%PMD:asset notes text/markdown utf8\n# Pas un titre du corps\n\n- ni une liste\n",
      ),
    ],
    ["pieges/signature.pmd", beforeEnd(base, "%PMD:signature ed25519 essai\nc2lnbmF0dXJl\n")],
    // Section 5 de l'étude : refus à l'ouverture.
    ["pieges/bom.pmd", `\u{feff}${minimal}`],
    ["pieges/crlf.pmd", minimal.replaceAll("\n", "\r\n")],
    ["pieges/cr-isole.pmd", minimal.replace("Texte.", "Te\rxte.")],
    [
      "pieges/non-utf8.pmd",
      new Uint8Array([
        ...Buffer.from("%PMD-0.1\n%PMD:meta\n%PMD:body\nCaf"),
        0xe9,
        ...Buffer.from("\n%PMD:end\n"),
      ]),
    ],
    ["pieges/sans-end.pmd", minimal.replace("%PMD:end\n", "")],
    ["pieges/apres-end.pmd", `${minimal}reste\n`],
    ["pieges/version-1.0.pmd", minimal.replace("%PMD-0.1", "%PMD-1.0")],
    ["pieges/pagemaker.pmd", new Uint8Array([0x00, 0x00, 0x99, 0x10, 0x00, 0x00, 0x00, 0x00])],
  ];
  return files;
}

function writeGenerated() {
  const base = readFileSync(BASE, "utf8");
  for (const [path, content] of buildFixtures(base)) {
    mkdirSync(dirname(join(OUT, path)), { recursive: true });
    writeFileSync(join(OUT, path), content);
  }
}

/** Corpus de Celvrite compilé par `pmd compile` (une sélection variée). */
const COMPILED = [
  "02-lists",
  "03-blocks",
  "04-alternative-syntax",
  "09-edge-cases",
  "14-code",
  "16-tables",
];

function writeFromTools(specDir) {
  const pmd = process.env.PMD_BIN ?? "pmd";
  const samples = join(specDir, "samples");
  mkdirSync(join(OUT, "spec", "invalid"), { recursive: true });
  for (const f of readdirSync(samples).filter((f) => f.endsWith(".pmd") || f === "OFL.txt")) {
    copyFileSync(join(samples, f), join(OUT, "spec", f));
  }
  for (const f of readdirSync(join(samples, "invalid"))) {
    copyFileSync(join(samples, "invalid", f), join(OUT, "spec", "invalid", f));
  }
  copyFileSync(join(specDir, "LICENSE"), join(OUT, "spec", "LICENSE"));
  mkdirSync(join(OUT, "compile"), { recursive: true });
  for (const name of COMPILED) {
    execFileSync(pmd, [
      "compile",
      join(ROOT, "tests", "fixtures", `${name}.md`),
      join(OUT, "compile", `${name}.pmd`),
    ]);
  }
  mkdirSync(join(OUT, "layout"), { recursive: true });
  execFileSync(pmd, ["record", join(samples, "form.pmd"), join(OUT, "layout", "form-record.pmd")]);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeGenerated();
  const at = process.argv.indexOf("--outils");
  if (at !== -1) {
    const specDir = process.argv[at + 1];
    if (specDir === undefined) throw new Error("--outils <dossier de la spécification>");
    writeFromTools(specDir);
  }
  console.log(`Fichiers écrits dans ${OUT}`);
}
