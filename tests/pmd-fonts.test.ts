// P1 (0.3.0) : polices intégrées aux fichiers PMD. Sous-ensembles de Noto préparés une
// fois (scripts/subset-pmd-fonts.mjs) et versionnés : ce test vérifie qu'ils sont bien
// ceux que le script a produits (empreintes), qu'ils sont acceptables pour PMD
// (TrueType ou CFF, ni variables ni en couleur : sinon `bad-font`) et qu'ils couvrent
// tout le jeu de caractères annoncé.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FONTS_DIR, SOURCES, SUMS_FILE, sha256, sumsText } from "../scripts/subset-pmd-fonts.mjs";
import { codePoints, parseCharset, pmdFontProblems, readSfnt } from "../src/export/sfnt";
import { loadPmdFace, PMD_FACES, type PmdFaceId } from "../src/export/pmd-fonts";

const root = process.cwd();
const dir = join(root, FONTS_DIR);
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(join(dir, name)));
const charset = parseCharset(readFileSync(join(dir, "charset.txt"), "utf8"));
const readme = readFileSync(join(dir, "README.md"), "utf8");

/** Fichier produit pour chaque face de `PMD_FACES`. */
const FILE_OF: Record<PmdFaceId, string> = {
  "serif-regular": "noto-serif-regular.ttf",
  "serif-italic": "noto-serif-italic.ttf",
  "serif-bold": "noto-serif-bold.ttf",
  "serif-bold-italic": "noto-serif-bold-italic.ttf",
  "mono-regular": "noto-sans-mono-regular.ttf",
};

describe("P1 : jeu de caractères", () => {
  it("contient au moins ce que demande EsyrisX", () => {
    const has = new Set(charset);
    const required = [
      ...Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) => 0x20 + i),
      ...Array.from({ length: 0x17f - 0xa0 + 1 }, (_, i) => 0xa0 + i).filter((c) => c !== 0xad),
      0x20ac,
      0x00a0,
      0x2009,
      0x202f,
      0x2013,
      0x2014,
      ...Array.from({ length: 0x201e - 0x2018 + 1 }, (_, i) => 0x2018 + i),
      0x00ab,
      0x00bb,
      0x2026,
      0x2022,
      0x0153,
      0x0152,
    ];
    for (const c of required) expect(has.has(c), c.toString(16)).toBe(true);
  });

  it("refuse une ligne illisible ou une plage inversée", () => {
    expect(() => parseCharset("U+0041-U+0040")).toThrow(/inversée/u);
    expect(() => parseCharset("41")).toThrow(/illisible/u);
    expect(parseCharset("# rien\nU+0041 # A\n\nU+0061-U+0062")).toEqual([0x41, 0x61, 0x62]);
  });
});

describe("P1 : faces versionnées", () => {
  it("correspondent aux empreintes écrites par le script (SHA256SUMS)", () => {
    const hashes = Object.fromEntries(SOURCES.map((s) => [s.output, sha256(read(s.output))]));
    expect(readFileSync(join(dir, SUMS_FILE), "utf8")).toBe(sumsText(hashes));
  });

  it("une face par entrée de PMD_FACES, chacune produite par le script", () => {
    expect(PMD_FACES.map((f) => FILE_OF[f.id]).sort()).toEqual(SOURCES.map((s) => s.output).sort());
  });

  for (const source of SOURCES) {
    it(`${source.output} : TrueType, ni variable ni en couleur, jeu complet`, () => {
      const bytes = read(source.output);
      expect(readSfnt(bytes).outlines).toBe("truetype");
      expect(pmdFontProblems(bytes)).toEqual([]);
      const covered = codePoints(bytes);
      expect(charset.filter((c) => !covered.has(c))).toEqual([]);
      // Taille annoncée dans le README (tableau des fichiers).
      const size = bytes.length.toLocaleString("fr-FR").replace(/\s/gu, " ");
      expect(readme).toContain(size);
    });
  }

  it("le README cite chaque original (archive, chemin, SHA-256)", () => {
    for (const s of SOURCES) {
      expect(readme).toContain(s.archive);
      expect(readme).toContain(s.archiveSha256);
      expect(readme).toContain(s.member);
      expect(readme).toContain(s.sha256);
    }
  });

  it("licence OFL 1.1 copiée et crédit dans THIRD-PARTY-NOTICES.md", () => {
    const ofl = readFileSync(join(dir, "OFL.txt"), "utf8");
    expect(ofl).toContain("Copyright 2022 The Noto Project Authors");
    expect(ofl).toContain("SIL OPEN FONT LICENSE Version 1.1");
    const notices = readFileSync(join(root, "THIRD-PARTY-NOTICES.md"), "utf8");
    expect(notices).toContain("## Noto fonts");
    expect(notices).toContain("Copyright 2022 The Noto Project Authors");
  });
});

describe("P1 : chargement des faces", () => {
  for (const face of PMD_FACES) {
    it(`${face.id} : base64 identique au fichier versionné`, async () => {
      const base64 = await loadPmdFace(face.id);
      expect(Buffer.from(base64, "base64").equals(Buffer.from(read(FILE_OF[face.id])))).toBe(true);
    });
  }
});

describe("P1 : script de découpe", () => {
  it("sans dossier d'originaux : usage, code 2", () => {
    const r = spawnSync(process.execPath, [join(root, "scripts", "subset-pmd-fonts.mjs")], {
      cwd: root,
      encoding: "utf8",
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage");
  });
});
