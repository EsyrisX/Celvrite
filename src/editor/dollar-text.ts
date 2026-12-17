/**
 * Les `$` du TEXTE (pas des formules) en mode formaté (I1, revue de l'étape 1 de
 * la phase 5). But : ne jamais retirer un `\$` écrit par l'auteur, n'ajouter un
 * `\` que s'il est nécessaire, et rester lisible par Pandoc / Obsidian.
 *
 * - **Lecture** (`markAuthoredDollars`) : chaque `$` du texte devient un nœud
 *   `markliteDollar` qui retient s'il était échappé dans la source (`\$`, ou une
 *   entité comme `&#36;`), d'après la position du texte dans la source. Dans
 *   ProseMirror, c'est une marque invisible (`marklite_dollar`, `rich-math.ts`) :
 *   le texte reste du texte (recherche, comptage, copier-coller inchangés).
 * - **Écriture** (`decideDollarEscapes`, appelée avant chaque écriture, au niveau
 *   du paragraphe) :
 *   - `$` de l'auteur : écrit comme il l'avait écrit ; seule exception, échappé si
 *     MarkLite le relirait comme une formule (son contexte a été modifié) ;
 *   - `$` nouveau (tapé ou modifié) : échappé seulement s'il ouvrirait une formule
 *     selon Pandoc (suivi d'un non-blanc, et un `$` plus loin dans le paragraphe
 *     fermerait : précédé d'un non-blanc, non suivi d'un chiffre), ou selon la
 *     relecture de MarkLite (paires de micromark, règle `isValidInlineFormula`).
 *     Seul le `$` ouvrant est échappé.
 * Résultat stable : un `$` écrit sans `\` n'ouvre rien à la relecture, et un `\$`
 * relu est un `$` de l'auteur échappé, réécrit tel quel.
 */
import type { Nodes, Parents, PhrasingContent, Root, Text } from "mdast";
import type { InlineMath } from "mdast-util-math";

export interface DollarNode {
  type: "markliteDollar";
  /** Écrit `\$` (vrai) ou `$`. */
  escaped: boolean;
  /** Vrai si le `$` vient du fichier (lecture), faux s'il a été tapé. */
  authored?: boolean;
  children: Text[];
  position?: Text["position"];
  data?: Text["data"];
}

declare module "mdast" {
  interface PhrasingContentMap {
    markliteDollar: DollarNode;
  }
  interface RootContentMap {
    markliteDollar: DollarNode;
  }
}

// --- Lecture ------------------------------------------------------------------------

const ASCII_PUNCTUATION = /[!-/:-@[-`{-~]/u;
const ENTITY = /^&(?:#\d{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/u;

/**
 * Pour chaque unité de `value` (texte lu), vrai si elle était échappée dans `raw`
 * (sa source) : `\x` ou entité HTML. Les caractères de la source absents du texte
 * (préfixes `> ` de citation, espaces de début de ligne) sont sautés. `null` si
 * l'alignement échoue.
 */
export function escapedFlags(raw: string, value: string): boolean[] | null {
  const flags: boolean[] = [];
  let i = 0;
  for (let j = 0; j < value.length;) {
    if (i >= raw.length) return null;
    const ch = value[j] ?? "";
    if (raw[i] === "\\" && raw[i + 1] === ch && ASCII_PUNCTUATION.test(ch)) {
      flags.push(true);
      i += 2;
      j++;
      continue;
    }
    if (raw[i] === ch) {
      flags.push(false);
      i++;
      j++;
      continue;
    }
    const entity = raw[i] === "&" ? ENTITY.exec(raw.slice(i)) : null;
    if (entity) {
      // Caractère écrit par une référence (`&#36;`) : compté comme échappé.
      const units = (value.codePointAt(j) ?? 0) > 0xffff ? 2 : 1;
      for (let u = 0; u < units; u++) flags.push(true);
      i += entity[0].length;
      j += units;
      continue;
    }
    i++; // caractère de la source sans équivalent dans le texte
  }
  return flags;
}

const dollar = (escaped: boolean, authored: boolean): DollarNode => ({
  type: "markliteDollar",
  escaped,
  authored,
  children: [{ type: "text", value: "$" }],
});

/** Coupe un texte en morceaux de texte et nœuds `$`. */
function splitDollars(
  value: string,
  escapedAt: (index: number) => boolean,
  authored: boolean,
): PhrasingContent[] {
  const out: PhrasingContent[] = [];
  let text = "";
  for (let k = 0; k < value.length; k++) {
    const ch = value[k] ?? "";
    if (ch !== "$") {
      text += ch;
      continue;
    }
    if (text !== "") out.push({ type: "text", value: text });
    text = "";
    out.push(dollar(escapedAt(k), authored));
  }
  if (text !== "") out.push({ type: "text", value: text });
  return out;
}

/** Nœud `$` de l'auteur, non échappé (délimiteur d'une fausse formule relue en texte). */
export function authoredDollars(count: number): DollarNode[] {
  return Array.from({ length: count }, () => dollar(false, true));
}

/**
 * Lecture : chaque `$` des textes de `tree` devient un nœud `markliteDollar` de
 * l'auteur, échappé ou non selon la source. Les textes sans position (créés par
 * l'analyse) ou déjà traités sont laissés tels quels.
 */
export function markAuthoredDollars(tree: Root, source: string): void {
  const visit = (parent: Parents): void => {
    for (let i = 0; i < parent.children.length; i++) {
      const child = parent.children[i];
      if (!child) continue;
      if (child.type === "markliteDollar") continue;
      if (child.type !== "text") {
        if ("children" in child) visit(child);
        continue;
      }
      if (!child.value.includes("$")) continue;
      const start = child.position?.start.offset;
      const end = child.position?.end.offset;
      if (start === undefined || end === undefined) continue;
      const flags = escapedFlags(source.slice(start, end), child.value);
      const pieces = splitDollars(child.value, (k) => flags?.[k] ?? false, true);
      (parent.children as PhrasingContent[]).splice(i, 1, ...pieces);
      i += pieces.length - 1;
    }
  };
  visit(tree);
}

// --- Écriture -------------------------------------------------------------------------

/** Un `$` du texte, à décider. */
interface DollarRef {
  readonly authored: boolean;
  escaped: boolean;
}

interface Slot {
  readonly ch: string;
  readonly ref?: DollarRef;
  /** Premier caractère d'une formule : indice qui suit sa fin. */
  formulaEnd?: number;
  /**
   * Limite du texte d'un lien (`ch` vide). Pandoc lit un lien avant les formules :
   * un `$` dans le texte du lien ne s'apparie pas avec un `$` hors du lien.
   */
  scope?: "open" | "close";
}

const PHRASING_CONTAINERS = new Set(["paragraph", "heading", "tableCell"]);

/** Écriture d'une formule en ligne, telle que l'écrira `math-markdown.ts`. */
function formulaText(node: InlineMath): string {
  const raw = (node.data as { raw?: string | null } | undefined)?.raw;
  return typeof raw === "string" ? raw : `$${node.value.trim()}$`;
}

/**
 * Aplatit le contenu en ligne d'un paragraphe : caractères tels qu'ils seront
 * écrits (approximation suffisante pour décider des `$`), et, pour chaque nœud
 * texte ou `$`, ses `$` dans l'ordre.
 */
function flatten(children: readonly Nodes[], slots: Slot[], refs: Map<Nodes, DollarRef[]>): void {
  const push = (text: string): void => {
    for (const ch of text) slots.push({ ch });
  };
  for (const node of children) {
    switch (node.type) {
      case "text": {
        const list: DollarRef[] = [];
        for (const ch of node.value) {
          if (ch === "$") {
            const ref: DollarRef = { authored: false, escaped: false };
            list.push(ref);
            slots.push({ ch, ref });
          } else slots.push({ ch });
        }
        if (list.length > 0) refs.set(node, list);
        break;
      }
      case "markliteDollar": {
        const list: DollarRef[] = [];
        for (const text of node.children) {
          for (const ch of text.value) {
            if (ch === "$") {
              const ref: DollarRef = { authored: node.authored ?? false, escaped: node.escaped };
              list.push(ref);
              slots.push({ ch, ref });
            } else slots.push({ ch });
          }
        }
        refs.set(node, list);
        break;
      }
      case "inlineMath": {
        const start = slots.length;
        push(formulaText(node));
        const first = slots[start];
        if (first) first.formulaEnd = slots.length;
        break;
      }
      case "inlineCode":
        push(`\`${node.value}\``);
        break;
      case "break":
        push("\n");
        break;
      case "emphasis":
        push("*");
        flatten(node.children, slots, refs);
        push("*");
        break;
      case "strong":
        push("**");
        flatten(node.children, slots, refs);
        push("**");
        break;
      case "delete":
        push("~~");
        flatten(node.children, slots, refs);
        push("~~");
        break;
      case "link":
        push("[");
        slots.push({ ch: "", scope: "open" });
        flatten(node.children, slots, refs);
        slots.push({ ch: "", scope: "close" });
        push("](u)");
        break;
      default:
        if ("children" in node) flatten(node.children as Nodes[], slots, refs);
        else if ("value" in node && typeof node.value === "string") push(node.value);
        else push("x");
    }
  }
}

const isBlank = (ch: string | undefined): boolean => ch === undefined || /\s/u.test(ch);

/** Balayage de Pandoc : échappe les `$` nouveaux qui ouvriraient une formule. */
function pandocPass(slots: Slot[]): boolean {
  let changed = false;
  const escaped = (k: number): boolean => slots[k]?.ref?.escaped ?? false;
  for (let i = 0; i < slots.length;) {
    const slot = slots[i];
    if (slot?.ch !== "$" || escaped(i)) {
      i++;
      continue;
    }
    if (slot.formulaEnd !== undefined) {
      i = slot.formulaEnd; // formule réelle : Pandoc la lit aussi
      continue;
    }
    const next = slots[i + 1]?.ch;
    if (isBlank(next) || next === "$") {
      i++;
      continue;
    }
    let closer = -1;
    for (let k = i + 1, depth = 0; k < slots.length; k++) {
      const scope = slots[k]?.scope;
      if (scope === "open") depth++;
      if (scope === "close" && depth-- === 0) break; // fin du lien qui contient l'ouvrant
      if (depth > 0 || slots[k]?.ch !== "$" || escaped(k)) continue;
      if (isBlank(slots[k - 1]?.ch) || /\d/u.test(slots[k + 1]?.ch ?? "")) continue;
      closer = k;
      break;
    }
    if (closer === -1) {
      i++;
      continue;
    }
    if (slot.ref && !slot.ref.authored) {
      // `$` nouveau qui ouvrirait une formule pour Pandoc : échappé.
      slot.ref.escaped = true;
      changed = true;
      i++;
    } else {
      i = closer + 1; // `$` de l'auteur : laissé tel quel, comme il l'a voulu
    }
  }
  return changed;
}

/**
 * Relecture par MarkLite (paires de micromark + `isValidInlineFormula`) : échappe
 * un `$` du texte qui formerait une formule. Renvoie vrai si quelque chose change.
 *
 * Comme micromark : un ouvrant est une suite de `$` non échappée ; le fermant est
 * la suite suivante de même longueur, échappée ou non (dans une formule, `\` n'échappe
 * rien : `$\$5$` se ferme sur le deuxième `$`, contenu `\`, donc pas une formule).
 */
function markliteRereadPass(
  slots: Slot[],
  isValid: (inner: string, size: number, after: string | undefined) => boolean,
): boolean {
  interface Run {
    start: number;
    size: number;
  }
  const escapedAt = (k: number): boolean => slots[k]?.ref?.escaped ?? false;
  const written = (k: number): string => (escapedAt(k) ? "\\$" : (slots[k]?.ch ?? ""));
  const runs: Run[] = [];
  for (let k = 0; k < slots.length; k++) {
    if (slots[k]?.ch !== "$") continue;
    const last = runs.at(-1);
    // Un `\$` coupe la suite : il commence la sienne (le `\` est écrit avant lui).
    if (last && last.start + last.size === k && !escapedAt(k)) last.size++;
    else runs.push({ start: k, size: 1 });
  }
  for (let r = 0; r < runs.length; r++) {
    const run = runs[r];
    if (!run) continue;
    // Ouvrant : sans son premier `$` s'il est échappé.
    const opener = escapedAt(run.start) ? { start: run.start + 1, size: run.size - 1 } : run;
    if (opener.size === 0) continue;
    const m = runs.findIndex((other, index) => index > r && other.size === opener.size);
    const closer = runs[m];
    if (!closer) continue;
    let inner = "";
    for (let k = opener.start + opener.size; k < closer.start; k++) inner += written(k);
    if (!isValid(inner, opener.size, slots[closer.start + closer.size]?.ch)) continue;
    const first = slots[opener.start];
    if (first?.formulaEnd === closer.start + closer.size) {
      r = m; // la formule réelle elle-même
      continue;
    }
    const openerSlots = slots.slice(opener.start, opener.start + opener.size);
    if (openerSlots.every((slot) => slot.ref)) {
      for (const slot of openerSlots) if (slot.ref) slot.ref.escaped = true;
      return true;
    }
  }
  return false;
}

/** Remplace textes et nœuds `$` par du texte et des nœuds `$` d'un seul caractère, décidés. */
function rebuild(parent: Parents, refs: Map<Nodes, DollarRef[]>): void {
  const out: Nodes[] = [];
  for (const child of parent.children as Nodes[]) {
    const list = refs.get(child);
    if (list && (child.type === "text" || child.type === "markliteDollar")) {
      const value =
        child.type === "text" ? child.value : child.children.map((c) => c.value).join("");
      let n = 0;
      out.push(
        ...splitDollars(
          value,
          () => list[n++]?.escaped ?? false,
          child.type === "markliteDollar" && (child.authored ?? false),
        ),
      );
      continue;
    }
    if ("children" in child && child.type !== "markliteDollar") rebuild(child, refs);
    out.push(child);
  }
  (parent as { children: Nodes[] }).children = out;
}

/**
 * Écriture : décide, paragraphe par paragraphe, quels `$` du texte s'écrivent `\$`.
 * Modifie l'arbre (nœuds `$` d'un caractère, champ `escaped` final).
 */
export function decideDollarEscapes(
  tree: Root,
  isValid: (inner: string, size: number, after: string | undefined) => boolean,
): void {
  const visit = (node: Nodes): void => {
    if (!("children" in node)) return;
    if (PHRASING_CONTAINERS.has(node.type)) {
      const slots: Slot[] = [];
      const refs = new Map<Nodes, DollarRef[]>();
      flatten(node.children as Nodes[], slots, refs);
      if (refs.size === 0) return;
      for (let round = 0; round < 50; round++) {
        const a = pandocPass(slots);
        const b = markliteRereadPass(slots, isValid);
        if (!a && !b) break;
      }
      rebuild(node, refs);
      return;
    }
    for (const child of node.children as Nodes[]) visit(child);
  };
  visit(tree);
}

/** Règle d'écriture d'un nœud `$` (après `decideDollarEscapes`). */
export function writeDollarNode(node: DollarNode): string {
  const text = node.children.map((c) => c.value).join("");
  return node.escaped ? text.replaceAll("$", "\\$") : text;
}
