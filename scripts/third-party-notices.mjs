#!/usr/bin/env node
/**
 * D4 : génère THIRD-PARTY-NOTICES.md (licences des composants livrés avec Celvrite).
 *
 *   pnpm notices
 *
 * Sources, toutes locales (aucun accès réseau) :
 * - JavaScript : `pnpm licenses list --prod --json` (dépendances de production, celles
 *   qui finissent dans l'application), puis les fichiers LICENSE / NOTICE /
 *   THIRD_PARTY_NOTICES de chaque paquet (Mermaid y cite d3-sankey, d3-array... sous
 *   BSD-3-Clause et ISC).
 * - Polices de KaTeX : SIL Open Font License 1.1 (copyright lu dans les métadonnées
 *   des polices, `scripts/licenses/OFL-1.1.txt` pour le texte).
 * - Rust : `cargo metadata --locked` pour chaque système publié (Windows, Linux,
 *   macOS), dépendances normales seulement (ni dev ni build : elles ne sont pas
 *   livrées), puis les fichiers de licence de chaque crate. Une crate publiée sans
 *   fichier de licence reçoit le texte de référence de sa licence (MIT ou BSD avec ses
 *   auteurs, Apache-2.0 ou MPL-2.0 depuis `scripts/licenses/`).
 *
 * Sortie déterministe (triée, sans date) : relancer après tout changement de
 * dépendances, puis relire le diff.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LICENSES = join(ROOT, "scripts", "licenses");
const OUT = join(ROOT, "THIRD-PARTY-NOTICES.md");

/** Systèmes pour lesquels Celvrite est publié (les crates propres à Android, iOS... sont exclues). */
const TARGETS = [
  "x86_64-pc-windows-msvc",
  "x86_64-unknown-linux-gnu",
  "aarch64-apple-darwin",
  "x86_64-apple-darwin",
];

const LICENSE_FILE = /^(?:licen[cs]e|copying|notice|unlicense|third[-_]party[-_]notices)/iu;

/** Textes des fichiers de licence d'un dossier de paquet, triés par nom de fichier. */
function licenseTexts(dir) {
  return readdirSync(dir)
    .filter((f) => LICENSE_FILE.test(f) && statSync(join(dir, f)).isFile())
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8").replace(/\r\n?/gu, "\n").trim());
}

const reference = (name) =>
  readFileSync(join(LICENSES, name), "utf8").replace(/\r\n?/gu, "\n").trim();

const mitText = (holders) => `MIT License

Copyright (c) ${holders}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const bsd3Text = (holders) => `BSD 3-Clause License

Copyright (c) ${holders}
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`;

/** Texte de référence pour une crate publiée sans fichier de licence. */
function fallbackText(expression, authors) {
  const ids = expression.split(/\s+(?:OR|AND)\s+|\s*\/\s*/u).map((s) => s.trim());
  const holders =
    authors.length > 0
      ? authors.map((a) => a.replace(/\s*<[^>]*>/gu, "")).join(", ")
      : "the authors";
  const note = `(No license file in the published package; reference text of the ${expression} license.)`;
  if (ids.includes("MIT")) return `${note}\n\n${mitText(holders)}`;
  if (ids.includes("Apache-2.0")) return `${note}\n\n${reference("Apache-2.0.txt")}`;
  if (ids.includes("BSD-3-Clause")) return `${note}\n\n${bsd3Text(holders)}`;
  if (ids.includes("MPL-2.0")) return `${note}\n\n${reference("MPL-2.0.txt")}`;
  throw new Error(`licence sans texte de référence : ${expression}`);
}

/** Bloc de texte sans risque de collision avec les ``` d'un texte de licence. */
const fence = (body) => `\`\`\`\`text\n${body}\n\`\`\`\``;

// --- JavaScript ---------------------------------------------------------------------

function javascriptPackages() {
  const raw = execFileSync("pnpm", ["licenses", "list", "--prod", "--json"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const byLicense = JSON.parse(raw);
  const out = [];
  for (const [license, list] of Object.entries(byLicense)) {
    for (const pkg of list) {
      pkg.versions.forEach((version, i) => {
        const dir = pkg.paths[i] ?? pkg.paths[0];
        const texts = licenseTexts(dir);
        if (texts.length === 0) throw new Error(`aucun fichier de licence : ${pkg.name}`);
        out.push({ name: pkg.name, version, license, texts });
      });
    }
  }
  return out.sort(
    (a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version),
  );
}

// --- Rust ---------------------------------------------------------------------------

/**
 * Dossier où chercher les licences d'une crate. C1 (0.4.0) : une crate d'un dépôt git
 * (`pmd-parser`, `pmd-layout`, `pmd-style` de `pmd-rs`) n'a souvent pas de fichier de
 * licence dans son propre dossier, mais à la racine de son espace de travail : on
 * remonte alors jusqu'au premier dossier qui en a un (au plus trois niveaux).
 */
function crateDir(p) {
  let dir = dirname(p.manifest_path);
  if (!String(p.source ?? "").startsWith("git+")) return dir;
  for (let up = 0; up < 3 && licenseTexts(dir).length === 0; up += 1) dir = dirname(dir);
  return licenseTexts(dir).length > 0 ? dir : dirname(p.manifest_path);
}

function rustCrates() {
  const found = new Map();
  for (const target of TARGETS) {
    const raw = execFileSync(
      "cargo",
      ["metadata", "--format-version", "1", "--locked", "--filter-platform", target],
      { cwd: join(ROOT, "src-tauri"), encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
    );
    const meta = JSON.parse(raw);
    const packages = new Map(meta.packages.map((p) => [p.id, p]));
    const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
    const root = meta.resolve.root;
    const stack = [root];
    const seen = new Set();
    while (stack.length > 0) {
      const id = stack.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      for (const dep of nodes.get(id).deps) {
        // Dépendances normales seulement (`kind` nul) : ni dev ni build.
        if (dep.dep_kinds.some((k) => k.kind === null)) stack.push(dep.pkg);
      }
    }
    seen.delete(root);
    for (const id of seen) {
      const p = packages.get(id);
      const key = `${p.name}@${p.version}`;
      if (found.has(key)) continue;
      const texts = licenseTexts(crateDir(p));
      const license = p.license ?? "(see license file)";
      found.set(key, {
        name: p.name,
        version: p.version,
        license,
        texts: texts.length > 0 ? texts : [fallbackText(license, p.authors)],
      });
    }
  }
  return [...found.values()].sort(
    (a, b) => a.name.localeCompare(b.name, "en") || a.version.localeCompare(b.version),
  );
}

// --- Rendu --------------------------------------------------------------------------

/** Clé de déduplication : même texte aux espaces près. */
const textKey = (text) => text.replace(/\s+/gu, " ").trim();

/**
 * Une liste des paquets (nom, version, licence, renvoi aux textes), puis chaque texte
 * une seule fois avec les paquets qui l'utilisent : le texte d'Apache-2.0, par
 * exemple, n'est reproduit qu'une fois pour des dizaines de crates.
 */
function section(title, prefix, list) {
  const texts = new Map();
  const refs = list.map((item) =>
    item.texts.map((text) => {
      const key = textKey(text);
      let entry = texts.get(key);
      if (!entry) {
        entry = { id: `${prefix}${String(texts.size + 1)}`, text, users: [] };
        texts.set(key, entry);
      }
      entry.users.push(`${item.name} ${item.version}`);
      return entry.id;
    }),
  );
  const lines = [`## ${title}`, "", `${String(list.length)} packages.`, ""];
  lines.push("| Package | Version | License | Texts |", "| --- | --- | --- | --- |");
  list.forEach((item, i) => {
    const license = item.license.replaceAll("|", "\\|");
    lines.push(`| ${item.name} | ${item.version} | ${license} | ${refs[i].join(", ")} |`);
  });
  lines.push("");
  for (const entry of texts.values()) {
    lines.push(
      `### ${entry.id}`,
      "",
      `Used by: ${entry.users.join(", ")}.`,
      "",
      fence(entry.text),
      "",
    );
  }
  return lines.join("\n");
}

const KATEX_FONTS = `## KaTeX fonts

The fonts of KaTeX (KaTeX_AMS, KaTeX_Caligraphic, KaTeX_Fraktur, KaTeX_Main,
KaTeX_Math, KaTeX_SansSerif, KaTeX_Script, KaTeX_Size1 to KaTeX_Size4,
KaTeX_Typewriter), shipped with Celvrite and embedded in exported HTML pages that
contain formulas, are licensed under the SIL Open Font License, Version 1.1:

${fence(`Copyright (c) 2009-2010, Design Science, Inc. (<www.mathjax.org>)
Copyright (c) 2014-2018 Khan Academy (<www.khanacademy.org>),
with Reserved Font Names KaTeX_AMS, KaTeX_Caligraphic, KaTeX_Fraktur, KaTeX_Main,
KaTeX_Math, KaTeX_SansSerif, KaTeX_Script, KaTeX_Size1, KaTeX_Size2, KaTeX_Size3,
KaTeX_Size4 and KaTeX_Typewriter.

This Font Software is licensed under the SIL Open Font License, Version 1.1.

${reference("OFL-1.1.txt")}`)}
`;

// P1 (0.3.0) : sous-ensembles de Noto Serif et Noto Sans Mono, préparés par
// scripts/subset-pmd-fonts.mjs, intégrés aux fichiers PMD exportés. Le texte de la
// licence est celui de la publication de Noto (copie dans src/export/fonts/OFL.txt).
const NOTO_FONTS = `## Noto fonts

Subsets of Noto Serif (regular, italic, bold, bold italic) and Noto Sans Mono
(regular), version 2.015, shipped with Celvrite and embedded in exported PMD files
(see \`src/export/fonts/README.md\`), are licensed under the SIL Open Font License,
Version 1.1:

${fence(readFileSync(join(ROOT, "src", "export", "fonts", "OFL.txt"), "utf8").trimEnd())}
`;

// C1 (0.4.0) : données intégrées à `pmd-parser` (lecture et vérification des fichiers
// PMD), signalées par le README de `pmd-rs` (« Licence ») en plus de sa licence MIT.
const PMD_DATA = `## Data in pmd-parser

\`pmd-parser\` (part of \`pmd-rs\`, MIT License, listed below), used by Celvrite to
read, check and lay out PMD files, holds two data tables:

- The names of characters of the HTML Standard (\`crates/pmd-parser/src/entities.txt\`).
  The standard is © WHATWG (Apple, Google, Mozilla, Microsoft), licensed under the
  Creative Commons Attribution 4.0 International License:
  <https://creativecommons.org/licenses/by/4.0/>. Source:
  <https://html.spec.whatwg.org/multipage/named-characters.html>.
- A table of the characters that Unicode 16.0.0 puts in its general categories of
  punctuation and of symbols (\`crates/pmd-parser/src/unicode.rs\`), from the Unicode
  Character Database, © Unicode, Inc., licensed under the Unicode License v3:

${fence(reference("Unicode-3.0.txt"))}
`;

const js = javascriptPackages();
const rust = rustCrates();
const document = [
  "# Third-party notices",
  "",
  "Celvrite is released under the MIT License (see `LICENSE`). The name and logo of",
  "Celvrite are not covered by that license (see `assets/brand/TRADEMARKS.md`).",
  "",
  "Celvrite includes the following third-party software. Their licenses and notices",
  "are reproduced below, grouped when several packages share the same text.",
  "",
  "This file is generated by `pnpm notices` (`scripts/third-party-notices.mjs`)",
  "from the installed JavaScript packages and the Rust crates of `Cargo.lock`; do",
  "not edit it by hand.",
  "",
  section("JavaScript packages", "J", js),
  KATEX_FONTS,
  NOTO_FONTS,
  PMD_DATA,
  section("Rust crates", "R", rust),
].join("\n");

writeFileSync(OUT, `${document.trimEnd()}\n`);
console.log(
  `THIRD-PARTY-NOTICES.md : ${String(js.length)} paquets JavaScript, ${String(rust.length)} crates Rust, ` +
    `${String(Math.round(Buffer.byteLength(document) / 1024))} Ko.`,
);
