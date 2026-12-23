/**
 * P1 / P2 (0.3.0) : lecture minimale d'un fichier de police TrueType / OpenType
 * (format « sfnt »), sans dépendance : répertoire des tables et caractères couverts
 * (table `cmap`, formats 4 et 12).
 *
 * Sert à deux choses :
 * - vérifier les polices intégrées aux fichiers PMD (contours TrueType ou CFF, police
 *   non variable, sans couleur : sinon `bad-font` selon LAYOUT.md 3.5) ;
 * - savoir, à l'export, si chaque caractère du document a un glyphe dans la face qui
 *   l'affichera (sinon `missing-glyph` au rendu : l'export est refusé).
 *
 * Écrit en TypeScript « effaçable » (aucune syntaxe propre à TS au-delà des types) :
 * `scripts/subset-pmd-fonts.mjs` l'importe aussi directement (Node 22.18 ou plus).
 */

/** Une table du fichier : étiquette de 4 caractères, début et longueur. */
export interface SfntTable {
  readonly tag: string;
  readonly offset: number;
  readonly length: number;
}

export interface SfntInfo {
  /** `truetype` (contours `glyf`) ou `cff` (en-tête `OTTO`). */
  readonly outlines: "truetype" | "cff";
  readonly tables: ReadonlyMap<string, SfntTable>;
}

/** Tables d'une police variable ou en couleur : refusées par PMD (`bad-font`). */
export const FORBIDDEN_TABLES: readonly string[] = [
  "fvar",
  "gvar",
  "CFF2",
  "COLR",
  "CPAL",
  "CBDT",
  "CBLC",
  "sbix",
  "SVG ",
];

function tag(view: DataView, at: number): string {
  return String.fromCharCode(
    view.getUint8(at),
    view.getUint8(at + 1),
    view.getUint8(at + 2),
    view.getUint8(at + 3),
  );
}

/** Lit l'en-tête et le répertoire des tables ; lève une erreur si ce n'est pas un sfnt. */
export function readSfnt(bytes: Uint8Array): SfntInfo {
  if (bytes.length < 12) throw new Error("police trop courte");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(0);
  let outlines: SfntInfo["outlines"];
  if (version === 0x00010000 || version === 0x74727565 /* « true » */) outlines = "truetype";
  else if (version === 0x4f54544f /* « OTTO » */) outlines = "cff";
  else throw new Error("ni TrueType ni OpenType (collection, WOFF ou autre format)");
  const count = view.getUint16(4);
  if (12 + count * 16 > bytes.length) throw new Error("répertoire des tables tronqué");
  const tables = new Map<string, SfntTable>();
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16;
    const entry = {
      tag: tag(view, at),
      offset: view.getUint32(at + 8),
      length: view.getUint32(at + 12),
    };
    if (entry.offset + entry.length > bytes.length) throw new Error(`table ${entry.tag} tronquée`);
    tables.set(entry.tag, entry);
  }
  if (outlines === "truetype" && !tables.has("glyf")) throw new Error("table glyf absente");
  if (outlines === "cff" && !tables.has("CFF ")) throw new Error("table CFF absente");
  return { outlines, tables };
}

/** Raisons pour lesquelles PMD refuserait cette police (liste vide : acceptée). */
export function pmdFontProblems(bytes: Uint8Array): string[] {
  let info: SfntInfo;
  try {
    info = readSfnt(bytes);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  return FORBIDDEN_TABLES.filter((t) => info.tables.has(t)).map((t) => `table ${t.trim()}`);
}

/**
 * Caractères (points de code) qui ont un glyphe : sous-table `cmap` Unicode de format
 * 12 si elle existe, sinon de format 4. Les glyphes 0 (« .notdef ») ne comptent pas.
 */
export function codePoints(bytes: Uint8Array): Set<number> {
  const { tables } = readSfnt(bytes);
  const cmap = tables.get("cmap");
  if (!cmap) throw new Error("table cmap absente");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const base = cmap.offset;
  const count = view.getUint16(base + 2);
  let format4: number | null = null;
  let format12: number | null = null;
  for (let i = 0; i < count; i++) {
    const at = base + 4 + i * 8;
    const platform = view.getUint16(at);
    const encoding = view.getUint16(at + 2);
    const sub = base + view.getUint32(at + 4);
    const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10));
    if (!unicode) continue;
    const format = view.getUint16(sub);
    if (format === 12 && format12 === null) format12 = sub;
    if (format === 4 && format4 === null) format4 = sub;
  }
  const out = new Set<number>();
  if (format12 !== null) {
    const groups = view.getUint32(format12 + 12);
    for (let g = 0; g < groups; g++) {
      const at = format12 + 16 + g * 12;
      const start = view.getUint32(at);
      const end = view.getUint32(at + 4);
      const glyph = view.getUint32(at + 8);
      for (let c = start; c <= end; c++) if (glyph + (c - start) !== 0) out.add(c);
    }
    return out;
  }
  if (format4 === null) throw new Error("aucune sous-table cmap Unicode (formats 4 ou 12)");
  const segX2 = view.getUint16(format4 + 6);
  const ends = format4 + 14;
  const starts = ends + segX2 + 2;
  const deltas = starts + segX2;
  const ranges = deltas + segX2;
  for (let s = 0; s < segX2 / 2; s++) {
    const end = view.getUint16(ends + s * 2);
    const start = view.getUint16(starts + s * 2);
    const delta = view.getInt16(deltas + s * 2);
    const rangeAt = ranges + s * 2;
    const rangeOffset = view.getUint16(rangeAt);
    for (let c = start; c <= end && c !== 0xffff; c++) {
      let glyph: number;
      if (rangeOffset === 0) glyph = (c + delta) & 0xffff;
      else {
        const raw = view.getUint16(rangeAt + rangeOffset + (c - start) * 2);
        glyph = raw === 0 ? 0 : (raw + delta) & 0xffff;
      }
      if (glyph !== 0) out.add(c);
    }
  }
  return out;
}

/** Lit un jeu de caractères écrit une plage par ligne (`U+0020-U+007E  # commentaire`). */
export function parseCharset(text: string): number[] {
  const out: number[] = [];
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.replace(/#.*$/u, "").trim();
    if (line === "") continue;
    const match = /^U\+([0-9A-F]{4,6})(?:-U\+([0-9A-F]{4,6}))?$/u.exec(line);
    if (!match) throw new Error(`jeu de caractères, ligne ${index + 1} illisible : ${raw}`);
    const start = Number.parseInt(match[1] ?? "", 16);
    const end = match[2] === undefined ? start : Number.parseInt(match[2], 16);
    if (end < start) throw new Error(`jeu de caractères, ligne ${index + 1} : plage inversée`);
    for (let c = start; c <= end; c++) out.push(c);
  }
  return out;
}
