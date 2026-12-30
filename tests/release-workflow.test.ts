// R2 (phase 7, étape 5) : propriétés du workflow de publication et des scripts
// qu'il appelle. Le workflow ne peut pas être
// exécuté ici : ces tests en vérifient les règles de sécurité et de publication.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkRelease, readVersions } from "../scripts/check-release-version.mjs";
import {
  checkFiles,
  expectedFiles,
  stablePlan,
  SUMS_FILE,
  sums,
  tauriFiles,
} from "../scripts/release-files.mjs";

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

  it("aucun secret autre que GITHUB_TOKEN, et la clé de signature pour le seul job build", () => {
    // UR4 (0.5.1) : modifié. La clé de signature des mises à jour (environnement
    // « release », étiquettes v* seulement) s'ajoute, uniquement dans le job build.
    const secrets = [...release.matchAll(/secrets\.(\w+)/gu)].map((m) => m[1]);
    expect(secrets.length).toBeGreaterThan(0);
    expect(new Set(secrets)).toEqual(
      new Set(["GITHUB_TOKEN", "TAURI_SIGNING_PRIVATE_KEY", "TAURI_SIGNING_PRIVATE_KEY_PASSWORD"]),
    );
    for (const name of ["version", "tests", "assemble", "draft"]) {
      expect(job(release, name), name).not.toMatch(/secrets\.TAURI_/u);
    }
    expect(job(release, "draft")).toContain("secrets.GITHUB_TOKEN");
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
    // R1 (0.5.0) : modifié. Sous-commande `check`, sans version : noms stables (D11).
    expect(job(release, "assemble")).toContain("node scripts/release-files.mjs check release");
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

  // R1 (0.5.0) : modifié. Noms stables, sans numéro de version (D11), pour
  // releases/latest/download/<nom> ; plus de paramètre de version.
  it("liste exacte des fichiers : ni manquant, ni en trop", () => {
    const files = expectedFiles();
    expect(files).toEqual([
      "Celvrite-windows-x64-setup.exe",
      "Celvrite-windows-x64-en-US.msi",
      "Celvrite-windows-x64-fr-FR.msi",
      "Celvrite-linux-amd64.deb",
      "Celvrite-linux-x86_64.rpm",
      "Celvrite-linux-amd64.AppImage",
      "Celvrite-macos-universal.dmg",
    ]);
    expect(checkFiles([...files, SUMS_FILE])).toEqual([]);
    expect(checkFiles(files.slice(1))).toEqual([
      "fichier manquant : Celvrite-windows-x64-setup.exe",
    ]);
    expect(checkFiles([...files, "Celvrite_universal.app.tar.gz"])).toEqual([
      "fichier inattendu : Celvrite_universal.app.tar.gz",
    ]);
    // Un ancien nom (avec version) n'est plus accepté.
    expect(checkFiles([...files.slice(1), "Celvrite_0.5.0_x64-setup.exe"])).toEqual([
      "fichier manquant : Celvrite-windows-x64-setup.exe",
      "fichier inattendu : Celvrite_0.5.0_x64-setup.exe",
    ]);
  });

  // R1 (0.5.0) : modifié. Mêmes empreintes, sous les noms stables.
  it("SHA256SUMS.txt au format de sha256sum, sur le contenu réel", () => {
    const dir = mkdtempSync(join(tmpdir(), "celvrite-release-"));
    for (const name of expectedFiles()) writeFileSync(join(dir, name), "abc");
    const lines = sums(dir).trimEnd().split("\n");
    expect(lines).toHaveLength(7);
    // SHA-256 de « abc » (FIPS 180-2).
    expect(lines[0]).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  Celvrite-windows-x64-setup.exe",
    );
  });
});

describe("R1 (0.5.0, D11) : noms stables des installateurs", () => {
  const V = "0.5.0";
  const bundle = "src-tauri/target/release/bundle";
  const windows = [
    `${bundle}/nsis/Celvrite_${V}_x64-setup.exe`,
    `${bundle}/msi/Celvrite_${V}_x64_en-US.msi`,
    `${bundle}/msi/Celvrite_${V}_x64_fr-FR.msi`,
  ];
  const linux = [
    `${bundle}/deb/Celvrite_${V}_amd64.deb`,
    `${bundle}/rpm/Celvrite-${V}-1.x86_64.rpm`,
    `${bundle}/appimage/Celvrite_${V}_amd64.AppImage`,
  ];
  const macos = [
    `src-tauri/target/universal-apple-darwin/release/bundle/dmg/Celvrite_${V}_universal.dmg`,
  ];

  it("chaque nom de Tauri a un nom stable, et les trois systèmes les couvrent tous", () => {
    const all = tauriFiles(V);
    expect(all.map((f) => f.stable)).toEqual(expectedFiles());
    const moved = [
      ...stablePlan(V, "Windows", windows).moves,
      ...stablePlan(V, "Linux", linux).moves,
      ...stablePlan(V, "macOS", macos).moves,
    ];
    expect(moved.map((m) => m.to)).toEqual(expectedFiles());
    expect(moved[0]).toEqual({ from: windows[0], to: "Celvrite-windows-x64-setup.exe" });
    expect(moved[4]).toEqual({ from: linux[1], to: "Celvrite-linux-x86_64.rpm" });
  });

  // Fautes introduites : chacune bloque le renommage entier (aucun déplacement).
  it("refuse un fichier manquant", () => {
    // UR6 (0.5.1) : modifié. Le résultat dit aussi les fichiers laissés de côté
    // (`ignored`, essai à blanc macOS seulement) : aucun ici.
    expect(stablePlan(V, "Linux", linux.slice(0, 2))).toEqual({
      moves: [],
      ignored: [],
      errors: [`fichier manquant : Celvrite_${V}_amd64.AppImage`],
    });
  });

  it("refuse un fichier en double (même nom dans deux dossiers)", () => {
    const twice = [...windows, `${bundle}/autre/Celvrite_${V}_x64_en-US.msi`];
    // UR6 (0.5.1) : modifié. `ignored` ajouté au résultat (vide ici).
    expect(stablePlan(V, "Windows", twice)).toEqual({
      moves: [],
      ignored: [],
      errors: [`fichier en double : Celvrite_${V}_x64_en-US.msi`],
    });
  });

  it("refuse un nom inattendu (autre version, autre format, autre système)", () => {
    expect(
      stablePlan(V, "Windows", [...windows, `${bundle}/msi/Celvrite_${V}_x64_de-DE.msi`]).errors,
    ).toEqual([`fichier inattendu : Celvrite_${V}_x64_de-DE.msi`]);
    const old = linux.map((p) => p.replace(V, "0.4.2"));
    expect(stablePlan(V, "Linux", old).errors).toEqual([
      "fichier inattendu : Celvrite_0.4.2_amd64.deb",
      "fichier inattendu : Celvrite-0.4.2-1.x86_64.rpm",
      "fichier inattendu : Celvrite_0.4.2_amd64.AppImage",
      `fichier manquant : Celvrite_${V}_amd64.deb`,
      `fichier manquant : Celvrite-${V}-1.x86_64.rpm`,
      `fichier manquant : Celvrite_${V}_amd64.AppImage`,
    ]);
    expect(stablePlan(V, "macOS", [...macos, ...linux]).errors).toHaveLength(3);
    expect(stablePlan(V, "FreeBSD", macos).errors).toEqual(["système inconnu : FreeBSD"]);
  });

  it("release.yml renomme après la construction, avant glibc et l'artefact", () => {
    const build = job(release, "build");
    // UR4 (0.5.1) : modifié. `--signed` est ajouté pour une publication signée.
    const rename = build.indexOf(
      'node scripts/release-files.mjs stable "${mode[@]}" "$VERSION" "$RUNNER_SYSTEM" installers $FILES',
    );
    expect(rename).toBeGreaterThan(build.indexOf("uses: tauri-apps/tauri-action@"));
    expect(rename).toBeLessThan(build.indexOf("sh scripts/check-glibc.sh"));
    expect(build).toContain("FILES: ${{ matrix.files }}");
    expect(build).toContain("RUNNER_SYSTEM: ${{ runner.os }}");
    expect(build).toContain("VERSION: ${{ needs.version.outputs.version }}");
    // L'artefact ne contient que le dossier des noms stables.
    expect(build).toContain("path: installers/");
    expect(build).not.toContain("path: ${{ matrix.files }}");
  });
});

describe("UR4 (0.5.1) : release signée, essai à blanc sans secrets", () => {
  const version = job(release, "version");
  const build = job(release, "build");
  const assemble = job(release, "assemble");

  it("signée seulement pour une étiquette poussée, décidé par l'événement (jamais par les secrets)", () => {
    expect(version).toContain("signed: ${{ steps.mode.outputs.signed }}");
    expect(version).toContain('if [ "$EVENT" = "push" ] && [ "$REF_TYPE" = "tag" ]; then');
    expect(code(version)).not.toMatch(/secrets\./u);
    // Le résumé du run dit clairement un essai à blanc.
    expect(version).toContain("Essai à blanc : SANS signature ni latest.json");
  });

  it("environnement « release » pour le seul job build, et seulement s'il est signé", () => {
    expect(build).toContain(
      "environment: ${{ needs.version.outputs.signed == 'true' && 'release' || '' }}",
    );
    expect(code(release).match(/^\s+environment:/gmu)).toHaveLength(1);
  });

  it("étiquette sans clé : échec avant toute construction, sans afficher la clé", () => {
    const check = build.indexOf("- name: Clé de signature présente (publication)");
    const tauri = build.indexOf("- name: Construction (tauri-action)");
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(tauri);
    const step = build.slice(check, tauri);
    expect(step).toContain("if: needs.version.outputs.signed == 'true'");
    expect(step).toContain('if [ -z "$TAURI_SIGNING_PRIVATE_KEY" ]; then');
    expect(step).toContain("exit 1");
    expect(code(step)).not.toMatch(/echo[^\n]*\$TAURI_SIGNING/u);
  });

  it("essai à blanc : tauri.unsigned.json (ni clé ni signature) ; étiquette : signatures", () => {
    expect(build).toContain(
      "args: ${{ needs.version.outputs.signed != 'true' && '--config src-tauri/tauri.unsigned.json' || '' }} ${{ matrix.args }}",
    );
    for (const sig of [
      "nsis/*.exe.sig",
      "deb/*.deb.sig",
      "rpm/*.rpm.sig",
      "appimage/*.AppImage.sig",
      "macos/*.app.tar.gz",
      "macos/*.app.tar.gz.sig",
    ]) {
      expect(build).toContain(sig);
    }
    expect(build).not.toContain("*.msi.sig");
    expect(build).toContain("shopt -s nullglob");
    expect(build).toContain('[ "$SIGNED" = "true" ] && mode=(--signed)');
  });

  it("latest.json écrit et vérifié pour une étiquette ; aucune signature dans un essai à blanc", () => {
    const manifest = assemble.indexOf("- name: latest.json (publication signée)");
    const list = assemble.indexOf("- name: Liste exacte des fichiers et SHA256SUMS.txt");
    expect(manifest).toBeGreaterThan(0);
    // latest.json avant SHA256SUMS.txt, qui le couvre.
    expect(manifest).toBeLessThan(list);
    expect(assemble).toContain('node scripts/update-manifest.mjs "$VERSION" release signatures');
    expect(assemble).toContain("node scripts/release-files.mjs check --signed release");
    expect(assemble).toContain("::error::signature inattendue dans un essai à blanc");
    // Les .sig sortent de la release : jamais publiés (décision 6).
    expect(assemble).toContain("-name '*.sig' -exec mv -n -t signatures {} +");
  });

  it("brouillon seulement pour une publication signée, latest.json compris", () => {
    const draft = job(release, "draft");
    expect(draft).toContain("&& needs.version.outputs.signed == 'true'");
    expect(draft).toContain("grep -q '  latest.json$' SHA256SUMS.txt");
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
    // V5 (0.5.0) : modifié. rustup-init vérifié remplace le script sh.rustup.rs
    // (contrôles détaillés dans le test suivant).
    expect(linuxSteps).not.toContain("sh.rustup.rs");
    expect(linuxSteps).toContain('APPIMAGE_EXTRACT_AND_RUN: "1"');
    // L'installation de rustup précède le réglage de la version de rust-toolchain.toml.
    expect(linuxSteps.indexOf("/tmp/rustup-init -y")).toBeLessThan(
      linuxSteps.indexOf("rustup toolchain install"),
    );
  });

  it("V5 (0.5.0) : rustup-init à une version fixée, SHA-256 vérifié avant l'exécution", () => {
    const linuxSteps = code(build);
    expect(linuxSteps).toContain('RUSTUP_VERSION: "1.29.4"');
    expect(linuxSteps).toMatch(/RUSTUP_INIT_SHA256: [0-9a-f]{64}\n/u);
    expect(linuxSteps).toContain(
      "RUSTUP_INIT_SHA256: dd881cd289f588cae10e098b675fe77e2dc66cba7246a2ef2381f33a0f363c13",
    );
    const download = linuxSteps.indexOf(
      '"https://static.rust-lang.org/rustup/archive/${RUSTUP_VERSION}/x86_64-unknown-linux-gnu/rustup-init"',
    );
    const verify = linuxSteps.indexOf(
      'echo "${RUSTUP_INIT_SHA256}  /tmp/rustup-init" | sha256sum --check --strict',
    );
    const run = linuxSteps.indexOf(
      "/tmp/rustup-init -y --profile minimal --default-toolchain none",
    );
    expect(download).toBeGreaterThan(0);
    expect(verify).toBeGreaterThan(download);
    expect(linuxSteps.indexOf("chmod +x /tmp/rustup-init")).toBeGreaterThan(verify);
    expect(run).toBeGreaterThan(verify);
    // `run: |` : bash avec -e (pipefail compris) ; un échec de sha256sum arrête l'étape.
    // Aucun téléchargement exécuté sans contrôle, dans aucun workflow : pas de
    // « … | sh » (même sur la ligne suivante), sauf l'indicateur de bloc « run: | ».
    const pipedToShell = /(?<!:[ \t]*)\|\s*(?:ba)?sh\s/u;
    expect("curl -sSf https://sh.rustup.rs |\n            sh -s -- -y").toMatch(pipedToShell);
    expect("run: |\n  sh scripts/check-glibc.sh").not.toMatch(pipedToShell);
    for (const workflow of [release, ci]) {
      expect(code(workflow)).not.toMatch(pipedToShell);
    }
  });

  it("chaque paquet est vérifié contre sa limite, après la construction, avant l'artefact", () => {
    const deb = build.indexOf('sh scripts/check-glibc.sh "$GLIBC_PACKAGES"');
    const app = build.indexOf('sh scripts/check-glibc.sh "$GLIBC_APPIMAGE"');
    expect(deb).toBeGreaterThan(build.indexOf("uses: tauri-apps/tauri-action@"));
    expect(app).toBeGreaterThan(deb);
    expect(app).toBeLessThan(build.indexOf("name: celvrite-installers-"));
    expect(build).toContain("GLIBC_PACKAGES: ${{ matrix.glibc-packages }}");
    expect(build).toContain("GLIBC_APPIMAGE: ${{ matrix.glibc-appimage }}");
    // R1 (0.5.0) : modifié. Les paquets sont vérifiés sous leur nom stable.
    expect(build.slice(deb, app)).toContain("installers/Celvrite-linux-amd64.deb");
    expect(build.slice(deb, app)).toContain("installers/Celvrite-linux-x86_64.rpm");
    expect(build.slice(deb, app)).not.toContain("AppImage");
    expect(build.slice(app)).toContain("installers/Celvrite-linux-amd64.AppImage");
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
