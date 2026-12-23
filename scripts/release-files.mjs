#!/usr/bin/env node
/**
 * R2 : fichiers joints à une publication, et leurs sommes SHA-256.
 *
 *   node scripts/release-files.mjs <version> <dossier>
 *
 * Vérifie que <dossier> contient exactement les fichiers attendus (ni plus, ni
 * moins), puis écrit <dossier>/SHA256SUMS.txt, calculé sur ces fichiers (format de
 * `sha256sum` : « empreinte  nom »). Échec sinon : rien n'est publié.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const SUMS_FILE = "SHA256SUMS.txt";

/** Noms des fichiers produits par Tauri pour une version (Windows, Linux, macOS). */
export function expectedFiles(version) {
  return [
    `Celvrite_${version}_x64-setup.exe`, // NSIS (recommandé), langue de Windows
    `Celvrite_${version}_x64_en-US.msi`,
    `Celvrite_${version}_x64_fr-FR.msi`,
    `Celvrite_${version}_amd64.deb`,
    `Celvrite-${version}-1.x86_64.rpm`,
    `Celvrite_${version}_amd64.AppImage`,
    `Celvrite_${version}_universal.dmg`, // macOS, Intel et Apple Silicon
  ];
}

/** Erreurs (fichiers manquants ou en trop) ; liste vide si tout est là. */
export function checkFiles(version, names) {
  const expected = expectedFiles(version);
  const present = names.filter((n) => n !== SUMS_FILE);
  const missing = expected.filter((n) => !present.includes(n));
  const extra = present.filter((n) => !expected.includes(n));
  return [
    ...missing.map((n) => `fichier manquant : ${n}`),
    ...extra.map((n) => `fichier inattendu : ${n}`),
  ];
}

/** Contenu de SHA256SUMS.txt pour les fichiers attendus de <dossier>. */
export function sums(version, dir) {
  return expectedFiles(version)
    .map((name) => {
      const hash = createHash("sha256")
        .update(readFileSync(join(dir, name)))
        .digest("hex");
      return `${hash}  ${name}\n`;
    })
    .join("");
}

// F1 (0.2.0) : lancé en ligne de commande ? Comparaison portable : sous Windows,
// argv[1] vaut « D:\…\x.mjs » et import.meta.url « file:///D:/…/x.mjs ».
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [version, dir] = process.argv.slice(2);
  if (!version || !dir) {
    console.error("usage : node scripts/release-files.mjs <version> <dossier>");
    process.exit(2);
  }
  const errors = checkFiles(version, readdirSync(dir));
  if (errors.length > 0) {
    for (const e of errors) console.error(`::error::${e}`);
    process.exit(1);
  }
  const text = sums(version, dir);
  writeFileSync(join(dir, SUMS_FILE), text);
  process.stdout.write(text);
}
