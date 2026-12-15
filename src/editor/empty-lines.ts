/**
 * F1 : lignes vides du mode formaté, comportement Markdown standard.
 *
 * En Markdown, plusieurs lignes vides valent une seule : un paragraphe vide
 * (Entrée deux fois en mode formaté) n'a pas d'équivalent. Deux étapes :
 *
 * - À l'enregistrement : `dropEmptyParagraphs` retire les paragraphes vides du
 *   document ProseMirror avant la sérialisation. (Le sérialiseur de Milkdown
 *   n'exécute pas les transformations remark : seule l'analyse le fait.)
 * - À l'analyse : `dropEmptyLines` (transformation remark) retire les lignes
 *   `<br>` seules (`<br />`, `<br/>`, `<BR>`...), forme écrite par Milkdown avant
 *   la correction F1. Un `<br />` au milieu d'un paragraphe (`a<br />b`) n'est
 *   pas touché.
 */
import { Fragment, type Node } from "@milkdown/kit/prose/model";

/** Nœud mdast, réduit à ce qu'on lit ici. */
interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
}

const BR_ONLY = /^<br\s*\/?\s*>$/i;

const isBr = (node: MdNode): boolean =>
  node.type === "html" && typeof node.value === "string" && BR_ONLY.test(node.value.trim());

/** Vrai pour un bloc qui ne représente qu'une ligne vide. */
export function isEmptyLineBlock(node: MdNode): boolean {
  if (isBr(node)) return true;
  if (node.type !== "paragraph") return false;
  const children = node.children ?? [];
  return children.every(
    (child) => isBr(child) || (child.type === "text" && (child.value ?? "").trim() === ""),
  );
}

/** Conteneurs de blocs où l'on retire les lignes vides (pas les cellules : contenu en ligne). */
const BLOCK_CONTAINERS = new Set(["root", "blockquote", "listItem", "footnoteDefinition"]);

export function dropEmptyLines(tree: unknown): void {
  visit(tree as MdNode);
}

function visit(node: MdNode): void {
  if (!node.children) return;
  if (BLOCK_CONTAINERS.has(node.type)) {
    node.children = node.children.filter((child) => !isEmptyLineBlock(child));
  }
  for (const child of node.children) visit(child);
}

/** Paragraphe sans contenu visible (vide, ou espaces seulement). */
function isEmptyParagraph(node: Node): boolean {
  if (node.type.name !== "paragraph") return false;
  let empty = true;
  node.forEach((child) => {
    if (!child.isText || (child.text ?? "").trim() !== "") empty = false;
  });
  return empty;
}

/**
 * Copie du document sans ses paragraphes vides. Un conteneur dont c'était le seul
 * contenu (cellule de tableau, élément de liste) est laissé tel quel : le schéma
 * exige au moins un paragraphe, et une cellule vide est un contenu légitime.
 * Renvoie le document lui-même s'il n'y a rien à retirer.
 */
export function dropEmptyParagraphs(node: Node): Node {
  if (node.isTextblock || node.isLeaf) return node;
  const kept: Node[] = [];
  let changed = false;
  // Boucle indexée (et non `forEach`) : l'analyse de flux de TypeScript suit
  // alors les affectations de `changed`.
  for (let i = 0; i < node.childCount; i++) {
    const child = node.child(i);
    if (isEmptyParagraph(child)) {
      changed = true;
      continue;
    }
    const copy = dropEmptyParagraphs(child);
    if (copy !== child) changed = true;
    kept.push(copy);
  }
  if (!changed) return node;
  if (kept.length === 0 && node.type.name !== "doc") return node;
  return node.copy(Fragment.from(kept));
}
