// R3 (phase 7, étape 5) puis S3 (0.1.1) : notes de version. Modèle commun
// (.github/release-notes.md) et section « What's new » propre à chaque version
// (.github/whats-new/<version>.md), assemblés par scripts/release-notes.mjs dans
// release.yml.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { expectedFiles, SUMS_FILE, tauriFiles } from "../scripts/release-files.mjs";
import { renderNotes, whatsNewPath } from "../scripts/release-notes.mjs";

const root = process.cwd();
const template = readFileSync(join(root, ".github/release-notes.md"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string };
const WHATS_NEW = join(root, ".github/whats-new");

/**
 * Version à publier : l'entrée « non publiée » en tête du CHANGELOG si elle existe
 * (F2 : ajouté quand les fichiers de version disaient encore 0.1.2 ; depuis S1 de
 * l'étape 3, les deux donnent 0.2.0), sinon la version du dépôt.
 *
 * R3 (0.3.0) : l'entrée « non publiée » s'écrit au fil des étapes, AVANT les notes,
 * qui viennent à l'étape de sortie avec la version. Tant que la version du dépôt ne
 * l'a pas atteinte et que ses notes n'existent pas, ce sont les notes de la version du
 * dépôt (la dernière publiée) qui sont testées. Dès que la version du dépôt est celle
 * de l'entrée, ses notes sont obligatoires (premier test ci-dessous) ; release.yml
 * refuse aussi de publier sans elles.
 */
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const unpublished = /\n## \[(\d+\.\d+\.\d+)\] - non publiée\n/u.exec(changelog)?.[1] ?? null;
const next =
  unpublished !== null &&
  (unpublished === pkg.version || existsSync(join(root, whatsNewPath(unpublished))))
    ? unpublished
    : pkg.version;

function notesFor(version: string): string {
  return renderNotes(template, version, readFileSync(join(root, whatsNewPath(version)), "utf8"));
}
/** Texte suivi, sans retours à la ligne ni gras, pour chercher des phrases. */
function prose(text: string): string {
  return text.replaceAll("**", "").replace(/\s+/gu, " ");
}

/**
 * R1 (0.5.0) : propositions de notes des versions déjà publiées (docs/NOTES-VERSION-*).
 * Elles ont été assemblées avec le modèle de l'époque (noms avec version) : elles ne
 * changent pas. On vérifie l'en-tête, la section « What's new » de la version mot pour
 * mot, et chaque nom de fichier d'origine (tauriFiles), sans aucun nom stable.
 */
function publishedProposal(version: string): void {
  const proposal = readFileSync(join(root, `docs/NOTES-VERSION-${version}.md`), "utf8");
  expect(proposal.startsWith(`<!--\nProposition de notes de version de la ${version}`)).toBe(true);
  const whatsNew = readFileSync(join(root, whatsNewPath(version)), "utf8").trim();
  expect(proposal).toContain(`## What's new in ${version}\n\n${whatsNew}\n`);
  for (const f of tauriFiles(version)) expect(proposal).toContain(f.tauri);
  for (const name of expectedFiles()) expect(proposal).not.toContain(name);
}

describe("notes de version : modèle commun (R3, S3)", () => {
  const notes = notesFor(next);

  it("la version à publier a sa section « What's new », et aucun marqueur n'est oublié", () => {
    expect(existsSync(join(root, whatsNewPath(next)))).toBe(true);
    expect(notes).not.toContain("{{");
    expect(notes).not.toContain("<!--");
    expect(notes).toContain(`## What's new in ${next}`);
    expect(() => renderNotes("{{AUTRE}}", "0.1.0", "x")).toThrow(/marqueur/u);
    expect(() => renderNotes(template, "0.1.0", "  \n")).toThrow(/vide/u);
  });

  it("le modèle ne parle d'aucune version en particulier", () => {
    const text = prose(template);
    expect(text).not.toMatch(/first (public )?release|MarkLite|after this release/iu);
    expect(text).not.toMatch(/\d+\.\d+\.\d+/u);
  });

  it("nomme chaque fichier joint, et SHA256SUMS.txt", () => {
    // R1 (0.5.0) : modifié. Noms stables, sans version (D11).
    // UR3 (0.5.1) : modifié. Publication signée : aussi l'archive de mise à jour de
    // macOS et latest.json, dits inutiles à télécharger.
    for (const name of expectedFiles(true)) expect(notes).toContain(name);
    expect(notes).not.toMatch(/Celvrite_\d|Celvrite-\d/u);
    expect(notes).toContain(SUMS_FILE);
  });

  it("contient les avertissements, la vérification et la mise à jour", () => {
    for (const text of [
      "SmartScreen",
      "More info",
      "Run anyway",
      "SignPath",
      "Gatekeeper",
      "not signed and not notarized",
      "not been tested by hand",
      "Get-FileHash",
      "sha256sum --check",
      "shasum -a 256",
      "Upgrading from",
      "recent files",
      "recovery copies",
    ]) {
      expect(prose(notes), text).toContain(text);
    }
  });

  it("liens vers le dépôt Celvrite, figés sur l'étiquette de la version", () => {
    expect(notes).toContain(`https://github.com/EsyrisX/Celvrite/blob/v${next}/CHANGELOG.md`);
    expect(notes).not.toMatch(/MarkLite\/|marklite\//iu);
  });
});

describe("notes de version : sections « What's new » (S3)", () => {
  const versions = readdirSync(WHATS_NEW)
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3));

  it("une section par version, nommée par son numéro", () => {
    expect(versions).toContain("0.1.0");
    expect(versions).toContain("0.1.1");
    for (const v of versions) expect(v).toMatch(/^\d+\.\d+\.\d+$/u);
  });

  it("seule la 0.1.0 se présente comme la première publication", () => {
    for (const v of versions) {
      const text = prose(readFileSync(join(WHATS_NEW, `${v}.md`), "utf8"));
      if (v === "0.1.0") expect(text).toMatch(/first public release/u);
      else expect(text, v).not.toMatch(/first (public )?release/iu);
    }
  });

  it("0.1.0 : nouveautés de la première version et mise à jour depuis MarkLite", () => {
    const notes = prose(notesFor("0.1.0"));
    for (const text of ["Two editing modes", "Upgrading from MarkLite", "uninstall MarkLite"]) {
      expect(notes, text).toContain(text);
    }
  });

  it("0.1.1 : version de maintenance, paquets Linux", () => {
    const notes = prose(notesFor("0.1.1"));
    expect(notes).toContain("Maintenance release");
    expect(notes).toContain("Ubuntu 22.04");
    expect(notes).not.toMatch(/first (public )?release|MarkLite/u);
  });

  it("0.1.2 abandonnée : plus de section ; 0.2.0 : renommage en Celvrite", () => {
    expect(versions).not.toContain("0.1.2");
    const notes = prose(notesFor("0.2.0"));
    expect(notes).toContain("Velin is now called Celvrite.");
    expect(notes).toContain("The installers of this release are not signed yet.");
    for (const text of ["Code signing policy", "Privacy", "Uninstalling"])
      expect(notes).toContain(text);
  });

  it("F2 : 0.2.0 : « Upgrading from Velin » remplace la mise à jour générique", () => {
    const raw = notesFor("0.2.0");
    const notes = prose(raw);
    expect(raw).toContain("\n## Upgrading from Velin\n");
    expect(raw).not.toContain("## Upgrading from an earlier version");
    expect(notes).toContain(
      "Celvrite is a new application (new identifier): its installer does not replace Velin",
    );
    for (const step of [
      "1. Close Velin first",
      "2. Install Celvrite and start it once: the recent files and the recovery copies of Velin are copied",
      "settings (theme, font, size, zoom, default mode, auto save, language) start from the defaults",
      "3. Then uninstall Velin",
    ]) {
      expect(notes, step).toContain(step);
    }
  });

  it("F2 : sans section propre, la mise à jour générique reste (versions suivantes)", () => {
    const later = prose(renderNotes(template, "9.9.9", "Maintenance release."));
    expect(later).toContain("## Upgrading from an earlier version");
    expect(later).toContain("Install the new version over the previous one");
    for (const v of ["0.1.0", "0.1.1"]) {
      expect(notesFor(v), v).toContain("## Upgrading from an earlier version");
    }
    expect(template).toContain("<!-- upgrading:start -->");
    expect(template).toContain("<!-- upgrading:end -->");
  });
});

describe("F3 (0.2.0) : fermer Velin avant le premier lancement de Celvrite", () => {
  const reason =
    "Close Velin first: otherwise a recovery copy that Velin writes while it is still running would also be taken over by Celvrite.";

  it("dans les notes de la 0.2.0, en première étape", () => {
    const notes = prose(notesFor("0.2.0"));
    expect(notes).toContain(`1. ${reason}`);
  });

  it("dans le README, section « Upgrading from Velin » de l'installation", () => {
    const readme = readFileSync(join(root, "README.md"), "utf8");
    const start = readme.indexOf("\n### Upgrading from Velin\n");
    expect(start).toBeGreaterThan(readme.indexOf("\n## Installation\n"));
    const part = prose(readme.slice(start, readme.indexOf("\n### ", start + 1)));
    expect(part).toContain(`1. ${reason}`);
    expect(part).toContain("3. Then uninstall the former Velin");
  });
});

describe("S3 (0.2.0) : notes de la version à publier", () => {
  const notes = notesFor(pkg.version);
  const readme = readFileSync(join(root, "README.md"), "utf8");
  /** Ancres GitHub des titres du README (minuscules, espaces en tirets). */
  const anchors = new Set(
    [...readme.matchAll(/^#{1,6} (.+)$/gmu)].map((m) =>
      (m[1] ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9 -]/gu, "")
        .replaceAll(" ", "-"),
    ),
  );
  const links = [...notes.matchAll(/https:\/\/github\.com\/[^\s)>]+/gu)].map((m) => m[0]);

  it("la version du dépôt est celle de l'entrée « non publiée » du CHANGELOG", () => {
    expect(pkg.version).toBe(next);
  });

  it("tous les liens visent le dépôt renommé EsyrisX/Celvrite, à l'étiquette de la version", () => {
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toMatch(/^https:\/\/github\.com\/EsyrisX\/Celvrite(?:[#/]|$)/u);
      if (link.includes("/blob/")) {
        expect(link).toContain(`/blob/v${pkg.version}/`);
      }
    }
  });

  it("chaque ancre du README citée par les notes existe", () => {
    const cited = links.map((l) => l.split("#")[1]).filter((a): a is string => a !== undefined);
    expect(cited.length).toBeGreaterThan(0);
    for (const anchor of cited) {
      expect(anchors).toContain(anchor);
    }
  });

  it("les fichiers cités par les liens /blob/ existent dans le dépôt", () => {
    for (const link of links.filter((l) => l.includes("/blob/"))) {
      const file = link.split(`/blob/v${pkg.version}/`)[1]?.split("#")[0] ?? "";
      expect(existsSync(join(root, file)), file).toBe(true);
    }
  });
});

describe("S3 (0.3.0) : notes de l'export PMD", () => {
  const raw = notesFor("0.3.0");
  const notes = prose(raw);

  it("annonce l'export PMD, le brouillon, les pertes, les refus et la taille", () => {
    for (const text of [
      "Export to Portable Markdown.",
      "[Portable Markdown](https://portablemarkdown.com)",
      "one of the first editors to write this format",
      "PMD 0.1, which is still a draft and may change",
      "commit `aad68c6`",
      "commit `d2d8b89`",
      "Export as PMD 0.1 (draft)…",
      "formulas and diagrams are kept as source text, footnotes become plain text",
      "GIF, WebP, BMP, ICO, AVIF, and SVG without dimensions",
      "emoji, arrows",
      "more than 32 levels deep",
      "about 75 KB for each face used",
      "`.pmd` files cannot be opened in Celvrite yet (planned for version 0.4.0)",
    ]) {
      expect(notes, text).toContain(text);
    }
  });

  it("garde la mise à jour générique et renvoie les utilisateurs de Velin vers la 0.2.0", () => {
    expect(raw).toContain("## Upgrading from an earlier version");
    expect(raw).not.toMatch(/^## Upgrading from Velin/mu);
    expect(notes).toContain(
      "[notes of version 0.2.0](https://github.com/EsyrisX/Celvrite/releases/tag/v0.2.0)",
    );
  });
});

describe("X6 (0.4.0) : notes de l'ouverture des fichiers PMD", () => {
  const raw = notesFor("0.4.0");
  const notes = prose(raw);

  it("annonce l'ouverture, l'aperçu, l'enregistrement, les exports et les limites", () => {
    for (const text of [
      "Open, edit and export Portable Markdown files.",
      "[Portable Markdown](https://portablemarkdown.com)",
      "PMD 0.1 is still a draft and may change",
      "commit `d2d8b89`",
      "never change a single byte of the file",
      "nothing is written",
      "the same PDF as `pmd pdf`",
      "it never replaces an existing file of that name",
      "formatted mode is not available for PMD files yet",
      "read-only",
    ]) {
      expect(notes, text).toContain(text);
    }
    expect(notes).not.toContain("cannot be opened in Celvrite yet");
  });

  it("garde la mise à jour générique et renvoie les utilisateurs de Velin vers la 0.2.0", () => {
    expect(raw).toContain("## Upgrading from an earlier version");
    expect(notes).toContain(
      "[notes of version 0.2.0](https://github.com/EsyrisX/Celvrite/releases/tag/v0.2.0)",
    );
  });

  // R1 (0.5.0) : modifié. Le modèle donne désormais les noms stables (D11) ; cette
  // version est publiée et garde ses noms d'origine : voir publishedProposal.
  it("la proposition de docs/ est celle que release.yml a assemblée à la publication", () => {
    publishedProposal("0.4.0");
  });
});

describe("M2 (0.4.1) : notes de la version de maintenance", () => {
  const raw = notesFor("0.4.1");
  const notes = prose(raw);

  it("annonce la correction et la documentation, avec les mots du site", () => {
    for (const text of [
      "Maintenance release.",
      "kept as text, with no effect",
      "embedded images, style, fonts, form values, comments, signature",
      "associate `.pmd` files",
    ]) {
      expect(notes, text).toContain(text);
    }
    expect(raw).toContain("## Upgrading from an earlier version");
  });

  // R1 (0.5.0) : modifié. Le modèle donne désormais les noms stables (D11) ; cette
  // version est publiée et garde ses noms d'origine : voir publishedProposal.
  it("la proposition de docs/ est celle que release.yml a assemblée à la publication", () => {
    publishedProposal("0.4.1");
  });
});

describe("N5 (0.4.2) : notes de la version de maintenance", () => {
  const raw = notesFor("0.4.2");
  const notes = prose(raw);

  it("annonce la construction en conteneur, mêmes glibc, et les actions épinglées", () => {
    for (const text of [
      "Maintenance release.",
      "Nothing changes in the application itself",
      "glibc 2.34 or later for the `.deb` and `.rpm` packages",
      "glibc 2.35 or later for the AppImage",
      "pinned to an exact version",
    ]) {
      expect(notes, text).toContain(text);
    }
    expect(raw).toContain("## Upgrading from an earlier version");
  });

  // R1 (0.5.0) : modifié. Le modèle donne désormais les noms stables (D11) ; cette
  // version est publiée et garde ses noms d'origine : voir publishedProposal.
  it("la proposition de docs/ est celle que release.yml a assemblée à la publication", () => {
    publishedProposal("0.4.2");
  });
});

describe("V3 (0.5.0) : notes du nouvel export PDF", () => {
  const raw = notesFor("0.5.0");
  const notes = prose(raw);

  it("annonce le PDF sur les trois systèmes, Imprimer…, pertes, refus, polices, notes", () => {
    for (const text of [
      "Export to PDF on Windows, Linux and macOS.",
      "without the print window",
      "A4 or Letter pages",
      "bookmarks for the headings, working links and text you can select and search",
      "Cancel writes nothing",
      "right-to-left text (Hebrew, Arabic) is not supported yet",
      "Print… (Windows)",
      "Greek and Cyrillic",
      "Footnotes",
      "alternative text",
    ]) {
      expect(notes, text).toContain(text);
    }
  });

  it("une phrase pour ceux qui viennent de la 0.4.x : noms changés, version dans « À propos »", () => {
    expect(notes).toContain(
      "Coming from 0.4.x? The installer names no longer contain the version number",
    );
    expect(notes).toContain("About Celvrite, at the bottom of Settings");
    for (const name of expectedFiles()) expect(raw).toContain(name);
    expect(raw).not.toMatch(/Celvrite_\d|Celvrite-\d/u);
  });

  // UR3 (0.5.1) : modifié. La 0.5.0 est publiée, ses notes ne changent pas ; depuis, le
  // modèle a gagné un seul paragraphe (fichiers des mises à jour automatiques, qui
  // n'existaient pas en 0.5.0). La proposition est le rendu actuel sans ce paragraphe.
  it("la proposition de docs/ est ce que release.yml a assemblé (modèle de la 0.5.0)", () => {
    const proposal = readFileSync(join(root, "docs/NOTES-VERSION-0.5.0.md"), "utf8");
    expect(proposal.startsWith("<!--\nProposition de notes de version de la 0.5.0")).toBe(true);
    const added =
      "\n`Celvrite-macos-universal.app.tar.gz` and `latest.json` are used by automatic updates\n" +
      "(see the Privacy section of the README): you do not need to download them.\n";
    expect(raw).toContain(added);
    expect(proposal.endsWith(raw.replace(added, ""))).toBe(true);
  });
});
