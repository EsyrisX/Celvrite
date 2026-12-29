/**
 * P2 (0.3.0) : écrivain PMD (Portable Markdown 0.1, brouillon). Module pur : ni Tauri
 * ni DOM ; les images (lues par `read_image`, comme l'export HTML) et les polices sont
 * fournies par `PmdServices`. Pas encore inscrit dans `formats.ts` (étape 3).
 *
 * Décisions d'EsyrisX (23/12/2026) et étude : `docs/PMD-ETUDE.md`. Spécification
 * suivie : `SPEC.md` (dépôt `portable-markdown/spec`, commit `aad68c6`) et sa
 * proposition de style `LAYOUT.md` ; outil de vérification `pmd` (commit `d2d8b89`).
 *
 * Déroulement :
 * 1. texte normalisé (BOM retiré, CRLF et CR en LF), front matter traduit en `meta` ;
 * 2. lecture du Markdown comme l'export HTML (`markdown.ts`, même lecture que l'écran) ;
 * 3. transformation de l'arbre `mdast` en ce que PMD 0.1 accepte : définitions
 *    résolues, liens refusés ou relatifs gardés comme texte, ancres `#…` reliées à un
 *    `{#id}` posé sur le titre visé, HTML, formules et notes en texte, images en assets ;
 * 4. contrôle des glyphes : chaque caractère affiché doit exister dans la face qui
 *    l'affichera, sinon l'export est REFUSÉ (un fichier illisible n'est jamais écrit) ;
 * 5. écriture stricte du corps par `mdast-util-to-markdown` (règles de sûreté de
 *    CommonMark et GFM, plus celles de PMD : `%PMD:`, directives, accolades des titres).
 *
 * L'export ne modifie jamais le document : il ne reçoit que son texte.
 */
import type {
  BlockContent,
  Definition,
  DefinitionContent,
  FootnoteDefinition,
  Heading,
  Image,
  Link,
  Nodes,
  Paragraph,
  Parent,
  Parents,
  Root,
  Table,
  Text,
} from "mdast";
import { defaultHandlers, toMarkdown, type Options, type Unsafe } from "mdast-util-to-markdown";
import { unified } from "unified";
import remarkGfm from "remark-gfm";
import { classifyImageTarget } from "../markdown/image-target";
import { validateUrl } from "../markdown/validate";
import { WIKI_LINK } from "../markdown/risks";
import { languageId } from "../editor/code-languages";
import { imageFailure } from "../state/images";
import { t } from "../i18n";
import type { DocId, LoadedImage } from "../ipc";
import { definitions, isRelativeImage, parseMarkdown, splitFrontMatter, walk } from "./markdown";
import { PMD_FACES, PMD_FONT_CREDIT, type PmdFaceId } from "./pmd-fonts";
import { codePoints } from "./sfnt";
import { addLoss, mergeLosses, type ExportSource, type LossKind, type Losses } from "./types";
import { svgDrawable } from "./svg-drawable";

// --- Entrées et sorties ------------------------------------------------------------

/** Services injectés : lecture des images (`read_image`) et des polices. */
export interface PmdServices {
  readImage(docId: DocId | null, target: string): Promise<LoadedImage>;
  /** Contenu d'une face, en base64 (`pmd-fonts.ts`, `loadPmdFace`). */
  loadFont(face: PmdFaceId): Promise<string>;
}

export type PmdResult =
  /** Contenu du fichier `.pmd` (UTF-8 sans BOM, LF) et pertes à annoncer. */
  | { readonly kind: "file"; readonly content: string; readonly losses: Losses }
  /**
   * Export refusé : caractères sans glyphe dans les faces intégrées (points de code,
   * dans l'ordre de leur première apparition). Rien n'est écrit.
   */
  | {
      readonly kind: "refused";
      readonly reason: "missingGlyphs";
      readonly missing: readonly number[];
    }
  /**
   * Q2 : export refusé, blocs imbriqués sur plus de `limit` niveaux (`too-deep` :
   * SPEC.md 5). `depth` : profondeur la plus grande du document. Rien n'est écrit.
   */
  | {
      readonly kind: "refused";
      readonly reason: "tooDeep";
      readonly depth: number;
      readonly limit: number;
    };

/** Refus d'export (l'une ou l'autre raison). */
export type PmdRefusal = Extract<PmdResult, { kind: "refused" }>;

/**
 * Q2 : profondeur maximale des blocs qui contiennent des blocs (SPEC.md 5). Comptés
 * comme `pmd` (d2d8b89, `pmd-parser/src/block.rs`, `hold`) : chaque citation, chaque
 * élément de liste et chaque directive de bloc (Celvrite n'en écrit pas) est un
 * niveau ; une liste elle-même n'en est pas un. Vérifié avec `pmd` : 32 citations
 * imbriquées acceptées, 33 refusées.
 */
export const PMD_MAX_DEPTH = 32;

/** Version du format écrite en première ligne. */
export const PMD_VERSION = "0.1";

/** Types d'image acceptés par PMD (`LAYOUT.md` 5). */
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/svg+xml"]);

/** Extensions d'images que PMD refuse : perte annoncée sans même lire le fichier. */
const REFUSED_EXTENSIONS = /\.(?:gif|webp|bmp|ico|avif)(?:[?#].*)?$/iu;

// --- 1. Texte et front matter --------------------------------------------------------

/** BOM retiré, fins de ligne en LF (un CR est une erreur en PMD : `SPEC.md` 1). */
export function normalizeText(markdown: string): string {
  return markdown.replace(/^\uFEFF/u, "").replace(/\r\n?/gu, "\n");
}

/** Une entrée de la section `meta` (`clé: valeur`). */
type MetaEntry = readonly [key: "title" | "author" | "date" | "keyword", value: string];

/** Valeur d'une ligne de `meta` : sur une ligne, espaces réduits, non vide. */
function metaValue(value: string): string | null {
  const v = value.replace(/\s+/gu, " ").trim();
  return v === "" ? null : v;
}

/** Date au format de la clé `date` (`SPEC.md` 2.1) : vraie date, heure avec fuseau. */
export function isPmdDate(value: string): boolean {
  const m =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?(?:Z|[+-](\d{2}):(\d{2})))?$/u.exec(
      value,
    );
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return false;
  }
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] ?? 0) > 59)) {
    return false;
  }
  return m[7] === undefined || (Number(m[7]) <= 23 && Number(m[8]) <= 59);
}

/** Valeur YAML simple : guillemets retirés (le reste est gardé tel quel). */
function yamlScalar(raw: string): string {
  const v = raw.trim();
  if (
    v.length >= 2 &&
    ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
  ) {
    return v.slice(1, -1);
  }
  return v;
}

/**
 * Front matter YAML (forme simple : `clé: valeur`, listes `- élément`, listes `[a, b]`)
 * traduit en `meta`. Seules `title`, `author`/`authors`, `date` et `keywords`/`keyword`
 * passent ; tout le reste (autres clés, lignes illisibles, TOML) est compté comme perte
 * `frontMatterDropped`.
 */
export function frontMatterMeta(front: string): { entries: MetaEntry[]; dropped: number } {
  const lines = front.split("\n");
  const opener = lines[0]?.trim();
  if (opener !== "---") return { entries: [], dropped: 1 }; // TOML (+++) : non lu
  const body = lines.slice(1, -1);
  const fields: { key: string; values: string[] }[] = [];
  let dropped = 0;
  for (const line of body) {
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    const item = /^\s+-\s+(.*)$/u.exec(line);
    const last = fields.at(-1);
    if (item && last) {
      last.values.push(yamlScalar(item[1] ?? ""));
      continue;
    }
    const field = /^([A-Za-z_][\w-]*):(?:\s+(.*))?$/u.exec(line);
    if (!field) {
      dropped++;
      continue;
    }
    const raw = (field[2] ?? "").trim();
    let values: string[] = [];
    if (/^\[.*\]$/u.test(raw)) {
      values = raw
        .slice(1, -1)
        .split(",")
        .map(yamlScalar)
        .filter((v) => v !== "");
    } else if (raw !== "") values = [yamlScalar(raw)];
    fields.push({ key: field[1] ?? "", values });
  }
  const entries: MetaEntry[] = [];
  for (const { key, values } of fields) {
    const k = key.toLowerCase();
    const clean = values.map(metaValue).filter((v): v is string => v !== null);
    const single = (key: MetaEntry[0]): boolean => !entries.some(([e]) => e === key);
    if (k === "title" && clean.length === 1 && clean[0] !== undefined && single("title")) {
      entries.push(["title", clean[0]]);
    } else if ((k === "author" || k === "authors") && clean.length > 0) {
      for (const v of clean) entries.push(["author", v]);
    } else if (
      k === "date" &&
      clean.length === 1 &&
      clean[0] !== undefined &&
      isPmdDate(clean[0]) &&
      single("date")
    ) {
      entries.push(["date", clean[0]]);
    } else if ((k === "keywords" || k === "keyword") && clean.length > 0) {
      const words = clean.length === 1 && clean[0] !== undefined ? clean[0].split(",") : clean;
      for (const w of words) {
        const v = metaValue(w);
        if (v !== null) entries.push(["keyword", v]);
      }
    } else dropped++;
  }
  // Un seul titre et une seule date au plus (`SPEC.md` 2.1) : les suivants sont perdus.
  return { entries, dropped };
}

// --- 3. Transformation de l'arbre ----------------------------------------------------

/** Données que l'écrivain ajoute aux nœuds. */
/**
 * P2 (0.5.0, D5) : note de bas de page écrite comme `pmd compile` (d2d8b89) : une
 * directive de bloc `::: footnote {#id}` qui contient la note, précédée de `[label] `.
 */
interface PmdFootnote extends Parent {
  type: "pmdFootnote";
  /** Identifiant écrit `{#id}`, visé par les appels. */
  id: string;
  children: (BlockContent | DefinitionContent)[];
}

declare module "mdast" {
  interface RootContentMap {
    pmdFootnote: PmdFootnote;
  }
}

/** Identifiant d'une note, comme `footnote_id` de `pmd compile` (ASCII, `_` gardé). */
function footnoteId(label: string): string {
  // Un caractère (point de code) donne un `-`, comme `chars()` de Rust.
  return `fn-${Array.from(label, (ch) => (/^[A-Za-z0-9_]$/u.test(ch) ? ch : "-")).join("")}`;
}

interface PmdData {
  /** Identifiant écrit `{#id}` en fin de titre (titre visé par un lien `#…`). */
  pmdId?: string;
}

/** Texte brut d'un nœud (ce qui s'affiche, sans balisage). */
function plainText(node: Nodes): string {
  if (node.type === "text" || node.type === "inlineCode") return node.value;
  if (node.type === "break") return " ";
  if ("children" in node) return node.children.map((c) => plainText(c)).join("");
  return "";
}

/** Identifiant d'un titre à la manière de GitHub, sans le suffixe des doublons. */
export function githubBase(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /gu, "-");
}

/**
 * Identifiant d'un titre, à la manière de GitHub (et de `pmd compile`) : minuscules,
 * ponctuation retirée, espaces en tirets ; doublons suffixés `-1`, `-2`… C'est celui
 * que vise un lien `#ancre` (comme à l'écran) ; l'identifiant ÉCRIT dans le fichier
 * est sa forme ASCII (`asciiId`, Q1).
 */
export function slugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text) => {
    const base = githubBase(text);
    const count = seen.get(base);
    seen.set(base, (count ?? 0) + 1);
    return count === undefined ? base : `${base}-${count}`;
  };
}

/** Lettres que la décomposition Unicode ne ramène pas à l'ASCII. */
const ASCII_LETTERS: Record<string, string> = {
  œ: "oe",
  æ: "ae",
  ß: "ss",
  ø: "o",
  ł: "l",
  đ: "d",
  ð: "d",
  þ: "th",
  ı: "i",
  ŀ: "l",
  ŉ: "n",
  ŋ: "ng",
  ĸ: "k",
  ſ: "s",
  ħ: "h",
  ŧ: "t",
};

/**
 * Q1 : forme ASCII d'un identifiant. `pmd` (d2d8b89, `pmd-parser/src/attrs.rs`,
 * `is_name`) n'accepte dans `{#id}` que les lettres et chiffres ASCII, `-`, `_` et `:`
 * ; la spécification ne le dit pas. Celvrite écrit seulement lettres sans accents,
 * chiffres et `-` : accents retirés (é → e), œ → oe..., `_` → `-`, autres caractères
 * retirés, tirets répétés réduits, aucun en début ni en fin.
 */
export function asciiId(id: string): string {
  return id
    .toLowerCase()
    .replace(/[œæßøłđðþıŀŉŋĸſħŧ]/gu, (c) => ASCII_LETTERS[c] ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/_/gu, "-")
    .replace(/[^a-z0-9-]/gu, "")
    .replace(/-+/gu, "-")
    .replace(/^-|-$/gu, "");
}

/**
 * Identifiants écrits pour les titres visés par un lien, dans l'ordre du document :
 * forme ASCII du texte du titre ; vide → `section-<rang du titre>` ; ne commence pas
 * par une lettre → `section-<forme ASCII>` ; doublons suffixés `-1`, `-2`…
 */
function writtenIds(headings: readonly { heading: Heading; rank: number }[]): Map<Heading, string> {
  const used = new Set<string>();
  const out = new Map<Heading, string>();
  for (const { heading, rank } of headings) {
    const ascii = asciiId(githubBase(plainText(heading)));
    const base =
      ascii === "" ? `section-${rank}` : /^[a-z]/u.test(ascii) ? ascii : `section-${ascii}`;
    let id = base;
    for (let n = 1; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    out.set(heading, id);
  }
  return out;
}

/** Image en attente de lecture : nœud remplacé plus tard par l'asset ou par son texte. */
interface PendingImage {
  readonly node: Image;
  readonly parent: Parents;
  readonly target: string;
}

interface Analysis {
  readonly tree: Root;
  readonly meta: MetaEntry[];
  readonly losses: Map<LossKind, number>;
  readonly images: PendingImage[];
}

const BLOCK_PARENTS = new Set(["root", "blockquote", "listItem", "footnoteDefinition"]);

const textNode = (value: string): Text => ({ type: "text", value });

/** Remplace `node` dans `parent` par `replacement` (zéro, un ou plusieurs nœuds). */
function replaceIn(parent: Parents, node: Nodes, replacement: Nodes[]): void {
  const children = parent.children as Nodes[];
  const at = children.indexOf(node);
  if (at >= 0) children.splice(at, 1, ...replacement);
}

/** HTML brut en texte : paragraphe(s) à la place d'un bloc, texte dans une ligne. */
function htmlAsText(value: string, block: boolean): Nodes[] {
  if (!block) return [textNode(value)];
  return value
    .split(/\n[ \t]*\n/u)
    .filter((part) => part.trim() !== "")
    .map((part): Paragraph => ({ type: "paragraph", children: [textNode(part)] }));
}

/** Transformation 1 à 3 : arbre accepté par PMD, pertes, images à lire. */
function analyze(source: ExportSource): Analysis {
  const losses = new Map<LossKind, number>();
  const { front, body } = splitFrontMatter(normalizeText(source.markdown));
  const fromFront = front === null ? { entries: [], dropped: 0 } : frontMatterMeta(front);
  addLoss(losses, "frontMatterDropped", fromFront.dropped);
  const tree = parseMarkdown(body);
  const defs = definitions(tree);

  // Titres : identifiants possibles (pour les liens `#ancre`) et premier titre 1.
  const slug = slugger();
  const headingIds = new Map<string, Heading>();
  const first: { title: string | null } = { title: null };
  walk(tree, (node) => {
    if (node.type !== "heading") return;
    const text = plainText(node);
    if (node.depth === 1 && first.title === null) first.title = metaValue(text);
    const id = slug(text);
    if (id !== "" && !headingIds.has(id)) headingIds.set(id, node);
  });

  const anchored: { link: Link; heading: Heading }[] = [];
  const wiki = new RegExp(WIKI_LINK.source, "gu");
  const images: PendingImage[] = [];
  let footnoteDefinitions = 0;
  let footnoteReferences = 0;
  // P2 (0.5.0) : notes retirées de leur place, écrites en fin de document ; appels
  // reliés à leur note par l'identifiant normalisé du Markdown.
  const notes = new Map<string, FootnoteDefinition>();
  const calls: { link: Link; identifier: string }[] = [];
  walk(tree, (node) => {
    if (node.type === "footnoteDefinition" && !notes.has(node.identifier))
      notes.set(node.identifier, node);
  });

  // Parcours avec remplacement : on collecte d'abord (l'arbre change ensuite).
  const work: { node: Nodes; parent: Parents }[] = [];
  walk(tree, (node, parent) => {
    if (parent) work.push({ node, parent });
  });
  for (const { node, parent } of work) {
    switch (node.type) {
      case "definition":
        replaceIn(parent, node, []); // liens écrits en ligne : aucune définition
        break;
      case "linkReference":
      case "link": {
        const def: Definition | undefined =
          node.type === "linkReference" ? defs.get(node.identifier) : undefined;
        const url = node.type === "link" ? node.url : (def?.url ?? null);
        const title = node.type === "link" ? (node.title ?? null) : (def?.title ?? null);
        if (url === null) {
          replaceIn(parent, node, [textNode(plainText(node))]);
          break;
        }
        const trimmed = url.trim();
        let keep: Link | null = null;
        if (trimmed.startsWith("#")) {
          let id = trimmed.slice(1);
          try {
            id = decodeURIComponent(id);
          } catch {
            // ancre mal encodée : comparée telle quelle
          }
          const key = headingIds.has(id)
            ? id
            : headingIds.has(id.toLowerCase())
              ? id.toLowerCase()
              : null;
          const heading = key === null ? undefined : headingIds.get(key);
          if (key !== null && heading) {
            keep = { type: "link", url: `#${key}`, title, children: node.children };
            anchored.push({ link: keep, heading });
          } else addLoss(losses, "unknownAnchor");
        } else if (trimmed === "" || !/^[a-z][a-z0-9+.-]*:/iu.test(trimmed)) {
          addLoss(losses, "relativeLink");
        } else if (!validateUrl(trimmed).ok) {
          addLoss(losses, "unsafeLink");
        } else keep = { type: "link", url: trimmed, title, children: node.children };
        replaceIn(parent, node, keep ? [keep] : [...node.children]);
        break;
      }
      case "imageReference":
      case "image": {
        const def = node.type === "imageReference" ? defs.get(node.identifier) : undefined;
        const url = node.type === "image" ? node.url : (def?.url ?? null);
        const alt = node.alt ?? "";
        if (url === null) {
          replaceIn(parent, node, [textNode(alt)]);
          break;
        }
        const image: Image = {
          type: "image",
          url: url.trim(),
          alt,
          title: node.type === "image" ? (node.title ?? null) : (def?.title ?? null),
        };
        replaceIn(parent, node, [image]);
        images.push({ node: image, parent, target: url.trim() });
        break;
      }
      case "html":
        addLoss(losses, "rawHtml");
        replaceIn(parent, node, htmlAsText(node.value, BLOCK_PARENTS.has(parent.type)));
        break;
      case "inlineMath": {
        addLoss(losses, "math");
        // La source exacte (`data.raw`, garde `\,` et la longueur des `$`), sinon
        // regénérée ; jamais le texte lu par un analyseur Markdown.
        const raw = (node.data as { raw?: string | null } | undefined)?.raw;
        replaceIn(parent, node, [textNode(raw ?? `$${node.value}$`)]);
        break;
      }
      case "math": {
        addLoss(losses, "math");
        const fence = "$".repeat(
          Math.max(2, (node.data as { fence?: number } | undefined)?.fence ?? 2),
        );
        const text = `${fence}\n${node.value}\n${fence}`;
        replaceIn(parent, node, [{ type: "paragraph", children: [textNode(text)] }]);
        break;
      }
      case "code": {
        const lang = (node.lang ?? "").trim().toLowerCase();
        if (lang === "mermaid" && !node.meta?.trim()) addLoss(losses, "diagram");
        else if (languageId(node.lang) !== null) addLoss(losses, "codeColors");
        break;
      }
      case "footnoteReference": {
        footnoteReferences++;
        const label = node.label ?? node.identifier;
        if (!notes.has(node.identifier)) {
          replaceIn(parent, node, [textNode(`[^${label}]`)]);
          break;
        }
        // Lien vers la note, identifiant posé plus bas (unique dans le document).
        const link: Link = {
          type: "link",
          url: "",
          title: null,
          children: [textNode(`[${label}]`)],
        };
        calls.push({ link, identifier: node.identifier });
        replaceIn(parent, node, [link]);
        break;
      }
      case "footnoteDefinition":
        footnoteDefinitions++;
        replaceIn(parent, node, []); // écrite en fin de document
        break;
      case "text":
        addLoss(losses, "wikiLinks", node.value.match(wiki)?.length ?? 0);
        break;
      case "markliteDollar":
        // `$` du texte, marqué par la lecture des formules (I1) : PMD n'a pas de
        // formules, c'est un caractère ordinaire.
        replaceIn(parent, node, [textNode("$")]);
        break;
      case "table": {
        // Une cellule par colonne, comme GFM l'affiche : une ligne qui en a plus ou
        // moins est invalide en PMD (`bad-table`, SPEC.md 3.1). Les cellules sans
        // colonne ne sont pas affichées par GFM (ni à l'écran ni à l'export HTML).
        const columns = node.align?.length ?? node.children[0]?.children.length ?? 0;
        for (const row of node.children) {
          row.children.splice(columns);
          while (row.children.length < columns)
            row.children.push({ type: "tableCell", children: [] });
        }
        break;
      }
      default:
        break;
    }
  }
  addLoss(losses, "footnotes", footnoteDefinitions > 0 ? footnoteDefinitions : footnoteReferences);

  // Q1 : identifiants ÉCRITS en ASCII (pmd refuse `{#été}`) ; chaque lien, déjà relié
  // à son titre par l'identifiant à la GitHub, est réécrit vers celui-ci.
  const targets = new Set(anchored.map((a) => a.heading));
  const ranked: { heading: Heading; rank: number }[] = [];
  let rank = 0;
  walk(tree, (node) => {
    if (node.type !== "heading") return;
    rank++;
    if (targets.has(node)) ranked.push({ heading: node, rank });
  });
  const ids = writtenIds(ranked);
  for (const [heading, id] of ids) heading.data = { ...heading.data, pmdId: id } as Heading["data"];
  for (const { link, heading } of anchored) link.url = `#${ids.get(heading) ?? ""}`;

  // P2 (0.5.0, D5) : notes en fin de document, dans l'ordre de leur premier appel,
  // puis celles sans appel (jamais perdues) ; identifiants uniques, distincts de ceux
  // des titres.
  const used = new Set(ids.values());
  const noteIds = new Map<string, string>();
  const order = [...new Set([...calls.map((c) => c.identifier), ...notes.keys()])].filter(
    (identifier) => notes.has(identifier),
  );
  for (const identifier of order) {
    const note = notes.get(identifier);
    if (!note) continue;
    const label = note.label ?? note.identifier;
    const base = footnoteId(label);
    let id = base;
    for (let n = 1; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    noteIds.set(identifier, id);
    const mark = textNode(`[${label}] `);
    const children = [...note.children];
    const first = children[0];
    if (first?.type === "paragraph") first.children.unshift(mark);
    else children.unshift({ type: "paragraph", children: [textNode(`[${label}]`)] });
    tree.children.push({ type: "pmdFootnote", id, children });
  }
  for (const { link, identifier } of calls) link.url = `#${noteIds.get(identifier) ?? ""}`;

  // Images : pertes connues sans lecture (type d'adresse, extension refusée).
  for (const image of images) {
    const loss = staticImageLoss(image.target, source.docId);
    if (loss !== null) addLoss(losses, loss);
  }

  const meta: MetaEntry[] = [];
  const title =
    fromFront.entries.find(([k]) => k === "title")?.[1] ?? first.title ?? metaValue(source.name);
  if (title !== null) meta.push(["title", title]);
  meta.push(...fromFront.entries.filter(([k]) => k !== "title"));
  return { tree, meta, losses, images };
}

/** Perte d'une image connue sans la lire, ou `null` (image à lire). */
function staticImageLoss(target: string, docId: DocId | null): LossKind | null {
  const kind = classifyImageTarget(target);
  if (kind === "remote") return "remoteImage";
  if (kind === "unsupported") return "unsupportedImage";
  if (kind === "data") return dataImage(target) === null ? "imageFormat" : null;
  if (REFUSED_EXTENSIONS.test(target)) return "imageFormat";
  if (docId === null && isRelativeImage(target)) return "unsavedImage";
  return null;
}

/** Image `data:` en base64 d'un type accepté, décodée ; sinon `null`. */
function dataImage(target: string): LoadedImage | null {
  const m = /^data:([a-z]+\/[a-z0-9.+-]+)(?:;[^,;]*)*;base64,([A-Za-z0-9+/=\s]*)$/iu.exec(
    target.trim(),
  );
  if (!m || !IMAGE_TYPES.has((m[1] ?? "").toLowerCase())) return null;
  try {
    return {
      mime: (m[1] ?? "").toLowerCase(),
      bytes: fromBase64((m[2] ?? "").replace(/\s/gu, "")),
    };
  } catch {
    return null;
  }
}

// --- Images ----------------------------------------------------------------------

/**
 * Taille lisible d'un SVG (`LAYOUT.md` 5) : `width` et `height` en longueurs, sinon
 * `viewBox` ; sans l'un ni l'autre, `bad-image` au rendu.
 */
export function svgHasSize(bytes: Uint8Array): boolean {
  const text = new TextDecoder().decode(bytes);
  const root = /<svg\b[^>]*>/iu.exec(text)?.[0];
  if (!root) return false;
  const attr = (name: string): string | undefined =>
    new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, "iu").exec(root)?.[1];
  const length = (v: string | undefined): boolean =>
    v !== undefined &&
    /^\s*\d*\.?\d+\s*(?:px|pt|in|mm|cm)?\s*$/u.test(v) &&
    Number.parseFloat(v) > 0;
  if (length(attr("width")) && length(attr("height"))) return true;
  const box = attr("viewBox")
    ?.trim()
    .split(/[\s,]+/u)
    .map(Number);
  return box?.length === 4 && (box[2] ?? 0) > 0 && (box[3] ?? 0) > 0;
}

interface Asset {
  readonly id: string;
  readonly mime: string;
  readonly base64: string;
}

/** Lit les images (une lecture par cible) ; remplace les illisibles par leur texte. */
async function resolveImages(
  analysis: Analysis,
  source: ExportSource,
  services: PmdServices,
  losses: Map<LossKind, number>,
): Promise<Asset[]> {
  const assets: Asset[] = [];
  const byTarget = new Map<string, Promise<string | null>>();
  const load = async (target: string): Promise<string | null> => {
    if (staticImageLoss(target, source.docId) !== null) return null; // déjà comptée
    let image: LoadedImage | null;
    if (classifyImageTarget(target) === "data") image = dataImage(target);
    else {
      try {
        image = await services.readImage(source.docId, target);
      } catch (error) {
        addLoss(losses, imageFailure(error) === "notSaved" ? "unsavedImage" : "unreadableImage");
        return null;
      }
    }
    if (image === null) return null;
    const mime = image.mime.toLowerCase();
    if (!IMAGE_TYPES.has(mime) || (mime === "image/svg+xml" && !svgHasSize(image.bytes))) {
      addLoss(losses, "imageFormat");
      return null;
    }
    // P1 (0.5.0, D6) : un SVG que pmd-layout ne dessine pas ferait échouer le PDF
    // (`pmd pdf`), alors que `pmd check` accepte le fichier : texte alternatif.
    if (mime === "image/svg+xml" && !svgDrawable(image.bytes)) {
      addLoss(losses, "svgNotDrawn");
      return null;
    }
    const id = `image-${assets.length + 1}`;
    assets.push({ id, mime, base64: toBase64(image.bytes) });
    return id;
  };
  for (const { node, parent, target } of analysis.images) {
    let pending = byTarget.get(target);
    if (!pending) {
      pending = load(target);
      byTarget.set(target, pending);
    }
    const id = await pending;
    if (id === null) replaceIn(parent, node, node.alt ? [textNode(node.alt)] : []);
    else node.url = `asset:${id}`;
  }
  return assets;
}

// --- 4. Faces utilisées et glyphes ------------------------------------------------

/** Caractères qui ne demandent aucun glyphe (blancs de mise en page). */
const LAYOUT_WHITESPACE = new Set([0x09, 0x0a, 0x0d, 0x20]);

/**
 * Faces utilisées et caractères affichés par chacune. Gras : titres, cellules
 * d'en-tête, `strong` ; italique : `emphasis` ; code (`pre`, `code`) : Noto Sans Mono,
 * toujours régulier (la section de style le fixe). Le régulier est toujours intégré
 * (police du corps : numéros de liste, puces).
 */
export function facesUsed(tree: Root): Map<PmdFaceId, Set<number>> {
  const used = new Map<PmdFaceId, Set<number>>([["serif-regular", new Set()]]);
  const add = (face: PmdFaceId, text: string): void => {
    let set = used.get(face);
    if (!set) used.set(face, (set = new Set()));
    for (const ch of text) {
      const c = ch.codePointAt(0) ?? 0;
      if (!LAYOUT_WHITESPACE.has(c)) set.add(c);
    }
  };
  const serif = (bold: boolean, italic: boolean): PmdFaceId =>
    bold
      ? italic
        ? "serif-bold-italic"
        : "serif-bold"
      : italic
        ? "serif-italic"
        : "serif-regular";
  const visit = (node: Nodes, bold: boolean, italic: boolean, header: boolean): void => {
    switch (node.type) {
      case "code":
      case "inlineCode":
        add("mono-regular", node.value);
        return;
      case "text":
        add(serif(bold, italic), node.value);
        return;
      case "listItem":
        add("serif-regular", "0123456789.•");
        break;
      case "image":
        return; // affichée comme image : son texte alternatif n'est pas dessiné
      default:
        break;
    }
    const b = bold || node.type === "heading" || node.type === "strong" || header;
    const i = italic || node.type === "emphasis";
    if (node.type === "table") {
      node.children.forEach((row, index) => {
        visit(row, b, i, index === 0);
      });
      return;
    }
    if ("children" in node) for (const child of node.children) visit(child, b, i, header);
  };
  visit(tree, false, false, false);
  return used;
}

/** Caractères sans glyphe (ordre de première apparition dans le corps). */
function missingGlyphs(
  tree: Root,
  used: Map<PmdFaceId, Set<number>>,
  fonts: Map<PmdFaceId, Set<number>>,
): number[] {
  const missing = new Set<number>();
  for (const [face, chars] of used) {
    const covered = fonts.get(face) ?? new Set<number>();
    for (const c of chars) if (!covered.has(c)) missing.add(c);
  }
  if (missing.size === 0) return [];
  const order: number[] = [];
  const text = plainText(tree) + collectCode(tree);
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if (missing.has(c) && !order.includes(c)) order.push(c);
  }
  for (const c of missing) if (!order.includes(c)) order.push(c);
  return order;
}

function collectCode(node: Nodes): string {
  if (node.type === "code") return node.value;
  if ("children" in node) return node.children.map(collectCode).join("");
  return "";
}

/** Q2 : plus grand nombre de citations et d'éléments de liste imbriqués. */
export function blockDepth(tree: Root): number {
  let deepest = 0;
  const visit = (node: Nodes, depth: number): void => {
    // P2 (0.5.0) : une note est dans une directive, qui compte pour un niveau (`hold`).
    const here =
      node.type === "blockquote" || node.type === "listItem" || node.type === "pmdFootnote"
        ? depth + 1
        : depth;
    if (here > deepest) deepest = here;
    if ("children" in node) for (const child of node.children) visit(child, here);
  };
  visit(tree, 0);
  return deepest;
}

// --- 5. Écriture -----------------------------------------------------------------

/**
 * Règles de sûreté propres à PMD, ajoutées à celles de CommonMark et GFM (une
 * barre oblique inverse devant le caractère en fait du texte : `SPEC.md` 3.3) :
 * - `%PMD:` en début de ligne serait un marqueur de section (`SPEC.md` 2) ;
 * - `::` en début de ligne ouvrirait une directive de bloc ou de feuille, `:nom[` ou
 *   `:nom{` une directive en ligne (`SPEC.md` 3.1, 3.3) ;
 * - `{` dans un titre commencerait un bloc d'attributs (`SPEC.md` 3.2).
 */
const PMD_UNSAFE: Unsafe[] = [
  { character: "%", atBreak: true, after: "PMD:", inConstruct: "phrasing" },
  { character: ":", atBreak: true, after: ":", inConstruct: "phrasing" },
  { character: ":", after: "[a-z][a-z0-9-]*[\\[{]", inConstruct: "phrasing" },
  { character: "{", inConstruct: "headingAtx" },
];

/** Extensions d'écriture de GFM (tableaux, barré, cases), celles de `remark-gfm`. */
function gfmExtensions(): NonNullable<Options["extensions"]> {
  const processor = unified().use(remarkGfm);
  processor.freeze();
  return processor.data("toMarkdownExtensions") ?? [];
}

/** Bloc de code : une ligne `\…\%PMD:` reçoit une barre de plus (`SPEC.md` 3.1). */
export function escapeCodeLines(value: string): string {
  return value.replace(/^(\\*)%PMD:/gmu, "\\$1%PMD:");
}

/** S1 (0.5.0) : blocs présents (tableaux, code, citations, notes). */
function blocksIn(tree: Root): PmdBlocks {
  let tables = false;
  let code = false;
  let quotes = false;
  walk(tree, (node) => {
    if (node.type === "table") tables = true;
    else if (node.type === "code") code = true;
    else if (node.type === "blockquote") quotes = true;
  });
  const footnotes = tree.children.some((node) => node.type === "pmdFootnote");
  return { footnotes, tables, code, quotes };
}

/**
 * S1 (0.5.0) : gestionnaire `table` de GFM (celui de remark-gfm), pour ajouter la
 * classe `alt` aux lignes paires du corps.
 */
function gfmTableHandler(): NonNullable<NonNullable<Options["handlers"]>["table"]> {
  const pending: unknown[] = [...gfmExtensions()];
  while (pending.length > 0) {
    const item = pending.shift();
    if (Array.isArray(item)) pending.push(...(item as unknown[]));
    else if (item !== null && typeof item === "object") {
      const ext = item as { handlers?: Options["handlers"]; extensions?: unknown[] };
      const handler = ext.handlers?.table;
      if (handler) return handler;
      if (ext.extensions) pending.push(...ext.extensions);
    }
  }
  throw new Error("gestionnaire de tableau de GFM introuvable");
}

/**
 * S1 (0.5.0) : ` {.alt}` après le dernier `|` des lignes 2, 4, 6... du corps d'un
 * tableau (une ligne d'en-tête, la ligne de séparation, puis une ligne par rangée).
 * Si le tableau écrit n'a pas une ligne par rangée, il est laissé tel quel.
 */
export function alternateRowClasses(table: string, rows: number): string {
  const lines = table.split("\n");
  if (lines.length !== rows + 1 || !lines.every((l) => l.startsWith("|") && l.endsWith("|"))) {
    return table;
  }
  return lines.map((line, i) => (i >= 3 && (i - 3) % 2 === 0 ? `${line} {.alt}` : line)).join("\n");
}

/** Corps PMD : Markdown strict (titres `#`, listes `-` à l'indentation exacte...). */
export function writeBody(tree: Root, alternateRows = false): string {
  const table = alternateRows ? gfmTableHandler() : null;
  walk(tree, (node) => {
    if (node.type === "code") node.value = escapeCodeLines(node.value);
  });
  const options: Options = {
    bullet: "-",
    bulletOther: "*",
    bulletOrdered: ".",
    emphasis: "*",
    strong: "*",
    fence: "`",
    fences: true,
    listItemIndent: "one",
    rule: "-",
    setext: false,
    closeAtx: false,
    unsafe: PMD_UNSAFE,
    extensions: gfmExtensions(),
    handlers: {
      // P2 (0.5.0) : directive de bloc, sans retrait (comme `pmd compile`).
      pmdFootnote(node: PmdFootnote, _parent, state, info) {
        const exit = state.enter("blockquote");
        const inside = state.containerFlow(node, info);
        exit();
        return `::: footnote {#${node.id}}\n${inside}\n:::`;
      },
      heading(node: Heading, parent, state, info) {
        const out = defaultHandlers.heading(node, parent, state, info);
        const id = (node.data as PmdData | undefined)?.pmdId;
        return id ? `${out} {#${id}}` : out;
      },
      // S1 (0.5.0) : nouveau PDF, lignes alternées (`PmdPage.alternateRows`).
      ...(table
        ? {
            table(node: Table, parent, state, info) {
              return alternateRowClasses(table(node, parent, state, info), node.children.length);
            },
          }
        : {}),
    },
  };
  const out = tree.children.length === 0 ? "" : toMarkdown(tree, options);
  // Filet : jamais de ligne qui serait un marqueur de section, jamais de CR.
  if (/^%PMD:/mu.test(out) || out.includes("\r")) {
    throw new Error("corps PMD invalide (marqueur de section ou retour chariot)");
  }
  return out;
}

/** Base64 standard, avec remplissage. */
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Contenu d'un asset base64, coupé à 76 caractères (sauts de ligne ignorés : `SPEC.md` 2.2). */
function wrap(base64: string): string {
  const lines: string[] = [];
  for (let i = 0; i < base64.length; i += 76) lines.push(base64.slice(i, i + 76));
  return lines.join("\n");
}

/**
 * P4 (0.5.0, D4) : page du document. L'export PMD garde sa page (A4, 25 mm, sans
 * numéro) ; le nouvel export PDF ajoute le numéro « n / N » en bas au centre, en A4
 * ou en Letter (réglage des paramètres, étape 3). `pmd-layout` (d2d8b89) lit `@page`
 * (`size`, `margin`) et ses boîtes de marge avec `counter(page)` et `counter(pages)`
 * (`LAYOUT.md`, section 3).
 */
export interface PmdPage {
  readonly size: "A4" | "letter";
  readonly pageNumbers: boolean;
  /**
   * S1 (0.5.0) : une ligne sur deux du corps des tableaux reçoit la classe `alt`
   * (`| … | {.alt}`, bloc d'attributs après le dernier `|`, `SPEC.md` 3.1), pour un
   * fond très léger (`tr.alt`). PMD n'a pas de pseudo-classe (`:nth-child`), d'où la
   * classe dans le corps. Nouveau PDF seulement : le document PMD n'y est qu'une étape
   * en mémoire ; dans un `.pmd` exporté, ces classes seraient visibles dans le corps.
   */
  readonly alternateRows: boolean;
}

/** Page de l'export PMD (inchangée depuis la 0.3.0). */
export const PMD_EXPORT_PAGE: PmdPage = { size: "A4", pageNumbers: false, alternateRows: false };

/** Pages du nouvel export PDF. */
export const PDF_PAGE = {
  a4: { size: "A4", pageNumbers: true, alternateRows: true },
  letter: { size: "letter", pageNumbers: true, alternateRows: true },
} as const satisfies Record<string, PmdPage>;

/**
 * S1 (0.5.0) : blocs présents dans le document, pour n'écrire que les règles utiles.
 */
export interface PmdBlocks {
  readonly footnotes: boolean;
  readonly tables: boolean;
  readonly code: boolean;
  readonly quotes: boolean;
}

/**
 * S1 (0.5.0) : style des tableaux, des blocs de code et des citations, pour le
 * nouveau PDF et l'export PMD (section `style` seulement : le corps ne change pas).
 * Propriétés vérifiées dans `LAYOUT.md` (aad68c6), 3.3 et 7.2 : `background-color`,
 * `padding-*` et `border-*` s'appliquent aux blocs (`table`, cellules `th` et `td`,
 * `pre`, `blockquote`) ; sur une ligne `tr`, seul `background-color` s'applique ;
 * couleurs en `#rrggbb` ; sélecteurs de type et de classe (`tr.alt`), sans
 * pseudo-classe. Gris clairs seulement : texte noir lisible imprimé en noir et blanc.
 * Filet à gauche des citations : comme l'exemple `note` de `LAYOUT.md` (section 3).
 */
export const PMD_BLOCK_STYLE = {
  // T1 (0.5.0) : un trait autour de chaque cellule, en traits simples : recette de
  // `LAYOUT.md` 7.2 (« To rule a grid with single lines ») ; chaque cellule trace
  // ses bords haut et de début, le tableau ses bords bas et de fin (deux bords sur
  // un même côté ne sont pas fusionnés : un seul est tracé). Remplace le cadre du
  // tableau et le filet sous l'en-tête (S1).
  tables: [
    "th, td { border-top: 0.5pt solid #9a9a9a; border-inline-start: 0.5pt solid #9a9a9a; }",
    "table { border-bottom: 0.5pt solid #9a9a9a; border-inline-end: 0.5pt solid #9a9a9a; }",
    "th { background-color: #e8e8e8; }",
  ],
  /** Lignes alternées : seulement si les lignes portent la classe (`alternateRows`). */
  alternateRows: ["tr.alt { background-color: #f4f4f4; }"],
  code: ["pre { background-color: #f2f2f2; padding: 6pt 8pt; }"],
  quotes: [
    "blockquote { border-inline-start: 2pt solid #9a9a9a; padding-inline-start: 8pt; margin-inline-start: 0.5em; }",
  ],
} as const;

/** Règle `@page` : format, marges de 25 mm, et numéro de page si demandé. */
function pageRule(page: PmdPage): string {
  const numbers = page.pageNumbers
    ? ' @bottom-center { content: counter(page) " / " counter(pages); }'
    : "";
  return `@page { size: ${page.size}; margin: 25mm;${numbers} }`;
}

/** Section de style minimale : faces intégrées, page, police du texte et du code. */
export function styleSection(
  faces: readonly PmdFaceId[],
  blocks: Partial<PmdBlocks> = {},
  page: PmdPage = PMD_EXPORT_PAGE,
): string {
  const lines = [`/* ${PMD_FONT_CREDIT} */`];
  for (const face of PMD_FACES.filter((f) => faces.includes(f.id))) {
    lines.push(
      `@font-face { font-family: "${face.family}"; src: url(asset:${face.id}); font-weight: ${face.weight}; font-style: ${face.style}; }`,
    );
  }
  lines.push(pageRule(page));
  lines.push('body { font-family: "Noto Serif"; }');
  if (faces.includes("mono-regular")) {
    lines.push(
      'pre, code { font-family: "Noto Sans Mono"; font-weight: 400; font-style: normal; }',
    );
  }
  // P2 (0.5.0) : même taille de note que `pmd compile`, seulement s'il y a des notes.
  if (blocks.footnotes === true) lines.push("footnote { font-size: 0.9em; }");
  // S1 (0.5.0) : seulement les règles des blocs présents.
  if (blocks.tables === true) lines.push(...PMD_BLOCK_STYLE.tables);
  if (blocks.tables === true && page.alternateRows) lines.push(...PMD_BLOCK_STYLE.alternateRows);
  if (blocks.code === true) lines.push(...PMD_BLOCK_STYLE.code);
  if (blocks.quotes === true) lines.push(...PMD_BLOCK_STYLE.quotes);
  return lines.join("\n");
}

// --- Fonctions d'ExportFormat --------------------------------------------------------

/** Pertes d'après le Markdown seul (sans lire d'image) : `ExportFormat.losses`. */
export function pmdLosses(source: ExportSource): Losses {
  return analyze(source).losses;
}

/**
 * Produit le fichier : `ExportFormat.produce`. Rend le contenu et les pertes (celles de
 * `pmdLosses` comprises), ou un refus si des caractères n'ont pas de glyphe. Étape 3 :
 * enveloppé dans `ExportOutput` (`kind: "file"`, format `pmd` écrit par Rust).
 */
export async function producePmd(
  source: ExportSource,
  services: PmdServices,
  page: PmdPage = PMD_EXPORT_PAGE,
): Promise<PmdResult> {
  const analysis = analyze(source);
  // Q2 : refus avant toute lecture et toute écriture (fichier invalide sinon).
  const depth = blockDepth(analysis.tree);
  if (depth > PMD_MAX_DEPTH)
    return { kind: "refused", reason: "tooDeep", depth, limit: PMD_MAX_DEPTH };
  const found = new Map<LossKind, number>();
  const images = await resolveImages(analysis, source, services, found);
  const used = facesUsed(analysis.tree);
  const faces = PMD_FACES.map((f) => f.id).filter((id) => used.has(id));
  const fonts = new Map<PmdFaceId, string>();
  const covered = new Map<PmdFaceId, Set<number>>();
  for (const face of faces) {
    const base64 = await services.loadFont(face);
    fonts.set(face, base64);
    covered.set(face, codePoints(fromBase64(base64)));
  }
  const missing = missingGlyphs(analysis.tree, used, covered);
  if (missing.length > 0) return { kind: "refused", reason: "missingGlyphs", missing };

  const parts = [`%PMD-${PMD_VERSION}`, "%PMD:meta"];
  for (const [key, value] of analysis.meta) parts.push(`${key}: ${value}`);
  parts.push("%PMD:body");
  const body = writeBody(analysis.tree, page.alternateRows);
  if (body !== "") parts.push(body.replace(/\n$/u, ""));
  parts.push("%PMD:style", styleSection(faces, blocksIn(analysis.tree), page));
  for (const face of faces) {
    parts.push(`%PMD:asset ${face} font/ttf base64`, wrap(fonts.get(face) ?? ""));
  }
  for (const asset of images)
    parts.push(`%PMD:asset ${asset.id} ${asset.mime} base64`, wrap(asset.base64));
  parts.push("%PMD:end");
  return {
    kind: "file",
    content: `${parts.join("\n")}\n`,
    losses: mergeLosses(analysis.losses, found),
  };
}

/**
 * Caractères cités dans un refus : les `shown` premiers (« é (U+00E9) »), et combien
 * d'autres. I4 (0.5.0) : partagé avec les refus du nouvel export PDF.
 */
export function codePointList(
  missing: readonly number[],
  shown = 5,
): { readonly list: string; readonly others: number } {
  const list = missing
    .slice(0, shown)
    .map((c) => `${String.fromCodePoint(c)} (U+${c.toString(16).toUpperCase().padStart(4, "0")})`)
    .join(", ");
  return { list, others: Math.max(0, missing.length - shown) };
}

/** Message du refus (quelques caractères, puis « et N autres »). */
export function missingGlyphsMessage(missing: readonly number[], shown = 5): string {
  const { list, others } = codePointList(missing, shown);
  return t.export.pmdMissingGlyphs(list, others);
}

/** Message d'un refus, quelle qu'en soit la raison (texte de l'interface). */
export function pmdRefusalMessage(refusal: PmdRefusal): string {
  return refusal.reason === "missingGlyphs"
    ? missingGlyphsMessage(refusal.missing)
    : t.export.pmdTooDeep(refusal.depth, refusal.limit);
}
