#!/usr/bin/env node
/**
 * R2 (0.1.0), R1 (0.5.0, décision D11) : fichiers joints à une publication.
 *
 * Depuis la 0.5.0, les installateurs ont des **noms stables, sans numéro de version**,
 * pour que le site puisse viser
 * https://github.com/EsyrisX/Celvrite/releases/latest/download/<nom>. La version se
 * lit dans « À propos » et sur la page de la release. Les releases déjà publiées
 * gardent leurs anciens noms.
 *
 *   node scripts/release-files.mjs stable [--signed] <version> <système> <dossier> <fichier>...
 *     Job build (un système : Windows, Linux ou macOS) : renomme les fichiers produits
 *     par Tauri en noms stables, dans <dossier>. Refuse (rien n'est déplacé) un fichier
 *     manquant, en double ou au nom inattendu.
 *
 *   node scripts/release-files.mjs check [--signed] <dossier>
 *     Job assemble : vérifie que <dossier> contient exactement les fichiers attendus
 *     (ni plus, ni moins), puis écrit <dossier>/SHA256SUMS.txt (format de `sha256sum` :
 *     « empreinte  nom »). Échec sinon : rien n'est publié.
 *
 * UR3 (0.5.1) : `--signed` pour une publication (étiquette, clé privée présente) :
 * en plus des 7 installateurs, l'archive de mise à jour de macOS
 * (`Celvrite-macos-universal.app.tar.gz`), les signatures `<nom stable>.sig` des
 * fichiers mis à jour (job build ; elles ne sont pas publiées, leur contenu va dans
 * latest.json) et `latest.json` (job assemble, `scripts/update-manifest.mjs`).
 * Sans `--signed` (essai à blanc, sans clé) : les 7 installateurs seulement.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { MANIFEST_FILE, PLATFORMS, UPDATER_ARCHIVE } from "./update-manifest.mjs";

export const SUMS_FILE = "SHA256SUMS.txt";

/** Noms stables des fichiers joints (D11), dans l'ordre de SHA256SUMS.txt. */
export const STABLE_FILES = [
  "Celvrite-windows-x64-setup.exe", // NSIS (recommandé), langue de Windows
  "Celvrite-windows-x64-en-US.msi",
  "Celvrite-windows-x64-fr-FR.msi",
  "Celvrite-linux-amd64.deb",
  "Celvrite-linux-x86_64.rpm",
  "Celvrite-linux-amd64.AppImage",
  "Celvrite-macos-universal.dmg", // macOS, Intel et Apple Silicon
];

/**
 * Les fichiers attendus dans une publication (noms stables), hors SHA256SUMS.txt.
 * UR3 : signée, avec l'archive de mise à jour de macOS et latest.json (couverts par
 * SHA256SUMS.txt) ; les `.sig` ne sont pas publiés (décision 6).
 */
export function expectedFiles(signed = false) {
  return signed ? [...STABLE_FILES, UPDATER_ARCHIVE, MANIFEST_FILE] : [...STABLE_FILES];
}

/** UR3 : fichiers dont `tauri build` produit une signature utile (entrées de latest.json). */
export function updaterSigned() {
  return [...new Set(Object.values(PLATFORMS))];
}

/**
 * Noms produits par Tauri pour une version, avec leur nom stable et leur système
 * (`runner.os` de GitHub). Vérifiés à la 0.1.0 (construction locale et brouillon).
 */
export function tauriFiles(version, signed = false) {
  const files = [
    { tauri: `Celvrite_${version}_x64-setup.exe`, stable: STABLE_FILES[0], os: "Windows" },
    { tauri: `Celvrite_${version}_x64_en-US.msi`, stable: STABLE_FILES[1], os: "Windows" },
    { tauri: `Celvrite_${version}_x64_fr-FR.msi`, stable: STABLE_FILES[2], os: "Windows" },
    { tauri: `Celvrite_${version}_amd64.deb`, stable: STABLE_FILES[3], os: "Linux" },
    { tauri: `Celvrite-${version}-1.x86_64.rpm`, stable: STABLE_FILES[4], os: "Linux" },
    { tauri: `Celvrite_${version}_amd64.AppImage`, stable: STABLE_FILES[5], os: "Linux" },
    { tauri: `Celvrite_${version}_universal.dmg`, stable: STABLE_FILES[6], os: "macOS" },
  ];
  if (!signed) return files;
  // UR3 : archive de mise à jour de macOS (sans version dans son nom chez Tauri), puis
  // une signature par fichier mis à jour, renommée comme lui.
  files.push({ tauri: "Celvrite.app.tar.gz", stable: UPDATER_ARCHIVE, os: "macOS" });
  for (const stable of updaterSigned()) {
    const f = files.find((x) => x.stable === stable);
    if (f) files.push({ tauri: `${f.tauri}.sig`, stable: `${stable}.sig`, os: f.os });
  }
  return files;
}

/**
 * Renommages d'un système (job build) : `paths` sont les fichiers trouvés par les
 * motifs de la matrice. Erreurs : système inconnu, fichier au nom inattendu, nom en
 * double, fichier manquant ; s'il y en a une, aucun renommage n'est proposé.
 */
/**
 * UR6 (0.5.1, étape 4 bis) : fichiers laissés de côté dans un essai à blanc (sans
 * clé). Sans createUpdaterArtifacts, tauri-action 1.0.1 compresse lui-même le .app de
 * macOS en `Celvrite.app.tar.gz`, NON signé (run 52744956199) : ce n'est pas un
 * installateur, il n'est ni renommé ni livré. En publication signée, l'archive est
 * celle de Tauri et sa signature est obligatoire (`tauriFiles(version, true)`).
 */
export const UNSIGNED_IGNORED = { macOS: ["Celvrite.app.tar.gz"] };

export function stablePlan(version, os, paths, signed = false) {
  const known = tauriFiles(version, signed).filter((f) => f.os === os);
  if (known.length === 0) {
    return { moves: [], ignored: [], errors: [`système inconnu : ${os}`] };
  }
  const skip = signed ? [] : (UNSIGNED_IGNORED[os] ?? []);
  const errors = [];
  const ignored = [];
  const seen = new Map();
  for (const path of paths) {
    const name = basename(path);
    if (skip.includes(name)) ignored.push(path);
    else if (seen.has(name)) errors.push(`fichier en double : ${name}`);
    else if (!known.some((f) => f.tauri === name)) errors.push(`fichier inattendu : ${name}`);
    seen.set(name, path);
  }
  for (const f of known) if (!seen.has(f.tauri)) errors.push(`fichier manquant : ${f.tauri}`);
  if (errors.length > 0) return { moves: [], ignored, errors };
  return {
    moves: known.map((f) => ({ from: seen.get(f.tauri), to: f.stable })),
    ignored,
    errors: [],
  };
}

/** Erreurs du dossier assemblé (fichiers manquants ou en trop) ; vide si tout est là. */
export function checkFiles(names, signed = false) {
  const expected = expectedFiles(signed);
  const present = names.filter((n) => n !== SUMS_FILE);
  const missing = expected.filter((n) => !present.includes(n));
  const extra = present.filter((n) => !expected.includes(n));
  return [
    ...missing.map((n) => `fichier manquant : ${n}`),
    ...extra.map((n) => `fichier inattendu : ${n}`),
  ];
}

/** Contenu de SHA256SUMS.txt pour les fichiers attendus de <dossier>. */
export function sums(dir, signed = false) {
  return expectedFiles(signed)
    .map((name) => {
      const hash = createHash("sha256")
        .update(readFileSync(join(dir, name)))
        .digest("hex");
      return `${hash}  ${name}\n`;
    })
    .join("");
}

function fail(errors) {
  for (const e of errors) console.error(`::error::${e}`);
  process.exit(1);
}

// F1 (0.2.0) : lancé en ligne de commande ? Comparaison portable : sous Windows,
// argv[1] vaut « D:\…\x.mjs » et import.meta.url « file:///D:/…/x.mjs ».
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...rest] = process.argv.slice(2);
  const signed = rest[0] === "--signed";
  const args = signed ? rest.slice(1) : rest;
  if (command === "stable" && args.length >= 3) {
    const [version, os, dest, ...paths] = args;
    const { moves, ignored, errors } = stablePlan(version, os, paths, signed);
    if (errors.length > 0) fail(errors);
    for (const path of ignored) {
      console.log(
        `::notice::${basename(path)} : archive non signée de l'essai à blanc, non livrée`,
      );
    }
    mkdirSync(dest, { recursive: true });
    for (const { from, to } of moves) {
      renameSync(from, join(dest, to));
      console.log(`${basename(from)} → ${to}`);
    }
  } else if (command === "check" && args.length === 1) {
    const [dir] = args;
    const errors = checkFiles(readdirSync(dir), signed);
    if (errors.length > 0) fail(errors);
    const text = sums(dir, signed);
    writeFileSync(join(dir, SUMS_FILE), text);
    process.stdout.write(text);
  } else {
    console.error(
      "usage : node scripts/release-files.mjs stable [--signed] <version> <système> <dossier> <fichier>...\n" +
        "        node scripts/release-files.mjs check [--signed] <dossier>",
    );
    process.exit(2);
  }
}
