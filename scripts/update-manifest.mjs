#!/usr/bin/env node
/**
 * UR3 (0.5.1, étape 4) : `latest.json`, le manifeste lu par les installations au
 * lancement (docs/MISES-A-JOUR-ETUDE.md, chapitre 3.2 ; décisions 5 et 6).
 *
 *   node scripts/update-manifest.mjs <version> <dossier release> <dossier signatures>
 *        [--repo <propriétaire/dépôt>] [--pubkey <clé publique base64>]
 *
 * Écrit <dossier release>/latest.json après avoir vérifié, pour chaque entrée :
 * - la signature existe (`<nom stable>.sig`, produite par `tauri build`) ;
 * - elle est faite par la clé publique attendue (celle de tauri.conf.json, ou
 *   `--pubkey` pour le dépôt d'essai) et correspond au fichier réellement publié ;
 * - son commentaire de confiance (signé) porte `version:<version>` ;
 * - l'adresse vise ce fichier, sous l'étiquette `v<version>` du dépôt.
 * Puis le manifeste écrit est relu et revérifié en entier (`checkManifest`) : version
 * égale à l'étiquette, ni entrée manquante ni entrée en trop, adresses de la liste.
 * La moindre erreur : rien n'est écrit, code de sortie 1 (rien n'est publié).
 *
 * Les `.sig` ne sont pas joints à la release (décision 6) : leur contenu est ici.
 * Pas de MSI (décision 5 : prévenir seulement ; voir `notify_target` dans update.rs).
 */
import { createHash, createPublicKey, verify } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const MANIFEST_FILE = "latest.json";
export const UPDATER_ARCHIVE = "Celvrite-macos-universal.app.tar.gz";
export const DEFAULT_REPO = "EsyrisX/Celvrite";

/**
 * Entrées de latest.json (chapitre 3.2) : clé cherchée par le module
 * (`{os}-{arch}-{format}` puis `{os}-{arch}`) → fichier stable publié.
 */
export const PLATFORMS = {
  "windows-x86_64-nsis": "Celvrite-windows-x64-setup.exe",
  "linux-x86_64-appimage": "Celvrite-linux-amd64.AppImage",
  "linux-x86_64-deb": "Celvrite-linux-amd64.deb",
  "linux-x86_64-rpm": "Celvrite-linux-x86_64.rpm",
  "darwin-x86_64": UPDATER_ARCHIVE,
  "darwin-aarch64": UPDATER_ARCHIVE,
};

/** Fichiers signés attendus (un `.sig` chacun), sans doublon. */
export function signedFiles() {
  return [...new Set(Object.values(PLATFORMS))];
}

/** Adresse d'un fichier de la release `v<version>` (jamais `latest` : décision du 3.2). */
export function assetUrl(repo, version, name) {
  return `https://github.com/${repo}/releases/download/v${version}/${name}`;
}

/** Clé publique minisign au format de Tauri (base64 du fichier .pub) → { id, key }. */
export function parsePublicKey(base64) {
  const text = Buffer.from(base64, "base64").toString("utf8");
  const line = text.trimEnd().split("\n")[1] ?? "";
  const raw = Buffer.from(line, "base64");
  if (raw.length !== 42 || raw.subarray(0, 2).toString("latin1") !== "Ed") {
    throw new Error("clé publique minisign Ed25519 attendue");
  }
  const x = raw.subarray(10).toString("base64url");
  return {
    id: Buffer.from(raw.subarray(2, 10)).reverse().toString("hex").toUpperCase(),
    keyId: raw.subarray(2, 10),
    key: createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x }, format: "jwk" }),
  };
}

/**
 * Vérifie une signature au format de Tauri (base64 du fichier minisign) pour `data`.
 * Renvoie la liste des erreurs (vide si tout va bien). `name` sert aux messages.
 */
export function checkSignature(signature, data, publicKey, version, name) {
  const text = Buffer.from(String(signature).trim(), "base64").toString("utf8");
  const lines = text.split("\n");
  const [, sigLine = "", trustedLine = "", globalLine = ""] = lines;
  const raw = Buffer.from(sigLine, "base64");
  if (!lines[0]?.startsWith("untrusted comment:") || raw.length !== 74) {
    return [`${name} : signature illisible`];
  }
  if (!trustedLine.startsWith("trusted comment: ")) {
    return [`${name} : commentaire de confiance absent`];
  }
  const errors = [];
  const algorithm = raw.subarray(0, 2).toString("latin1");
  const keyId = raw.subarray(2, 10);
  const sig = raw.subarray(10);
  if (!keyId.equals(publicKey.keyId)) {
    const id = Buffer.from(keyId).reverse().toString("hex").toUpperCase();
    errors.push(`${name} : signé par la clé ${id}, pas par ${publicKey.id}`);
    return errors;
  }
  // « ED » : signature du condensé BLAKE2b-512 (ce que fait tauri signer) ; « Ed » :
  // du fichier entier.
  let signed;
  if (algorithm === "ED") signed = createHash("blake2b512").update(data).digest();
  else if (algorithm === "Ed") signed = data;
  else return [`${name} : algorithme de signature inconnu (${algorithm})`];
  if (!verify(null, signed, publicKey.key, sig)) {
    errors.push(`${name} : signature fausse pour ce fichier`);
  }
  const trusted = trustedLine.slice("trusted comment: ".length);
  const global = Buffer.from(globalLine, "base64");
  if (
    global.length !== 64 ||
    !verify(null, Buffer.concat([sig, Buffer.from(trusted)]), publicKey.key, global)
  ) {
    errors.push(`${name} : commentaire de confiance non signé ou modifié`);
  }
  const fields = new Map(
    trusted.split("\t").map((field) => {
      const at = field.indexOf(":");
      return [field.slice(0, at), field.slice(at + 1)];
    }),
  );
  if (fields.get("version") !== version) {
    errors.push(
      `${name} : signature liée à la version ${fields.get("version") ?? "(aucune)"}, pas ${version}`,
    );
  }
  return errors;
}

/**
 * Construit latest.json. `files` : nom stable → contenu (fichiers publiés) ;
 * `signatures` : nom stable → contenu du `.sig`. Erreurs : signature manquante ou
 * fausse, fichier signé absent de la release.
 */
export function buildManifest({ version, repo, files, signatures, publicKey, date }) {
  const errors = [];
  const platforms = {};
  for (const name of signedFiles()) {
    const data = files.get(name);
    const signature = signatures.get(name);
    if (data === undefined) errors.push(`fichier manquant dans la release : ${name}`);
    if (signature === undefined) errors.push(`signature manquante : ${name}.sig`);
    if (data !== undefined && signature !== undefined) {
      errors.push(...checkSignature(signature, data, publicKey, version, name));
    }
  }
  for (const [key, name] of Object.entries(PLATFORMS)) {
    platforms[key] = {
      signature: String(signatures.get(name) ?? "").trim(),
      url: assetUrl(repo, version, name),
    };
  }
  const manifest = {
    version,
    notes: `https://github.com/${repo}/releases/tag/v${version}`,
    pub_date: date,
    platforms,
  };
  return { manifest, errors };
}

/**
 * Relit un manifeste en entier : version égale à l'étiquette, entrées exactement
 * celles de PLATFORMS, chaque adresse vise le bon fichier de la liste sous l'étiquette,
 * chaque signature est valide pour ce fichier et cette version.
 */
export function checkManifest(manifest, { version, repo, files, publicKey }) {
  const errors = [];
  const allowed = new Set(Object.keys(manifest ?? {}));
  for (const key of ["version", "notes", "pub_date", "platforms"]) allowed.delete(key);
  for (const key of allowed) errors.push(`champ inattendu : ${key}`);
  if (manifest?.version !== version) {
    errors.push(`version ${String(manifest?.version)} différente de l'étiquette v${version}`);
  }
  if (manifest?.notes !== `https://github.com/${repo}/releases/tag/v${version}`) {
    errors.push("notes : page de la release attendue");
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(String(manifest?.pub_date))) {
    errors.push("pub_date : date RFC 3339 attendue");
  }
  const platforms = manifest?.platforms ?? {};
  for (const key of Object.keys(PLATFORMS)) {
    if (!(key in platforms)) errors.push(`entrée manquante : ${key}`);
  }
  for (const [key, entry] of Object.entries(platforms)) {
    const name = PLATFORMS[key];
    if (name === undefined) {
      errors.push(`entrée en trop : ${key}`);
      continue;
    }
    const extra = Object.keys(entry ?? {}).filter((k) => k !== "url" && k !== "signature");
    if (extra.length > 0) errors.push(`${key} : champs inattendus (${extra.join(", ")})`);
    if (entry?.url !== assetUrl(repo, version, name)) {
      errors.push(`${key} : adresse hors de la liste (${String(entry?.url)})`);
    }
    const data = files.get(name);
    if (data === undefined) errors.push(`${key} : fichier absent de la release (${name})`);
    else errors.push(...checkSignature(entry?.signature ?? "", data, publicKey, version, key));
  }
  return errors;
}

/** Date de publication, à la seconde (format attendu par le module). */
export function now() {
  return new Date().toISOString().replace(/\.\d{3}Z$/u, "Z");
}

/** Clé publique de src-tauri/tauri.conf.json (celle que les installations vérifient). */
export function configuredPublicKey(root = process.cwd()) {
  const conf = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"));
  return String(conf.plugins?.updater?.pubkey ?? "");
}

function readMap(dir, names, suffix = "") {
  const map = new Map();
  for (const name of names) {
    const path = join(dir, name + suffix);
    if (existsSync(path))
      map.set(name, suffix === "" ? readFileSync(path) : readFileSync(path, "utf8"));
  }
  return map;
}

// Lancé en ligne de commande ? (comparaison portable, voir release-files.mjs)
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (flag) => {
    const at = args.indexOf(flag);
    if (at < 0) return undefined;
    const [value] = args.splice(at, 2).slice(1);
    return value;
  };
  const repo = option("--repo") ?? DEFAULT_REPO;
  const pubkey = option("--pubkey") ?? configuredPublicKey();
  const [version, releaseDir, signaturesDir] = args;
  if (args.length !== 3 || !/^[\w.-]+\/[\w.-]+$/u.test(repo) || version === undefined) {
    console.error(
      "usage : node scripts/update-manifest.mjs <version> <dossier release> <dossier signatures> " +
        "[--repo <propriétaire/dépôt>] [--pubkey <clé publique base64>]",
    );
    process.exit(2);
  }
  const publicKey = parsePublicKey(pubkey);
  const files = readMap(releaseDir, signedFiles());
  const signatures = readMap(signaturesDir, signedFiles(), ".sig");
  const { manifest, errors } = buildManifest({
    version,
    repo,
    files,
    signatures,
    publicKey,
    date: now(),
  });
  // Relu tel qu'il sera publié, puis revérifié en entier.
  const text = `${JSON.stringify(manifest, null, 2)}\n`;
  errors.push(...checkManifest(JSON.parse(text), { version, repo, files, publicKey }));
  if (errors.length > 0) {
    for (const e of [...new Set(errors)]) console.error(`::error::${e}`);
    process.exit(1);
  }
  writeFileSync(join(releaseDir, MANIFEST_FILE), text);
  console.log(
    `${MANIFEST_FILE} : version ${version}, ${Object.keys(manifest.platforms).length} entrées, ` +
      `clé ${publicKey.id}, signatures vérifiées.`,
  );
}
