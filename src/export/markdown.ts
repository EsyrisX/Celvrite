/**
 * Lecture du Markdown commune aux formats d'export (6.12, puis P2 de la 0.3.0 : sortie
 * de `render.ts` pour que l'export PMD lise le document exactement comme l'export HTML,
 * sans charger le rendu HTML). Même analyse que l'écran : remark (CommonMark + GFM)
 * et les formules de Celvrite (`remarkMarkliteMath`).
 */
import type {
  Definition,
  Image,
  ImageReference,
  Link,
  LinkReference,
  Nodes,
  Parents,
  Root,
} from "mdast";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { remarkMarkliteMath } from "../editor/math-markdown";
import { FRONT_MATTER } from "../markdown/risks";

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
export function walk(node: Nodes, visit: (node: Nodes, parent: Parents | null) => void): void {
  const go = (current: Nodes, parent: Parents | null): void => {
    visit(current, parent);
    if ("children" in current) for (const child of current.children) go(child, current);
  };
  go(node, null);
}

/** Définitions de liens et d'images (`[nom]: url`), par identifiant normalisé. */
export function definitions(tree: Root): Map<string, Definition> {
  const map = new Map<string, Definition>();
  walk(tree, (node) => {
    if (node.type === "definition" && !map.has(node.identifier)) map.set(node.identifier, node);
  });
  return map;
}

/** Adresse d'un lien ou d'une image, références résolues (`null` : non définie). */
export function destination(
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

/** Lien relatif (ni schéma, ni ancre) : sans destination dans un PDF ni en PMD. */
export function isRelativeLink(url: string): boolean {
  const u = url.trim();
  return u !== "" && !u.startsWith("#") && !/^[a-z][a-z0-9+.-]*:/iu.test(u);
}
