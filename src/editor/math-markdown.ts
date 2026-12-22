/**
 * Formules en Markdown pour le mode formaté (phase 5, 5.2) : analyse et écriture,
 * sans affichage (KaTeX est ailleurs : `rich-math.ts`).
 *
 * Syntaxe lue : `micromark-extension-math` (`$...$`, `$$...$$` en ligne,
 * blocs délimités par `$$`). Trois corrections, pour la fidélité :
 *
 * 1. **Même règle que l'avertissement (`markdown/risks.ts`, Pandoc)** : une formule
 *    en ligne n'en est une que si le contenu ne commence ni ne finit par un espace,
 *    ne finit pas par `\`, et (pour `$` simple) n'est pas suivie d'un chiffre.
 *    Sinon (« 5 $ et 10 $ »), c'est du texte : micromark, qui traite `$` comme
 *    le code en ligne, en aurait fait une formule et l'aurait réécrite `$et 10$`.
 * 2. **Source conservée** : chaque formule garde son écriture exacte (`$$x$$` en
 *    ligne, espaces, `\|` dans un tableau...) et la réécrit telle quelle tant
 *    qu'on ne la modifie pas.
 * 3. **`$` du texte** (`dollar-text.ts`, I1) : un `\$` de l'auteur n'est jamais
 *    retiré ; un `$` nouveau n'est échappé que s'il ouvrirait une formule (selon
 *    Pandoc ou selon la relecture de MarkLite). « 5 $ et 10 $ » reste tel quel.
 *
 * Limites (documentées dans `tests/fixtures/README.md`) : une fausse formule qui
 * s'étend sur plusieurs lignes, ou dont le contenu croise de la mise en forme
 * (`*a $ b* c$`), est relue comme du texte littéral.
 */
import { math } from "micromark-extension-math";
import { mathFromMarkdown } from "mdast-util-math";
import type { InlineMath, Math } from "mdast-util-math";
import type { Nodes, Parents, PhrasingContent, Root, Text } from "mdast";
import { defaultHandlers } from "mdast-util-to-markdown";
import type { Handle, Options as ToMarkdownExtension, State } from "mdast-util-to-markdown";
import {
  authoredDollars,
  decideDollarEscapes,
  markAuthoredDollars,
  writeDollarNode,
  type DollarNode,
} from "./dollar-text";
import type { Processor } from "unified";

/** Données ajoutées aux nœuds de formule par l'analyse. */
// Champs ajoutés par MarkLite aux nœuds de formule (voir `MathData` ci-dessous),
// déclarés pour le typage depuis que `mdast-util-to-hast` (export, 6.12) donne des
// champs au type `Data` de mdast (vérification des propriétés en trop).
declare module "mdast-util-math" {
  interface MathData {
    fence?: number;
  }
  interface InlineMathData {
    raw?: string | null;
  }
}

export interface MathData {
  /** Écriture exacte de la formule en ligne, ou `null` (à regénérer). */
  raw?: string | null;
  /** Longueur de la clôture d'un bloc (`$$`, `$$$`...). */
  fence?: number;
}

/**
 * Règle commune à l'analyse, à l'écriture et à l'avertissement : le contenu d'une
 * formule en ligne délimitée par `size` dollars, suivie du caractère `after`.
 */
export function isValidInlineFormula(
  inner: string,
  size: number,
  after: string | undefined,
): boolean {
  if (inner.length === 0) return false;
  if (/^\s/u.test(inner) || /\s$/u.test(inner)) return false;
  if (inner.endsWith("\\")) return false;
  // Pour un `$` simple seulement : « 10$5 » n'ouvre pas de formule.
  if (size === 1 && after !== undefined && /\d/u.test(after)) return false;
  return true;
}

const leadingDollars = (text: string): number => /^\$*/u.exec(text)?.[0].length ?? 0;

// --- Analyse -------------------------------------------------------------------

type Reparse = (markdown: string) => Root;

function offsets(node: Nodes): { start: number; end: number } | null {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  return start === undefined || end === undefined ? null : { start, end };
}

/**
 * Contenu en ligne d'un bout de Markdown, s'il forme un seul paragraphe. Les
 * espaces de tête, qu'un paragraphe ignore, sont gardés en texte.
 */
function phrasingOf(markdown: string, reparse: Reparse): PhrasingContent[] | null {
  const leading = /^[ \t]*/u.exec(markdown)?.[0] ?? "";
  const body = markdown.slice(leading.length);
  if (body === "") return leading === "" ? [] : [{ type: "text", value: leading }];
  const root = reparse(body);
  fixInlineMath(root, body, reparse);
  const [first, ...others] = root.children;
  if (!first || others.length > 0 || first.type !== "paragraph") return null;
  return leading === "" ? first.children : [{ type: "text", value: leading }, ...first.children];
}

/**
 * Applique la règle aux formules en ligne lues par micromark (correction 1) et
 * mémorise l'écriture exacte des formules valides (correction 2).
 */
export function fixInlineMath(tree: Root, source: string, reparse: Reparse): void {
  const visit = (parent: Parents): void => {
    for (let i = 0; i < parent.children.length; i++) {
      const child = parent.children[i];
      if (!child) continue;
      if (child.type === "math") {
        const at = offsets(child);
        const fence = at ? leadingDollars(source.slice(at.start).trimStart()) : 2;
        child.data = { ...child.data, fence: Math.max(2, fence) };
        continue;
      }
      if (child.type !== "inlineMath") {
        if ("children" in child) visit(child);
        continue;
      }
      const at = offsets(child);
      if (!at) continue;
      const raw = source.slice(at.start, at.end);
      const size = leadingDollars(raw);
      const inner = raw.slice(size, raw.length - size);
      if (isValidInlineFormula(inner, size, source[at.end])) {
        // Sur plusieurs lignes, l'écriture d'origine contient les préfixes des
        // conteneurs (« > ») : elle sera regénérée.
        child.data = { ...child.data, raw: raw.includes("\n") ? null : raw };
        continue;
      }
      // Pas une formule : le `$` ouvrant devient du texte, et la suite est relue
      // (elle peut contenir une vraie formule : « $5 et $x$ »). On relit jusqu'à
      // la fin du parent quand c'est sur la même ligne, pour lire comme Pandoc.
      const last = parent.children.at(-1);
      const parentEnd = last ? offsets(last)?.end : undefined;
      const toEnd = parentEnd !== undefined ? source.slice(at.start + size, parentEnd) : "";
      const sameLine = parentEnd !== undefined && !toEnd.includes("\n");
      const rest = sameLine ? toEnd : raw.slice(size);
      const replaced = phrasingOf(rest, reparse) ?? [{ type: "text", value: rest } satisfies Text];
      // Le `$` ouvrant est un `$` de l'auteur, non échappé (I1).
      const opener = authoredDollars(size);
      const count = sameLine ? parent.children.length - i : 1;
      (parent.children as PhrasingContent[]).splice(i, count, ...opener, ...replaced);
      i += opener.length + replaced.length - 1; // ce qui a été relu est déjà corrigé
    }
  };
  visit(tree);
  // I1 : chaque `$` du texte retient s'il était échappé dans la source. Les
  // parties relues ci-dessus l'ont déjà fait avec leur propre source.
  markAuthoredDollars(tree, source);
}

// --- Écriture ------------------------------------------------------------------

/** Plus longue suite de `$` dans un texte. */
function longestDollarRun(text: string): number {
  let best = 0;
  for (const run of text.match(/\$+/gu) ?? []) best = Math.max(best, run.length);
  return best;
}

function inTableCell(state: State): boolean {
  return state.stack.includes("tableCell");
}

const inlineMathHandler: Handle = (node: InlineMath, _parent, state, info) => {
  const data = node.data as MathData | undefined;
  const after = info.after.length > 0 ? info.after : undefined;
  const raw = data?.raw;
  if (typeof raw === "string") {
    const size = leadingDollars(raw);
    const inner = raw.slice(size, raw.length - size);
    // Toujours valide à cet endroit (un chiffre a pu être tapé juste après) :
    // écriture d'origine, à l'octet près.
    if (isValidInlineFormula(inner, size, after)) return raw;
  }
  // Formule modifiée (ou écriture d'origine inutilisable) : regénérée.
  let value = node.value.trim();
  if (inTableCell(state)) value = value.replace(/(?<!\\)\|/gu, "\\|");
  let size = 1;
  // Un `$` simple suivi d'un chiffre n'ouvre pas de formule : `$$` dans ce cas.
  if (after !== undefined && /\d/u.test(after)) size = 2;
  // Une suite de `$` de même longueur dans la formule la fermerait trop tôt.
  const runs = new Set((value.match(/\$+/gu) ?? []).map((r) => r.length));
  while (runs.has(size)) size++;
  const dollars = "$".repeat(size);
  return `${dollars}${value}${dollars}`;
};

const mathHandler: Handle = (node: Math, _parent, state) => {
  const data = node.data as MathData | undefined;
  const value = node.value;
  const size = Math.max(data?.fence ?? 2, 2, longestDollarRun(value) + 1);
  const fence = "$".repeat(size);
  const meta = node.meta ? state.safe(node.meta, { before: fence, after: "\n" }) : "";
  return `${fence}${meta}\n${value ? `${value}\n` : ""}${fence}`;
};

const dollarHandler: Handle = (node: DollarNode) => writeDollarNode(node);

const toMarkdownExtension: ToMarkdownExtension = {
  handlers: { inlineMath: inlineMathHandler, math: mathHandler, markliteDollar: dollarHandler },
};

/**
 * Correction 3 (I1) : avant d'écrire, décider quels `$` du texte s'écrivent `\$`,
 * paragraphe par paragraphe (`dollar-text.ts`). Branché sur la règle d'écriture
 * de la racine, enveloppée : Milkdown passe ses règles par
 * `remarkStringifyOptionsCtx`, qui l'emporte sur les extensions.
 */
export function withDollarEscapeRules<O extends Pick<ToMarkdownExtension, "handlers">>(
  options: O,
): O {
  const previous: Handle = options.handlers?.root ?? defaultHandlers.root;
  const root: Handle = (node: Root, parent, state, info) => {
    decideDollarEscapes(node, isValidInlineFormula);
    return previous(node, parent, state, info);
  };
  return { ...options, handlers: { ...options.handlers, root } };
}

/**
 * Greffon remark : syntaxe des formules, corrections 1 et 2 à l'analyse, 3 à
 * l'écriture. Utilisé par `rich.ts` (via `$remark`) et par `richRoundTrip`.
 */
export function remarkMarkliteMath(
  this: Processor,
): (tree: Root, file: { value: unknown }) => void {
  const data = this.data();
  const add = <K extends "micromarkExtensions" | "fromMarkdownExtensions" | "toMarkdownExtensions">(
    key: K,
    value: NonNullable<(typeof data)[K]>[number],
  ): void => {
    const list = (data[key] ??= []) as unknown[];
    list.push(value);
  };
  add("micromarkExtensions", math());
  add("fromMarkdownExtensions", mathFromMarkdown());
  add("toMarkdownExtensions", toMarkdownExtension);
  const reparse: Reparse = (markdown) => this.parse(markdown) as Root;
  return (tree, file) => {
    const source = typeof file.value === "string" ? file.value : "";
    fixInlineMath(tree, source, reparse);
  };
}
