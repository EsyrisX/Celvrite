/**
 * 6.12 : nettoyage de l'arbre HTML (hast) de l'export, en dernier, juste avant
 * l'écriture du texte HTML. Défense en profondeur : le rendu ne produit déjà que des
 * éléments connus (le HTML brut du Markdown est échappé, jamais interprété), mais
 * ce nettoyage ne dépend d'aucune autre étape (décision 7 d'`ARCHITECTURE.md`).
 *
 * - Liste blanche de balises et d'attributs ; tout le reste est retiré (balise
 *   inconnue : retirée avec son contenu s'il s'agit de `script`, `style`, `iframe`...,
 *   sinon son texte est gardé).
 * - Adresses : `href` vérifié APRÈS décodage des entités et des échappements
 *   (`validateUrl` : http, https, mailto, chemin relatif, ancre) ; refusé : l'attribut
 *   est retiré, le texte du lien reste. `src` d'image : seulement `data:image/…`
 *   produit par l'export lui-même (aucune ressource distante).
 * - Aucun gestionnaire d'événement (`on…`), aucun `style` en ligne, aucun `iframe`.
 * - HTML déjà formé (`raw`) : seulement celui que l'export a lui-même produit
 *   (formules KaTeX), reconnu par son identité, jamais celui du document.
 */
import type { Element, ElementContent, Nodes, Properties, Root } from "hast";
import { validateUrl } from "../markdown/validate";

/** Nœuds `raw` produits par l'export (formules) : les seuls gardés. */
export type TrustedRaw = WeakSet<object>;

/** Balises dont le contenu n'est jamais gardé (même en texte). */
const DROP_WITH_CONTENT = new Set([
  "script",
  "style",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "template",
  "noscript",
  "svg",
  "math",
  "link",
  "meta",
  "base",
  "form",
  "textarea",
  "select",
  "button",
]);

/** Attributs permis par balise (`*` : toutes les balises). Noms hast (propriétés). */
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  // `lang` : posé par l'export sur ses propres textes (M1) ; inoffensif.
  "*": ["className", "id", "title", "lang", "ariaHidden", "ariaLabel", "ariaDescribedBy"],
  a: ["href", "rel", "dataFootnoteRef", "dataFootnoteBackref"],
  img: ["src", "alt", "width", "height"],
  input: ["type", "checked", "disabled"],
  ol: ["start"],
  td: ["align"],
  th: ["align"],
  section: ["dataFootnotes"],
  code: [],
  pre: [],
};

const TAGS = new Set([
  "a",
  "blockquote",
  "br",
  "code",
  "del",
  "div",
  "em",
  "figure",
  "figcaption",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "img",
  "input",
  "li",
  "ol",
  "p",
  "pre",
  "section",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
]);

/** Adresse d'un lien acceptée dans le fichier exporté (après décodage). */
export function safeHref(url: string): boolean {
  if (url.trim() === "") return true; // lien vide : aucune navigation
  return validateUrl(url).ok;
}

/** Source d'image acceptée : une image `data:` (produite par l'export). */
export function safeImageSrc(src: string): boolean {
  return /^data:image\/(?:png|jpeg|gif|webp|bmp|avif|x-icon|vnd\.microsoft\.icon|svg\+xml)[;,]/u.test(
    src,
  );
}

function cleanProperties(tag: string, properties: Properties): Properties {
  const allowed = new Set([...(ALLOWED["*"] ?? []), ...(ALLOWED[tag] ?? [])]);
  const out: Properties = {};
  for (const [name, value] of Object.entries(properties)) {
    if (!allowed.has(name) || value === undefined || value === null) continue;
    if (name === "href") {
      if (typeof value !== "string" || !safeHref(value)) continue;
    }
    if (name === "src") {
      if (typeof value !== "string" || !safeImageSrc(value)) continue;
    }
    if (tag === "input" && name === "type" && value !== "checkbox") continue;
    if ((tag === "td" || tag === "th") && name === "align") {
      if (value !== "left" && value !== "center" && value !== "right") continue;
    }
    out[name] = value;
  }
  // Une case à cocher n'est jamais modifiable dans le fichier exporté.
  if (tag === "input") out.disabled = true;
  return out;
}

function cleanChildren(children: readonly Nodes[], trusted: TrustedRaw): ElementContent[] {
  const out: ElementContent[] = [];
  for (const child of children) {
    switch (child.type) {
      case "text":
        out.push(child);
        break;
      case "raw":
        if (trusted.has(child)) out.push(child);
        break;
      case "element": {
        const tag = child.tagName.toLowerCase();
        if (DROP_WITH_CONTENT.has(tag)) break;
        const kids = cleanChildren(child.children, trusted);
        if (!TAGS.has(tag)) {
          out.push(...kids); // balise inconnue : son texte seulement
          break;
        }
        const element: Element = {
          type: "element",
          tagName: tag,
          properties: cleanProperties(tag, child.properties),
          children: tag === "input" || tag === "img" || tag === "br" || tag === "hr" ? [] : kids,
        };
        out.push(element);
        break;
      }
      default:
        // Commentaires, doctype, racines imbriquées : retirés.
        break;
    }
  }
  return out;
}

/** Copie nettoyée de l'arbre (l'original n'est pas modifié). */
export function sanitizeTree(tree: Root, trusted: TrustedRaw): Root {
  return { type: "root", children: cleanChildren(tree.children, trusted) };
}
