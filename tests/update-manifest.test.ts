// UR3 (0.5.1, étape 4) : latest.json (scripts/update-manifest.mjs) et liste exacte
// d'une publication signée (scripts/release-files.mjs --signed). Chaque faute du
// chapitre 3.2 de docs/MISES-A-JOUR-ETUDE.md est introduite et doit être refusée :
// signature manquante, liée à une autre version, adresse hors liste, entrée en trop,
// version différente de l'étiquette ; plus clé, fichier et commentaire falsifiés.
// Les signatures sont faites ici, au format de `tauri signer` (minisign, « ED » :
// condensé BLAKE2b-512), avec une clé créée pendant le test et jamais gardée.
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkFiles,
  expectedFiles,
  stablePlan,
  sums,
  tauriFiles,
  updaterSigned,
} from "../scripts/release-files.mjs";
import {
  MANIFEST_FILE,
  PLATFORMS,
  UPDATER_ARCHIVE,
  assetUrl,
  buildManifest,
  checkManifest,
  configuredPublicKey,
  parsePublicKey,
  signedFiles,
  type Manifest,
} from "../scripts/update-manifest.mjs";

const REPO = "EsyrisX/Celvrite";
const VERSION = "0.5.1";

/** Clé minisign de test : clé publique au format de Tauri (base64 du .pub) et signature. */
function testKey(idHex = "0123456789ABCDEF") {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const x = Buffer.from(publicKey.export({ format: "jwk" }).x ?? "", "base64url");
  const id = Buffer.from(idHex, "hex").reverse();
  const pubLine = Buffer.concat([Buffer.from("Ed"), id, x]).toString("base64");
  const pub = Buffer.from(
    `untrusted comment: minisign public key: ${idHex}\n${pubLine}\n`,
  ).toString("base64");
  return { pub, sign: (data: Buffer, version: string) => tauriSign(privateKey, id, data, version) };
}

function tauriSign(key: KeyObject, id: Buffer, data: Buffer, version: string): string {
  const sig = sign(null, createHash("blake2b512").update(data).digest(), key);
  const trusted = `timestamp:1798600000\tfile:Celvrite_${version}\tversion:${version}`;
  const global = sign(null, Buffer.concat([sig, Buffer.from(trusted)]), key);
  const text =
    "untrusted comment: signature from tauri secret key\n" +
    `${Buffer.concat([Buffer.from("ED"), id, sig]).toString("base64")}\n` +
    `trusted comment: ${trusted}\n${global.toString("base64")}\n`;
  return Buffer.from(text).toString("base64");
}

/** Une publication signée correcte : fichiers, signatures, clé. */
function release(version = VERSION) {
  const key = testKey();
  const files = new Map(signedFiles().map((n) => [n, Buffer.from(`contenu de ${n}`)]));
  const signatures = new Map(
    signedFiles().map((n) => [n, key.sign(files.get(n) ?? Buffer.alloc(0), version)]),
  );
  return { key, publicKey: parsePublicKey(key.pub), files, signatures };
}

function build(r: ReturnType<typeof release>, version = VERSION) {
  return buildManifest({
    version,
    repo: REPO,
    files: r.files,
    signatures: r.signatures,
    publicKey: r.publicKey,
    date: "2027-01-02T10:00:00Z",
  });
}

function check(r: ReturnType<typeof release>, manifest: unknown, version = VERSION) {
  return checkManifest(manifest, { version, repo: REPO, files: r.files, publicKey: r.publicKey });
}

const clone = (m: Manifest): Manifest => JSON.parse(JSON.stringify(m)) as Manifest;

describe("UR3 : latest.json correct", () => {
  it("entrées du chapitre 3.2 exactement, adresses à l'étiquette, MSI absent", () => {
    const r = release();
    const { manifest, errors } = build(r);
    expect(errors).toEqual([]);
    expect(check(r, manifest)).toEqual([]);
    expect(Object.keys(manifest.platforms)).toEqual([
      "windows-x86_64-nsis",
      "linux-x86_64-appimage",
      "linux-x86_64-deb",
      "linux-x86_64-rpm",
      "darwin-x86_64",
      "darwin-aarch64",
    ]);
    expect(JSON.stringify(manifest)).not.toMatch(/msi|latest\/download/iu);
    expect(manifest.platforms["darwin-aarch64"]?.url).toBe(
      `https://github.com/${REPO}/releases/download/v${VERSION}/${UPDATER_ARCHIVE}`,
    );
    expect(manifest.notes).toBe(`https://github.com/${REPO}/releases/tag/v${VERSION}`);
    expect(manifest.version).toBe(VERSION);
  });

  it("lu par le module tel quel : clés connues de tauri-plugin-updater", () => {
    // Forme attendue par le module (version, notes, pub_date, platforms.{url,signature}).
    const { manifest } = build(release());
    for (const entry of Object.values(manifest.platforms)) {
      expect(Object.keys(entry).sort()).toEqual(["signature", "url"]);
    }
  });
});

describe("UR3 : chaque faute est refusée", () => {
  it("signature manquante", () => {
    const r = release();
    r.signatures.delete("Celvrite-linux-amd64.deb");
    expect(build(r).errors).toContain("signature manquante : Celvrite-linux-amd64.deb.sig");
  });

  it("signature liée à une autre version", () => {
    const r = release();
    const file = r.files.get("Celvrite-windows-x64-setup.exe") ?? Buffer.alloc(0);
    r.signatures.set("Celvrite-windows-x64-setup.exe", r.key.sign(file, "0.5.0"));
    expect(build(r).errors).toContain(
      "Celvrite-windows-x64-setup.exe : signature liée à la version 0.5.0, pas 0.5.1",
    );
  });

  it("adresse hors de la liste (autre fichier, latest, autre dépôt)", () => {
    const r = release();
    const { manifest } = build(r);
    for (const url of [
      assetUrl(REPO, VERSION, "Celvrite-windows-x64-en-US.msi"),
      `https://github.com/${REPO}/releases/latest/download/Celvrite-linux-amd64.deb`,
      assetUrl("EsyrisX/celvrite-essai-maj", VERSION, "Celvrite-linux-amd64.deb"),
    ]) {
      const m = clone(manifest);
      const entry = m.platforms["linux-x86_64-deb"];
      if (entry) entry.url = url;
      expect(check(r, m).join("\n")).toContain("linux-x86_64-deb : adresse hors de la liste");
    }
  });

  it("entrée en trop (MSI, ou clé générique), entrée manquante", () => {
    const r = release();
    const { manifest } = build(r);
    for (const key of ["windows-x86_64-msi", "windows-x86_64", "linux-x86_64"]) {
      const m = clone(manifest);
      m.platforms[key] = { ...(m.platforms["windows-x86_64-nsis"] ?? { url: "", signature: "" }) };
      expect(check(r, m)).toContain(`entrée en trop : ${key}`);
    }
    const m = clone(manifest);
    delete m.platforms["darwin-x86_64"];
    expect(check(r, m)).toContain("entrée manquante : darwin-x86_64");
  });

  it("version différente de l'étiquette", () => {
    const r = release();
    const { manifest } = build(r);
    expect(check(r, { ...manifest, version: "0.5.2" })).toContain(
      "version 0.5.2 différente de l'étiquette v0.5.1",
    );
    // Toute une publication signée pour une autre version que l'étiquette.
    const other = release("0.5.2");
    expect(build(other, VERSION).errors.join("\n")).toContain("liée à la version 0.5.2");
  });

  it("autre clé (par exemple celle d'essai), fichier falsifié, commentaire modifié", () => {
    const r = release();
    const intruder = testKey("2EBF111E5889B930");
    const deb = r.files.get("Celvrite-linux-amd64.deb") ?? Buffer.alloc(0);
    r.signatures.set("Celvrite-linux-amd64.deb", intruder.sign(deb, VERSION));
    expect(build(r).errors).toContain(
      "Celvrite-linux-amd64.deb : signé par la clé 2EBF111E5889B930, pas par 0123456789ABCDEF",
    );

    const t = release();
    t.files.set("Celvrite-linux-amd64.AppImage", Buffer.from("remplacé après signature"));
    expect(build(t).errors).toContain(
      "Celvrite-linux-amd64.AppImage : signature fausse pour ce fichier",
    );

    const c = release();
    const sig = Buffer.from(c.signatures.get(UPDATER_ARCHIVE) ?? "", "base64").toString();
    const forged = sig.replace("version:0.5.1", "version:0.5.9");
    c.signatures.set(UPDATER_ARCHIVE, Buffer.from(forged).toString("base64"));
    const errors = build(c, "0.5.9").errors;
    expect(errors).toContain(`${UPDATER_ARCHIVE} : commentaire de confiance non signé ou modifié`);
  });

  it("fichier signé absent de la release, champ inconnu", () => {
    const r = release();
    r.files.delete(UPDATER_ARCHIVE);
    expect(build(r).errors).toContain(`fichier manquant dans la release : ${UPDATER_ARCHIVE}`);
    const ok = release();
    const { manifest } = build(ok);
    expect(check(ok, { ...manifest, extra: 1 })).toContain("champ inattendu : extra");
  });
});

describe("UR3 : liste exacte d'une publication signée (release-files --signed)", () => {
  it("7 installateurs + archive de macOS + latest.json ; sans clé : les 7 seulement", () => {
    expect(expectedFiles()).toHaveLength(7);
    expect(expectedFiles(true)).toEqual([...expectedFiles(), UPDATER_ARCHIVE, MANIFEST_FILE]);
    expect(checkFiles(expectedFiles(true), true)).toEqual([]);
    expect(checkFiles(expectedFiles(), true)).toEqual([
      `fichier manquant : ${UPDATER_ARCHIVE}`,
      `fichier manquant : ${MANIFEST_FILE}`,
    ]);
    // Les .sig ne sont jamais publiés (décision 6).
    expect(checkFiles([...expectedFiles(true), "Celvrite-linux-amd64.deb.sig"], true)).toEqual([
      "fichier inattendu : Celvrite-linux-amd64.deb.sig",
    ]);
  });

  it("SHA256SUMS.txt couvre aussi l'archive de macOS et latest.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "celvrite-signed-"));
    try {
      for (const name of expectedFiles(true)) writeFileSync(join(dir, name), name);
      const names = sums(dir, true)
        .trimEnd()
        .split("\n")
        .map((l) => l.split("  ")[1]);
      expect(names).toEqual(expectedFiles(true));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("chaque fichier de latest.json a sa signature à renommer, sur son système", () => {
    expect(updaterSigned()).toEqual(signedFiles());
    const signed = tauriFiles("9.9.9", true);
    for (const stable of signedFiles()) {
      expect(signed.some((f) => f.stable === `${stable}.sig`)).toBe(true);
    }
    expect(signed).toContainEqual({
      tauri: "Celvrite.app.tar.gz",
      stable: UPDATER_ARCHIVE,
      os: "macOS",
    });
    expect(signed).toContainEqual({
      tauri: "Celvrite.app.tar.gz.sig",
      stable: `${UPDATER_ARCHIVE}.sig`,
      os: "macOS",
    });
    // Le MSI est signé par Tauri, mais sa signature n'est pas recueillie (décision 5).
    expect(signed.some((f) => f.tauri.endsWith(".msi.sig"))).toBe(false);
  });

  // UR6 (0.5.1, étape 4 bis) : défaut du run 52744956199. Sans createUpdaterArtifacts,
  // tauri-action 1.0.1 compresse lui-même le .app en Celvrite.app.tar.gz, NON signé ;
  // le motif macos/*.app.tar.gz le ramassait et l'essai à blanc échouait.
  it("essai à blanc macOS : l'archive non signée de tauri-action n'est ni renommée ni livrée", () => {
    const mac = tauriFiles("9.9.9").filter((f) => f.os === "macOS");
    const paths = [...mac.map((f) => `bundle/dmg/${f.tauri}`), "bundle/macos/Celvrite.app.tar.gz"];
    const plan = stablePlan("9.9.9", "macOS", paths);
    expect(plan.errors).toEqual([]);
    expect(plan.moves.map((m) => m.to)).toEqual(["Celvrite-macos-universal.dmg"]);
    expect(plan.ignored).toEqual(["bundle/macos/Celvrite.app.tar.gz"]);
    // Une signature reste anormale dans un essai à blanc.
    expect(
      stablePlan("9.9.9", "macOS", [...paths, "bundle/macos/Celvrite.app.tar.gz.sig"]).errors,
    ).toEqual(["fichier inattendu : Celvrite.app.tar.gz.sig"]);
    // Ignorée sur macOS seulement : ailleurs, une archive reste un fichier inattendu.
    const linux = tauriFiles("9.9.9")
      .filter((f) => f.os === "Linux")
      .map((f) => `bundle/${f.tauri}`);
    expect(stablePlan("9.9.9", "Linux", [...linux, "x/Celvrite.app.tar.gz"]).errors).toEqual([
      "fichier inattendu : Celvrite.app.tar.gz",
    ]);
  });

  it("publication signée macOS : archive ET signature obligatoires", () => {
    const mac = tauriFiles("9.9.9", true).filter((f) => f.os === "macOS");
    const all = mac.map((f) => `bundle/${f.tauri}`);
    const ok = stablePlan("9.9.9", "macOS", all, true);
    expect(ok.errors).toEqual([]);
    expect(ok.ignored).toEqual([]);
    expect(ok.moves.map((m) => m.to).sort()).toEqual([
      "Celvrite-macos-universal.app.tar.gz",
      "Celvrite-macos-universal.app.tar.gz.sig",
      "Celvrite-macos-universal.dmg",
    ]);
    // Archive sans .sig (par exemple celle, non signée, de tauri-action) : refusée.
    const withoutSig = all.filter((p) => !p.endsWith(".app.tar.gz.sig"));
    expect(stablePlan("9.9.9", "macOS", withoutSig, true).errors).toEqual([
      "fichier manquant : Celvrite.app.tar.gz.sig",
    ]);
    const withoutArchive = all.filter((p) => !p.endsWith(".app.tar.gz"));
    expect(stablePlan("9.9.9", "macOS", withoutArchive, true).errors).toEqual([
      "fichier manquant : Celvrite.app.tar.gz",
    ]);
  });

  it("construction signée : une signature manquante bloque le renommage", () => {
    const linux = tauriFiles("9.9.9", true).filter((f) => f.os === "Linux");
    const all = linux.map((f) => `bundle/${f.tauri}`);
    expect(stablePlan("9.9.9", "Linux", all, true).errors).toEqual([]);
    const withoutSig = all.filter((p) => !p.endsWith(".deb.sig"));
    expect(stablePlan("9.9.9", "Linux", withoutSig, true).errors).toEqual([
      "fichier manquant : Celvrite_9.9.9_amd64.deb.sig",
    ]);
    // Sans --signed, une signature est un fichier inattendu.
    expect(stablePlan("9.9.9", "Linux", all).errors).toContain(
      "fichier inattendu : Celvrite_9.9.9_amd64.deb.sig",
    );
  });
});

describe("UR3 : update-manifest.mjs en ligne de commande", () => {
  const script = join(process.cwd(), "scripts/update-manifest.mjs");
  const run = (args: string[]) => {
    const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  };

  it("écrit latest.json vérifié ; refuse sans rien écrire au moindre défaut", () => {
    const dir = mkdtempSync(join(tmpdir(), "celvrite-manifest-"));
    try {
      const r = release();
      const rel = join(dir, "release");
      const sigs = join(dir, "signatures");
      mkdirSync(rel);
      mkdirSync(sigs);
      for (const [name, data] of r.files) writeFileSync(join(rel, name), data);
      for (const [name, sig] of r.signatures) writeFileSync(join(sigs, `${name}.sig`), sig);
      const ok = run([VERSION, rel, sigs, "--pubkey", r.key.pub]);
      expect(ok.status, ok.out).toBe(0);
      const written = JSON.parse(readFileSync(join(rel, MANIFEST_FILE), "utf8")) as Manifest;
      expect(check(r, written)).toEqual([]);
      expect(written.pub_date).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u);

      rmSync(join(rel, MANIFEST_FILE));
      writeFileSync(
        join(sigs, "Celvrite-linux-x86_64.rpm.sig"),
        r.key.sign(Buffer.from("x"), VERSION),
      );
      const ko = run([VERSION, rel, sigs, "--pubkey", r.key.pub]);
      expect(ko.status).toBe(1);
      expect(ko.out).toContain("::error::Celvrite-linux-x86_64.rpm : signature fausse");
      expect(existsSync(join(rel, MANIFEST_FILE))).toBe(false);

      // Sans --pubkey : la clé de tauri.conf.json (la vraie), qui n'a pas signé ceci.
      const real = run([VERSION, rel, sigs]);
      expect(real.status).toBe(1);
      expect(real.out).toContain(`pas par ${parsePublicKey(configuredPublicKey()).id}`);
      expect(run([VERSION, rel]).status).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("les entrées visent les fichiers de la liste exacte signée", () => {
    for (const name of Object.values(PLATFORMS)) expect(expectedFiles(true)).toContain(name);
  });
});
