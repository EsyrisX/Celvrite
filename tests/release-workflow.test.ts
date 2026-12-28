// R2 (phase 7, étape 5) : propriétés du workflow de publication et des scripts
// qu'il appelle. Le workflow ne peut pas être
// exécuté ici : ces tests en vérifient les règles de sécurité et de publication.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkRelease, readVersions } from "../scripts/check-release-version.mjs";
import { checkFiles, expectedFiles, SUMS_FILE, sums } from "../scripts/release-files.mjs";

const root = process.cwd();
const release = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");

/** Le texte sans les lignes de commentaire (« # ... »). */
function code(text: string): string {
  return text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
}

/** Texte d'un job (de « <nom>: » au job suivant), indentation de deux espaces. */
function job(text: string, name: string): string {
  const start = text.indexOf(`\n  ${name}:\n`);
  expect(start, `job ${name}`).toBeGreaterThan(0);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z-]+:\n/u);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

describe("release.yml : déclenchement", () => {
  const on = release.slice(release.indexOf("\non:\n"), release.indexOf("\npermissions:"));

  it("uniquement une étiquette v* poussée ou un lancement manuel", () => {
    expect(on).toMatch(/push:\n {4}tags:\n {6}- "v\*"\n/u);
    expect(on).toContain("workflow_dispatch:");
    expect(on).not.toMatch(/pull_request|branches|schedule|release:/u);
  });
});

describe("release.yml : sécurité", () => {
  it("toutes les actions sont épinglées par empreinte de commit, version en commentaire", () => {
    const uses = [...release.matchAll(/uses: (\S+)(.*)/gu)];
    expect(uses.length).toBeGreaterThan(5);
    for (const [, action, rest] of uses) {
      expect(action, action).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/u);
      expect(rest, action).toMatch(/^ # v\d+\.\d+\.\d+$/u);
    }
  });

  it("une même action est épinglée sur la même empreinte partout", () => {
    const pins = new Map<string, Set<string>>();
    for (const [, name, sha] of release.matchAll(/uses: ([^@\s]+)@([0-9a-f]{40})/gu)) {
      if (name === undefined || sha === undefined) continue;
      pins.set(name, (pins.get(name) ?? new Set()).add(sha));
    }
    for (const [name, shas] of pins) expect(shas.size, name).toBe(1);
  });

  it("lecture seule partout, écriture seulement pour le job du brouillon", () => {
    expect(release).toMatch(/\npermissions:\n {2}contents: read\n/u);
    expect(code(release).match(/contents: write/gu)).toHaveLength(1);
    expect(job(release, "draft")).toMatch(/permissions:\n {6}contents: write\n/u);
    expect(release).not.toMatch(/write-all|id-token|packages: write/u);
  });

  it("aucun secret autre que GITHUB_TOKEN", () => {
    const secrets = [...release.matchAll(/secrets\.(\w+)/gu)].map((m) => m[1]);
    expect(secrets.length).toBeGreaterThan(0);
    expect(new Set(secrets)).toEqual(new Set(["GITHUB_TOKEN"]));
  });

  it("les valeurs de l'événement ne sont jamais insérées directement dans un script", () => {
    // Elles passent par `env:` ; une ligne `run:` d'une seule commande ne contient
    // aucune expression ${{ ... }}.
    for (const [, line] of release.matchAll(/run: (.+)/gu)) {
      expect(line).not.toContain("${{");
    }
    const blocks = release.split(/run: \|\n/u).slice(1);
    for (const block of blocks) {
      const body = block.split(/\n {0,6}\S/u)[0] ?? "";
      expect(body).not.toContain("${{");
    }
  });

  it("pas de cache dans la publication, pas d'identifiants git conservés", () => {
    expect(release).not.toMatch(/rust-cache|cache: pnpm|actions\/cache/u);
    const checkouts = release.match(
      /uses: actions\/checkout@.*\n\s+with:\n\s+persist-credentials: false/gu,
    );
    expect(checkouts).toHaveLength((release.match(/actions\/checkout@/gu) ?? []).length);
  });
});

describe("release.yml : ordre des jobs et publication", () => {
  it("version, puis tests, puis construction, puis assemblage, puis brouillon", () => {
    expect(job(release, "tests")).toContain("needs: version");
    expect(job(release, "build")).toContain("needs: [version, tests]");
    expect(job(release, "assemble")).toContain("needs: [version, build]");
    expect(job(release, "draft")).toContain("needs: [version, assemble]");
    expect(job(release, "version")).toContain('node scripts/check-release-version.mjs "$REF_NAME"');
  });

  it("les tests sont ceux de ci.yml, à l'identique", () => {
    const from = "      - name: Installation des dépendances JS";
    const ciTests = job(ci, "tests");
    const relTests = job(release, "tests");
    const tail = (t: string): string => t.slice(t.indexOf(from)).trimEnd();
    expect(tail(relTests)).toBe(tail(ciTests));
    expect(relTests).toContain(
      "matrix:\n        os: [ubuntu-latest, windows-latest, macos-latest]",
    );
  });

  it("tauri-action construit sans publier, sur les trois systèmes", () => {
    const build = job(release, "build");
    expect(build).toContain("uses: tauri-apps/tauri-action@");
    expect(code(build)).not.toMatch(/tagName|releaseName|releaseId|GITHUB_TOKEN/u);
    for (const os of ["windows-latest", "ubuntu-24.04", "macos-latest"]) {
      expect(build).toContain(`- os: ${os}`);
    }
    for (const ext of [
      "nsis/*.exe",
      "msi/*.msi",
      "deb/*.deb",
      "rpm/*.rpm",
      "appimage/*.AppImage",
      "dmg/*.dmg",
    ]) {
      expect(build).toContain(ext);
    }
    expect(build).toContain("--target universal-apple-darwin");
  });

  it("brouillon uniquement, pour une étiquette poussée, nommé « Celvrite <version> »", () => {
    const draft = job(release, "draft");
    expect(draft).toContain("if: github.event_name == 'push' && github.ref_type == 'tag'");
    expect(draft).toContain('gh release create "$TAG" --draft --verify-tag');
    expect(draft).toContain('--title "Celvrite $VERSION"');
    expect(draft).toContain("--notes-file ../release-notes.md");
    expect(draft).toContain("SHA256SUMS.txt");
    expect(release).not.toMatch(/--draft=false|draft: false|gh release edit|--latest/u);
  });

  it("SHA256SUMS.txt est calculé puis revérifié sur les fichiers joints", () => {
    expect(job(release, "assemble")).toContain('node scripts/release-files.mjs "$VERSION" release');
    expect(job(release, "draft")).toContain("sha256sum --check SHA256SUMS.txt");
  });
});

describe("scripts de publication", () => {
  it("la version du dépôt est la même dans les trois fichiers", () => {
    expect(checkRelease(readVersions(root))).toBeNull();
  });

  it("l'étiquette doit être « v » + la version", () => {
    const ok = { a: "0.1.0", b: "0.1.0", c: "0.1.0" };
    expect(checkRelease(ok, "v0.1.0")).toBeNull();
    expect(checkRelease(ok, "v0.1.1")).toMatch(/ne correspond pas/u);
    expect(checkRelease(ok, "0.1.0")).toMatch(/ne correspond pas/u);
    expect(checkRelease({ a: "0.1.0", b: "0.2.0", c: "0.1.0" }, "v0.1.0")).toMatch(/différentes/u);
    expect(checkRelease({ a: "0.1.0", b: undefined, c: "0.1.0" })).toMatch(/absente/u);
  });

  it("liste exacte des fichiers : ni manquant, ni en trop", () => {
    const files = expectedFiles("0.1.0");
    expect(files).toEqual([
      "Celvrite_0.1.0_x64-setup.exe",
      "Celvrite_0.1.0_x64_en-US.msi",
      "Celvrite_0.1.0_x64_fr-FR.msi",
      "Celvrite_0.1.0_amd64.deb",
      "Celvrite-0.1.0-1.x86_64.rpm",
      "Celvrite_0.1.0_amd64.AppImage",
      "Celvrite_0.1.0_universal.dmg",
    ]);
    expect(checkFiles("0.1.0", [...files, SUMS_FILE])).toEqual([]);
    expect(checkFiles("0.1.0", files.slice(1))).toEqual([
      "fichier manquant : Celvrite_0.1.0_x64-setup.exe",
    ]);
    expect(checkFiles("0.1.0", [...files, "Celvrite_universal.app.tar.gz"])).toEqual([
      "fichier inattendu : Celvrite_universal.app.tar.gz",
    ]);
  });

  it("SHA256SUMS.txt au format de sha256sum, sur le contenu réel", () => {
    const dir = mkdtempSync(join(tmpdir(), "celvrite-release-"));
    for (const name of expectedFiles("0.1.0")) writeFileSync(join(dir, name), "abc");
    const lines = sums("0.1.0", dir).trimEnd().split("\n");
    expect(lines).toHaveLength(7);
    // SHA-256 de « abc » (FIPS 180-2).
    expect(lines[0]).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  Celvrite_0.1.0_x64-setup.exe",
    );
  });
});

describe("release.yml : paquets Linux et glibc (E3, S4, 0.1.1)", () => {
  const build = job(release, "build");
  // N4 (0.4.2) : modifié. Exécuteur ubuntu-24.04, construction dans un conteneur
  // ubuntu:22.04 (l'image ubuntu-22.04 de GitHub est retirée en 2027).
  const linux = /- os: ubuntu-24\.04\n[\s\S]*?files: \|/u.exec(build)?.[0] ?? "";
  const packages = /glibc-packages: "(\d+\.\d+)"/u.exec(linux)?.[1];
  const appimage = /glibc-appimage: "(\d+\.\d+)"/u.exec(linux)?.[1];

  it("les paquets Linux sont construits dans un conteneur ubuntu:22.04, glibc annoncée par paquet", () => {
    expect(linux).not.toBe("");
    expect(linux).toContain("container: ubuntu:22.04");
    expect(build).toContain("container: ${{ matrix.container }}");
    expect(packages).toBe("2.34");
    expect(appimage).toBe("2.35");
    expect(build).not.toContain("- os: ubuntu-latest");
    // Plus aucun exécuteur ubuntu-22.04 (retiré par GitHub le 17/04/2027).
    for (const workflow of [release, ci]) {
      expect(code(workflow)).not.toMatch(/runs-on:.*ubuntu-22\.04|- os: ubuntu-22\.04/u);
    }
  });

  it("conteneur Linux : root sans sudo, Rust par rustup, AppImage sans FUSE", () => {
    const linuxSteps = code(build);
    expect(linuxSteps).not.toContain("sudo ");
    expect(linuxSteps).toContain("DEBIAN_FRONTEND: noninteractive");
    expect(linuxSteps).toContain("https://sh.rustup.rs");
    expect(linuxSteps).toContain('APPIMAGE_EXTRACT_AND_RUN: "1"');
    // L'installation de rustup précède le réglage de la version de rust-toolchain.toml.
    expect(linuxSteps.indexOf("https://sh.rustup.rs")).toBeLessThan(
      linuxSteps.indexOf("rustup toolchain install"),
    );
  });

  it("chaque paquet est vérifié contre sa limite, après la construction, avant l'artefact", () => {
    const deb = build.indexOf('sh scripts/check-glibc.sh "$GLIBC_PACKAGES"');
    const app = build.indexOf('sh scripts/check-glibc.sh "$GLIBC_APPIMAGE"');
    expect(deb).toBeGreaterThan(build.indexOf("uses: tauri-apps/tauri-action@"));
    expect(app).toBeGreaterThan(deb);
    expect(app).toBeLessThan(build.indexOf("name: celvrite-installers-"));
    expect(build).toContain("GLIBC_PACKAGES: ${{ matrix.glibc-packages }}");
    expect(build).toContain("GLIBC_APPIMAGE: ${{ matrix.glibc-appimage }}");
    expect(build.slice(deb, app)).toContain("deb/*.deb");
    expect(build.slice(deb, app)).toContain("rpm/*.rpm");
    expect(build.slice(deb, app)).not.toContain("AppImage");
    expect(build.slice(app)).toContain("appimage/*.AppImage");
  });

  it("les tests restent ceux de ci.yml (ubuntu-latest)", () => {
    expect(job(release, "tests")).toContain("os: [ubuntu-latest, windows-latest, macos-latest]");
  });

  it("les notes de version et le README annoncent exactement les mêmes glibc", () => {
    const flat = (t: string): string => t.replaceAll("**", "").replace(/\s+/gu, " ");
    const notes = flat(readFileSync(join(root, ".github/release-notes.md"), "utf8"));
    const readme = flat(readFileSync(join(root, "README.md"), "utf8"));
    expect(notes).toContain(`.rpm\` packages need glibc ${packages ?? "?"} or later`);
    expect(notes).toContain(`AppImage needs glibc ${appimage ?? "?"} or later`);
    expect(readme).toContain(`\`.deb\` and \`.rpm\`: glibc ${packages ?? "?"} or later`);
    expect(readme).toContain(`AppImage: glibc ${appimage ?? "?"} or later`);
    // Aucune autre version de glibc annoncée (ancienne formulation commune).
    for (const text of [notes, readme]) {
      const all = [...text.matchAll(/glibc (\d+\.\d+)/gu)].map((m) => m[1]);
      expect(new Set(all)).toEqual(new Set([packages, appimage]));
    }
    expect(notes).not.toMatch(/any distribution/iu);
  });
});
