#!/usr/bin/env node
/**
 * P1 (0.3.0) : prépare les polices intégrées aux fichiers PMD, une fois, à partir des
 * faces statiques officielles de Noto. Relançable : mêmes originaux, même outil
 * (subset-font 2.10.0, dépendance de développement épinglée) → mêmes fichiers.
 *
 *   node scripts/subset-pmd-fonts.mjs <dossier des originaux>
 *
 * Le dossier contient les cinq fichiers TTF « unhinted » listés dans SOURCES, tirés
 * des archives des publications de notofonts/latin-greek-cyrillic (voir
 * src/export/fonts/README.md). Le script :
 * 1. vérifie la SHA-256 de chaque original (refus s'il diffère) ;
 * 2. découpe chaque face au jeu de caractères de src/export/fonts/charset.txt ;
 * 3. vérifie chaque face produite : TrueType, ni variable ni en couleur, un glyphe
 *    pour chaque caractère du jeu ;
 * 4. écrit les faces dans src/export/fonts/ et leurs SHA-256 dans SHA256SUMS
 *    (vérifiées par tests/pmd-fonts.test.ts).
 *
 * Demande Node 22.18 ou plus (importe src/export/sfnt.ts, TypeScript effaçable).
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const FONTS_DIR = join("src", "export", "fonts");
export const SUMS_FILE = "SHA256SUMS";

const RELEASE = "https://github.com/notofonts/latin-greek-cyrillic/releases/download";

/**
 * Originaux : archive de publication (adresse, SHA-256), chemin dans l'archive,
 * SHA-256 du fichier TTF, et nom du fichier produit.
 */
export const SOURCES = [
  {
    output: "noto-serif-regular.ttf",
    archive: `${RELEASE}/NotoSerif-v2.015/NotoSerif-v2.015.zip`,
    archiveSha256: "0e9a43c8a4b94ac76f55069ed1d7385bbcaf6b99527a94deb5619e032b7e76c1",
    member: "NotoSerif/unhinted/ttf/NotoSerif-Regular.ttf",
    sha256: "a15cfbbc1539d707115111d672d590a3d70d4f74b4c0a315956da20ae19a14e1",
  },
  {
    output: "noto-serif-italic.ttf",
    archive: `${RELEASE}/NotoSerif-v2.015/NotoSerif-v2.015.zip`,
    archiveSha256: "0e9a43c8a4b94ac76f55069ed1d7385bbcaf6b99527a94deb5619e032b7e76c1",
    member: "NotoSerif/unhinted/ttf/NotoSerif-Italic.ttf",
    sha256: "c4b3c971741ecdb40f5a443bce754e8fe91efe761b6ea10c92be7c3597cdadc4",
  },
  {
    output: "noto-serif-bold.ttf",
    archive: `${RELEASE}/NotoSerif-v2.015/NotoSerif-v2.015.zip`,
    archiveSha256: "0e9a43c8a4b94ac76f55069ed1d7385bbcaf6b99527a94deb5619e032b7e76c1",
    member: "NotoSerif/unhinted/ttf/NotoSerif-Bold.ttf",
    sha256: "24ad531e6b05ddad8c3d89572d2c93eb86a6b74e652ce7ee3c3e171de68e84c3",
  },
  {
    output: "noto-serif-bold-italic.ttf",
    archive: `${RELEASE}/NotoSerif-v2.015/NotoSerif-v2.015.zip`,
    archiveSha256: "0e9a43c8a4b94ac76f55069ed1d7385bbcaf6b99527a94deb5619e032b7e76c1",
    member: "NotoSerif/unhinted/ttf/NotoSerif-BoldItalic.ttf",
    sha256: "1bc4f86502eaa368718f6192bee022ea9a703d5af1c18b7d291212657b63074a",
  },
  {
    output: "noto-sans-mono-regular.ttf",
    archive: `${RELEASE}/NotoSansMono-v2.015/NotoSansMono-v2.015.zip`,
    archiveSha256: "0ae8a469e7a4bcd2be9c340c3327c8caeb8455bc28d708a70ec3a7a824b8d455",
    member: "NotoSansMono/unhinted/ttf/NotoSansMono-Regular.ttf",
    sha256: "b08581eed23b186c88738cebd46f40773650fbf8abc985d439a1642b6886af20",
  },
];

export const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Contenu de SHA256SUMS (format de `sha256sum`), dans l'ordre de SOURCES. */
export function sumsText(hashes) {
  return SOURCES.map((s) => `${hashes[s.output]}  ${s.output}\n`).join("");
}

async function main(originals, root) {
  const { codePoints, parseCharset, pmdFontProblems } = await import(
    pathToFileURL(join(root, "src", "export", "sfnt.ts")).href
  );
  const { default: subsetFont } = await import("subset-font");
  const charset = parseCharset(readFileSync(join(root, FONTS_DIR, "charset.txt"), "utf8"));
  const text = String.fromCodePoint(...charset);
  const hashes = {};
  for (const source of SOURCES) {
    const name = source.member.split("/").pop();
    const original = readFileSync(join(originals, name));
    if (sha256(original) !== source.sha256) {
      throw new Error(`${name} : SHA-256 différente de celle attendue (mauvaise version ?)`);
    }
    const subset = new Uint8Array(await subsetFont(original, text, { targetFormat: "truetype" }));
    const problems = pmdFontProblems(subset);
    if (problems.length > 0) throw new Error(`${source.output} : ${problems.join(", ")}`);
    const covered = codePoints(subset);
    const missing = charset.filter((c) => !covered.has(c));
    if (missing.length > 0) {
      const list = missing.map((c) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`);
      throw new Error(`${source.output} : pas de glyphe pour ${list.join(" ")}`);
    }
    writeFileSync(join(root, FONTS_DIR, source.output), subset);
    hashes[source.output] = sha256(subset);
    console.log(`${source.output} : ${subset.length} octets, ${covered.size} caractères`);
  }
  writeFileSync(join(root, FONTS_DIR, SUMS_FILE), sumsText(hashes));
}

// Lancé en ligne de commande ? Comparaison portable (F1 de la 0.2.0).
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const originals = process.argv[2];
  if (originals === undefined) {
    console.error("usage : node scripts/subset-pmd-fonts.mjs <dossier des originaux>");
    process.exit(2);
  }
  main(originals, process.cwd()).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
