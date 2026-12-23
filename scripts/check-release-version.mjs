#!/usr/bin/env node
/**
 * R2 : une seule version partout, et égale à l'étiquette de publication.
 *
 *   node scripts/check-release-version.mjs [v0.1.0]
 *
 * Lit la version de package.json, de src-tauri/Cargo.toml ([package]) et de
 * src-tauri/tauri.conf.json. Échec si elles diffèrent, ou si l'étiquette donnée n'est
 * pas « v » suivi de cette version. Affiche la version (utilisée par release.yml).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function readVersions(root) {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const cargoText = readFileSync(join(root, "src-tauri", "Cargo.toml"), "utf8");
  const section = /\[package\]([\s\S]*?)(?:\n\[|$)/u.exec(cargoText)?.[1] ?? "";
  const cargo = /^version\s*=\s*"([^"]+)"/mu.exec(section)?.[1];
  const tauri = JSON.parse(
    readFileSync(join(root, "src-tauri", "tauri.conf.json"), "utf8"),
  ).version;
  return { "package.json": pkg, "src-tauri/Cargo.toml": cargo, "src-tauri/tauri.conf.json": tauri };
}

/** Message d'erreur, ou `null` si tout concorde. */
export function checkRelease(versions, tag) {
  const values = Object.values(versions);
  if (values.some((v) => typeof v !== "string" || !/^\d+\.\d+\.\d+$/u.test(v))) {
    return `version absente ou mal formée : ${JSON.stringify(versions)}`;
  }
  if (new Set(values).size !== 1) return `versions différentes : ${JSON.stringify(versions)}`;
  if (tag !== undefined && tag !== `v${values[0]}`) {
    return `l'étiquette ${tag} ne correspond pas à la version ${values[0]} (attendu : v${values[0]})`;
  }
  return null;
}

// F1 (0.2.0) : lancé en ligne de commande ? Comparaison portable : sous Windows,
// argv[1] vaut « D:\…\x.mjs » et import.meta.url « file:///D:/…/x.mjs ».
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const versions = readVersions(process.cwd());
  const error = checkRelease(versions, process.argv[2]);
  if (error !== null) {
    console.error(`::error::${error}`);
    process.exit(1);
  }
  console.log(versions["package.json"]);
}
