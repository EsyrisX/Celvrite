/**
 * 6.12 : Markdown → page HTML autonome (un seul fichier). Chargé seulement à la
 * demande, au premier export (`check-bundle` : rien de l'export dans le paquet
 * initial).
 *
 * Étapes :
 * 1. Front matter (bloc `---` en tête, même règle que `markdown/risks.ts`) : mis à
 *    part, affiché comme du texte.
 * 2. Analyse : remark (CommonMark + GFM) et les formules de MarkLite
 *    (`remarkMarkliteMath` : même règle qu'à l'écran pour `$`).
 * 3. Préparation asynchrone : images locales lues par `read_image` (même contrôle
 *    qu'à l'écran), diagrammes Mermaid rendus comme à l'écran (thème clair),
 *    grammaires des blocs de code chargées.
 * 4. Conversion en arbre HTML (`mdast-util-to-hast`) avec nos gestionnaires :
 *    formules (KaTeX, `trust: false`), code coloré (lowlight : un arbre de jetons,
 *    jamais du HTML), diagrammes et images en `data:`, HTML brut ÉCHAPPÉ.
 * 5. Nettoyage (`sanitize.ts`), puis texte HTML et page complète (CSS, CSP).
 *
 * HTML brut du Markdown : échappé (montré comme du texte), jamais interprété. Même
 * choix que le mode formaté (« fidèle mais non rendu ») ; aucune analyse HTML, donc
 * aucun écart possible entre ce que verrait un filtre et ce que lirait un
 * navigateur ; aucune bibliothèque de plus. Listé dans les pertes.
 */
import type {
  Code,
  Definition,
  Html,
  Image,
  ImageReference,
  Link,
  LinkReference,
  Nodes,
  Parents,
  Root,
  Text,
} from "mdast";
import type { InlineMath, Math } from "mdast-util-math";
import type { Element, ElementContent, Root as HastRoot } from "hast";
import type { Raw } from "mdast-util-to-hast";
import { defaultHandlers, toHast, type Handler, type State } from "mdast-util-to-hast";
import { toHtml } from "hast-util-to-html";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { remarkMarkliteMath } from "../editor/math-markdown";
import { LANGUAGE_LOADERS, languageId } from "../editor/code-languages";
import { activeLanguage, t } from "../i18n";
import { imageFailure } from "../state/images";
import { classifyImageTarget } from "../markdown/image-target";
import { KATEX_OPTIONS } from "../editor/katex-options";
import { FRONT_MATTER, WIKI_LINK } from "../markdown/risks";
import { addLoss, type ExportServices, type ExportSource, type LossKind } from "./types";
import { safeHref, sanitizeTree, type TrustedRaw } from "./sanitize";
import { EXPORT_CSS, katexCss, PRINT_CSS } from "./styles";

/** Où trouver les polices de KaTeX : intégrées (fichier) ou servies (impression). */
export type FontSource = (file: string) => Promise<string>;

export interface RenderOptions {
  /** Polices : `data:` pour un fichier autonome, adresses de l'application à l'impression. */
  readonly fonts: FontSource;
  /** Directive `font-src` de la CSP de la page (`data:` ou `'self'`). */
  readonly fontSrc: "data:" | "'self'";
}

export interface RenderResult {
  readonly html: string;
  /** Pertes découvertes pendant le rendu (images illisibles, diagrammes invalides). */
  readonly losses: Map<LossKind, number>;
}

// --- Analyse --------------------------------------------------------------------

/** Front matter mis à part (règle de `risks.ts`), et le reste du document. */
export function splitFrontMatter(markdown: string): { front: string | null; body: string } {
  const match = FRONT_MATTER.exec(markdown);
  if (!match) return { front: null, body: markdown };
  return { front: match[0].replace(/\n$/u, ""), body: markdown.slice(match[0].length) };
}

export function parseMarkdown(body: string): Root {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkMarkliteMath);
  return processor.runSync(processor.parse(body), body) as Root;
}

/** Parcourt tous les nœuds (parent compris). */
function walk(node: Nodes, visit: (node: Nodes, parent: Parents | null) => void): void {
  const go = (current: Nodes, parent: Parents | null): void => {
    visit(current, parent);
    if ("children" in current) for (const child of current.children) go(child, current);
  };
  go(node, null);
}

/** Définitions de liens et d'images (`[nom]: url`), par identifiant normalisé. */
function definitions(tree: Root): Map<string, Definition> {
  const map = new Map<string, Definition>();
  walk(tree, (node) => {
    if (node.type === "definition" && !map.has(node.identifier)) map.set(node.identifier, node);
  });
  return map;
}

/** Adresse d'un lien ou d'une image, références résolues (`null` : non définie). */
function destination(
  node: Link | LinkReference | Image | ImageReference,
  defs: Map<string, Definition>,
): string | null {
  if (node.type === "link" || node.type === "image") return node.url;
  return defs.get(node.identifier)?.url ?? null;
}

/** Chemin d'image relatif au dossier du document (introuvable sans document enregistré). */
export function isRelativeImage(target: string): boolean {
  const t2 = target.trim();
  return !/^file:/iu.test(t2) && !/^[a-z]:[\\/]/iu.test(t2) && !/^[\\/]/u.test(t2);
}

/** Lien relatif (ni schéma, ni ancre) : sans destination dans un PDF. */
export function isRelativeLink(url: string): boolean {
  const u = url.trim();
  return u !== "" && !u.startsWith("#") && !/^[a-z][a-z0-9+.-]*:/iu.test(u);
}

/**
 * Pertes visibles d'après le Markdown seul (sans lecture de fichier) : base de
 * `ExportFormat.losses`. `relativeLinks` : compter les liens relatifs (PDF).
 */
export function staticLosses(
  source: ExportSource,
  options: { relativeLinks: boolean },
): Map<LossKind, number> {
  const losses = new Map<LossKind, number>();
  const { front, body } = splitFrontMatter(source.markdown);
  if (front !== null) addLoss(losses, "frontMatter");
  const tree = parseMarkdown(body);
  const defs = definitions(tree);
  const wiki = new RegExp(WIKI_LINK.source, "gu");
  walk(tree, (node) => {
    switch (node.type) {
      case "html":
        addLoss(losses, "rawHtml");
        break;
      case "text":
        addLoss(losses, "wikiLinks", node.value.match(wiki)?.length ?? 0);
        break;
      case "link":
      case "linkReference": {
        const url = destination(node, defs);
        if (url === null) break;
        if (!safeHref(url)) addLoss(losses, "unsafeLink");
        else if (options.relativeLinks && isRelativeLink(url)) addLoss(losses, "relativeLink");
        break;
      }
      case "image":
      case "imageReference": {
        const url = destination(node, defs);
        if (url === null) break;
        const kind = classifyImageTarget(url);
        if (kind === "remote") addLoss(losses, "remoteImage");
        else if (kind === "unsupported") addLoss(losses, "unsupportedImage");
        else if (kind === "local" && source.docId === null && isRelativeImage(url)) {
          addLoss(losses, "unsavedImage");
        }
        break;
      }
      default:
        break;
    }
  });
  return losses;
}

// --- Préparation asynchrone ------------------------------------------------------

/**
 * Bloc de diagramme : même règle que le mode formaté (`rich-mermaid.ts`) : l'info
 * du bloc est exactement `mermaid` (casse ignorée), sans rien après.
 */
const isMermaid = (node: Code): boolean =>
  (node.lang ?? "").trim().toLowerCase() === "mermaid" && !node.meta?.trim();

type Katex = (typeof import("katex"))["default"];
type Lowlight = ReturnType<(typeof import("../editor/lowlight-core"))["createLowlight"]>;

interface Prepared {
  /** Image → source `data:` (lue) ou `null` (remplacée par son texte alternatif). */
  readonly images: Map<Image | ImageReference, string | null>;
  /** Bloc `mermaid` → image du diagramme, ou `null` (invalide : montré comme code). */
  readonly diagrams: Map<
    Code,
    {
      src: string;
      alt: string;
      /** M1 : texte alternatif écrit par Celvrite (pas de titre `accTitle` dans la source). */
      altFromInterface: boolean;
      width: number;
      height: number;
    } | null
  >;
  readonly katex: Katex | null;
  readonly lowlight: Lowlight | null;
}

/** Octets → `data:` (base64). */
export function dataUrl(mime: string, bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

async function prepare(
  tree: Root,
  source: ExportSource,
  services: ExportServices,
  losses: Map<LossKind, number>,
): Promise<Prepared> {
  const defs = definitions(tree);
  const images = new Map<Image | ImageReference, string | null>();
  const diagrams: Prepared["diagrams"] = new Map();
  const mermaidBlocks: Code[] = [];
  const languages = new Set<string>();
  const found = { math: false };
  const imageNodes: (Image | ImageReference)[] = [];
  walk(tree, (node) => {
    if (node.type === "image" || node.type === "imageReference") imageNodes.push(node);
    else if (node.type === "math" || node.type === "inlineMath") found.math = true;
    else if (node.type === "code") {
      if (isMermaid(node)) mermaidBlocks.push(node);
      else {
        const id = languageId(node.lang);
        if (id !== null) languages.add(id);
      }
    }
  });

  // Images : une lecture par cible écrite (même image plusieurs fois : une lecture).
  const read = new Map<string, Promise<string | null>>();
  for (const node of imageNodes) {
    const url = destination(node, defs);
    if (url === null) continue; // référence non définie : rendue en texte par to-hast
    const kind = classifyImageTarget(url);
    if (kind === "data") {
      images.set(node, url.trim());
      continue;
    }
    if (kind !== "local") {
      images.set(node, null); // distante ou non prise en charge (pertes déjà comptées)
      continue;
    }
    if (source.docId === null && isRelativeImage(url)) {
      images.set(node, null); // document jamais enregistré (perte déjà comptée)
      continue;
    }
    let pending = read.get(url);
    if (!pending) {
      pending = services.readImage(source.docId, url).then(
        (image) => dataUrl(image.mime, image.bytes),
        (error: unknown) => {
          addLoss(losses, imageFailure(error) === "notSaved" ? "unsavedImage" : "unreadableImage");
          return null;
        },
      );
      read.set(url, pending);
    }
    images.set(node, await pending);
  }

  if (mermaidBlocks.length > 0) {
    const { renderDiagram } = await import("../editor/mermaid-render");
    for (const block of mermaidBlocks) {
      // Comme à l'écran, un diagramme à la fois ; thème neutre (document de
      // l'utilisateur : pas les couleurs de Celvrite, 7.3).
      const result = await renderDiagram(block.value, "neutral");
      if (result.ok) {
        diagrams.set(block, {
          src: result.src,
          alt: result.title ?? t.export.diagramAlt(result.type),
          altFromInterface: result.title === null,
          width: Math.round(result.width),
          height: Math.round(result.height),
        });
      } else {
        diagrams.set(block, null);
        addLoss(losses, "diagramError");
      }
    }
  }

  let lowlight: Lowlight | null = null;
  if (languages.size > 0) {
    const { createLowlight } = await import("../editor/lowlight-core");
    const core = createLowlight();
    for (const id of languages) {
      const loader = LANGUAGE_LOADERS[id];
      if (loader) core.register(id, (await loader()).default);
    }
    lowlight = core;
  }

  const katex = found.math ? (await import("katex")).default : null;
  return { images, diagrams, katex, lowlight };
}

// --- Conversion -----------------------------------------------------------------

/** Conteneurs de blocs : un HTML brut qui y est placé est un bloc. */
const BLOCK_PARENTS = new Set(["root", "blockquote", "listItem", "footnoteDefinition"]);

function element(
  tagName: string,
  properties: Element["properties"],
  children: ElementContent[],
): Element {
  return { type: "element", tagName, properties, children };
}

const text = (value: string): Text & ElementContent => ({ type: "text", value });

/**
 * M1 : langue des seuls textes ajoutés par l'export (ceux de l'interface). Le
 * document lui-même n'en porte aucune : sa langue est inconnue (texte de
 * l'utilisateur, quelle que soit la langue de l'interface).
 */
const interfaceLang = (): Element["properties"] => ({ lang: activeLanguage });

function missingImage(alt: string): Element {
  const own = alt.trim() === "";
  return element("span", { className: ["ml-missing-image"], ...(own ? interfaceLang() : {}) }, [
    text(t.export.missingImage(own ? t.export.imageNoAlt : alt)),
  ]);
}

/** M1 : lien de retour des notes (`aria-label` écrit par Celvrite) en langue de l'interface. */
function markFootnoteBackrefs(node: HastRoot | Element): void {
  for (const child of node.children) {
    if (child.type !== "element") continue;
    if (child.tagName === "a" && child.properties.dataFootnoteBackref !== undefined) {
      Object.assign(child.properties, interfaceLang());
    }
    markFootnoteBackrefs(child);
  }
}

function handlers(
  prepared: Prepared,
  trusted: TrustedRaw,
  katexClasses: Set<string>,
  defs: Map<string, Definition>,
): Record<string, Handler> {
  const formula = (source: string, display: boolean): Raw | Element => {
    const katex = prepared.katex;
    if (!katex) return element("code", {}, [text(source)]);
    let html: string;
    try {
      html = katex.renderToString(source, {
        ...KATEX_OPTIONS,
        displayMode: display,
        // Couleur écrite en clair : le fichier exporté n'a pas les variables du thème.
        errorColor: "#b31d28",
      });
    } catch {
      return element("code", { className: ["ml-math-error"] }, [text(source)]);
    }
    for (const match of html.matchAll(/class="([^"]*)"/gu)) {
      for (const name of (match[1] ?? "").split(/\s+/u)) if (name) katexClasses.add(name);
    }
    const raw: Raw = { type: "raw", value: html };
    trusted.add(raw);
    return raw;
  };

  const image = (node: Image | ImageReference): Element => {
    const src = prepared.images.get(node);
    const alt = node.alt ?? "";
    if (src === undefined || src === null) return missingImage(alt);
    const title = node.type === "image" ? node.title : defs.get(node.identifier)?.title;
    return element("img", { src, alt, ...(title ? { title } : {}) }, []);
  };

  const code: Handler = (state: State, node: Code) => {
    const diagram = prepared.diagrams.get(node);
    if (diagram) {
      return element("figure", { className: ["ml-diagram"] }, [
        element(
          "img",
          {
            src: diagram.src,
            alt: diagram.alt,
            width: diagram.width,
            height: diagram.height,
            ...(diagram.altFromInterface ? interfaceLang() : {}),
          },
          [],
        ),
      ]);
    }
    const id = languageId(node.lang);
    const language = node.lang?.trim().split(/\s+/u)[0];
    let children: ElementContent[] = [text(node.value)];
    if (id !== null && prepared.lowlight?.registered(id) === true) {
      children = prepared.lowlight.highlight(id, node.value).children as ElementContent[];
    }
    const codeEl = element(
      "code",
      language ? { className: [`language-${language}`] } : {},
      children,
    );
    const pre = element("pre", {}, [codeEl]);
    state.patch(node, pre);
    return pre;
  };

  return {
    // HTML brut : échappé, jamais interprété.
    html: (_state: State, node: Html, parent: Parents | undefined) =>
      parent && BLOCK_PARENTS.has(parent.type)
        ? element("pre", { className: ["ml-raw-html"] }, [element("code", {}, [text(node.value)])])
        : text(node.value),
    math: (_state: State, node: Math) => {
      const rendered = formula(node.value, true);
      return element("div", { className: ["ml-math-block"] }, [rendered]);
    },
    inlineMath: (_state: State, node: InlineMath) => formula(node.value, false),
    code,
    image: (_state: State, node: Image) => image(node),
    imageReference: (_state: State, node: ImageReference) => image(node),
    // Lien refusé (javascript:, data:…) : le texte reste, sans lien.
    link: (state: State, node: Link) => {
      const children = state.all(node);
      if (!safeHref(node.url)) return element("span", { className: ["ml-unsafe-link"] }, children);
      const props: Element["properties"] = { href: node.url };
      if (node.title) props.title = node.title;
      if (/^https?:/iu.test(node.url.trim())) props.rel = ["noopener", "noreferrer"];
      const a = element("a", props, children);
      state.patch(node, a);
      return a;
    },
    // Lien par référence : même règle, adresse lue dans sa définition.
    linkReference: (state: State, node: LinkReference) => {
      const url = defs.get(node.identifier)?.url;
      if (url !== undefined && !safeHref(url)) {
        return element("span", { className: ["ml-unsafe-link"] }, state.all(node));
      }
      return defaultHandlers.linkReference(state, node);
    },
  };
}

/** `<title>` : nom du document sans extension, sinon « Sans titre » (langue de l'interface). */
function pageTitle(name: string): string {
  const stem = name.replace(/\.(?:md|markdown)$/iu, "").trim();
  return stem === ""
    ? `<title lang="${activeLanguage}">${escapeHtml(t.export.untitled)}</title>`
    : `<title>${escapeHtml(stem)}</title>`;
}

const escapeHtml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** CSP écrite dans le fichier : aucune ressource distante, aucun script. */
export function exportCsp(fontSrc: "data:" | "'self'"): string {
  return [
    "default-src 'none'",
    "img-src data:",
    "style-src 'unsafe-inline'",
    `font-src ${fontSrc}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/** Rend le document en page HTML complète. */
export async function renderHtml(
  source: ExportSource,
  services: ExportServices,
  options: RenderOptions,
): Promise<RenderResult> {
  const losses = new Map<LossKind, number>();
  const { front, body } = splitFrontMatter(source.markdown);
  const tree = parseMarkdown(body);
  const defs = definitions(tree);
  const prepared = await prepare(tree, source, services, losses);
  const trusted: TrustedRaw = new WeakSet();
  const katexClasses = new Set<string>();
  const hast = toHast(tree, {
    handlers: handlers(prepared, trusted, katexClasses, defs),
    footnoteLabel: t.export.footnotes,
    footnoteLabelProperties: { className: ["sr-only"], ...interfaceLang() },
    footnoteBackLabel: t.export.footnoteBack,
  }) as HastRoot;
  markFootnoteBackrefs(hast);
  if (front !== null) {
    hast.children.unshift(
      element("pre", { className: ["ml-front-matter"] }, [element("code", {}, [text(front)])]),
    );
  }
  const content = toHtml(sanitizeTree(hast, trusted), { allowDangerousHtml: true });
  const math = prepared.katex === null ? "" : await katexCss(katexClasses, options.fonts);
  const html = [
    "<!DOCTYPE html>",
    // M1 : pas de `lang` : le contenu est le texte de l'utilisateur, de langue inconnue.
    // Seuls les textes ajoutés par l'export portent la langue de l'interface.
    "<html>",
    "<head>",
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${exportCsp(options.fontSrc)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    '<meta name="generator" content="Celvrite">',
    pageTitle(source.name),
    `<style>\n${EXPORT_CSS}\n${PRINT_CSS}\n${math}</style>`,
    "</head>",
    "<body>",
    `<main class="ml-export">\n${content}\n</main>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
  return { html, losses };
}
