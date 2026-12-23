#!/usr/bin/env node
/**
 * N3 (0.2.0) : garde-fou de publication. Les images d'identité (assets/brand/) et les
 * icônes de l'application (src-tauri/icons/) ne doivent plus contenir l'ancien nom
 * « Velin » : ni en texte SVG, ni dans les métadonnées lisibles d'un PNG, d'un ICO ou
 * d'un ICNS. Elles viennent encore du pack de Velin jusqu'au nouveau pack (étape 2).
 *
 *   node scripts/check-brand-name.mjs          échec (code 1) si l'ancien nom est trouvé
 *   node scripts/check-brand-name.mjs --warn   avertissement seulement (essai à blanc)
 *
 * Le contenu de chaque fichier est lu tel quel (latin1) : on y cherche le mot, sans
 * tenir compte de la casse. Limite : un texte compressé (bloc zTXt d'un PNG, par
 * exemple) n'est pas vu ; un mot dessiné en tracés non plus (c'est voulu : seul le nom
 * écrit compte pour ce contrôle, l'aspect se vérifie à l'œil).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

export const FOLDERS = ["assets/brand", "src-tauri/icons"];
const IMAGE = /\.(svg|png|ico|icns)$/iu;
// Écrit en deux morceaux : ce fichier ne doit pas se trouver lui-même.
export const OLD_NAME = new RegExp(["vel", "in"].join(""), "iu");

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return filesUnder(p);
    return IMAGE.test(e.name) ? [p] : [];
  });
}

/** Images (chemins relatifs à `root`) qui contiennent encore l'ancien nom. */
export function findOldName(root) {
  return FOLDERS.flatMap((f) => filesUnder(join(root, f)))
    .filter((file) => OLD_NAME.test(readFileSync(file).toString("latin1")))
    .map((file) => relative(root, file).replaceAll("\\", "/"))
    .sort();
}

// F1 (0.2.0) : lancé en ligne de commande ? Comparaison portable : sous Windows,
// argv[1] vaut « D:\…\x.mjs » et import.meta.url « file:///D:/…/x.mjs ».
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const warnOnly = process.argv.includes("--warn");
  const found = findOldName(process.cwd());
  if (found.length === 0) {
    console.log("Images d'identité : aucune trace de l'ancien nom.");
  } else {
    const level = warnOnly ? "warning" : "error";
    for (const file of found) {
      console.log(
        `::${level} file=${file}::${file} contient encore l'ancien nom « Velin » : ` +
          "remplacer l'image par celle du nouveau pack d'identité avant de publier.",
      );
    }
    if (!warnOnly) process.exit(1);
  }
}
