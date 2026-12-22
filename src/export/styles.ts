/**
 * 6.12 / 6.13 : feuilles de style de la page exportée. Thème clair (un document
 * partagé, lisible à l'impression), couleurs écrites en clair (aucune variable du
 * thème de l'application), polices du système.
 */
import type { FontSource } from "./render";

/** Couleurs de la coloration du code : celles du thème clair (`main.css`, 5.1). */
const HL = {
  keyword: "#cf222e",
  string: "#0a3069",
  comment: "#59636e",
  number: "#0550ae",
  title: "#8250df",
  type: "#953800",
  attr: "#0550ae",
  deletion: "#82071e",
  addition: "#116329",
} as const;

export const EXPORT_CSS = `:root { color-scheme: light; }
html { background: #ffffff; }
body {
  margin: 0;
  color: #1f2328;
  background: #ffffff;
  font: 16px/1.6 system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif;
}
.ml-export { max-width: 52rem; margin: 0 auto; padding: 2rem 1.5rem 4rem; overflow-wrap: break-word; }
h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.6em 0 0.6em; }
h1 { font-size: 2em; border-bottom: 1px solid #d0d7de; padding-bottom: 0.3em; }
h2 { font-size: 1.5em; border-bottom: 1px solid #d0d7de; padding-bottom: 0.3em; }
h3 { font-size: 1.25em; }
h4 { font-size: 1em; }
h5 { font-size: 0.875em; }
h6 { font-size: 0.85em; color: #59636e; }
p, ul, ol, blockquote, pre, table, figure { margin: 0 0 1em; }
a { color: #0969da; }
code, pre { font-family: ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace; font-size: 0.9em; }
:not(pre) > code { background: #f6f8fa; border-radius: 4px; padding: 0.1em 0.35em; color: #9a3412; }
pre { background: #f6f8fa; border: 1px solid #d0d7de; border-radius: 6px; padding: 0.8em 1em; overflow-x: auto; line-height: 1.45; }
blockquote { margin-left: 0; padding: 0 1em; color: #59636e; border-left: 4px solid #d0d7de; }
hr { border: none; border-top: 2px solid #d0d7de; margin: 2em 0; }
img { max-width: 100%; height: auto; }
table { border-collapse: collapse; display: block; max-width: 100%; overflow-x: auto; }
th, td { border: 1px solid #d0d7de; padding: 0.35em 0.8em; }
th { background: #f6f8fa; }
td[align="center"], th[align="center"] { text-align: center; }
td[align="right"], th[align="right"] { text-align: right; }
li > input[type="checkbox"] { margin: 0 0.4em 0 -1.3em; vertical-align: middle; }
li:has(> input[type="checkbox"]) { list-style: none; }
.ml-diagram { text-align: center; }
.ml-math-block { overflow-x: auto; overflow-y: hidden; }
.ml-missing-image { color: #59636e; font-style: italic; }
.ml-raw-html, .ml-front-matter { color: #59636e; }
.ml-math-error { color: #b31d28; }
.footnotes { font-size: 0.9em; color: #424a53; border-top: 1px solid #d0d7de; margin-top: 3em; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
pre .hljs-keyword, pre .hljs-selector-tag, pre .hljs-name, pre .hljs-doctag { color: ${HL.keyword}; }
pre .hljs-string, pre .hljs-regexp, pre .hljs-char, pre .hljs-link { color: ${HL.string}; }
pre .hljs-comment, pre .hljs-quote, pre .hljs-meta { color: ${HL.comment}; }
pre .hljs-comment, pre .hljs-quote, pre .hljs-emphasis { font-style: italic; }
pre .hljs-number, pre .hljs-literal { color: ${HL.number}; }
pre .hljs-title, pre .hljs-section { color: ${HL.title}; }
pre .hljs-type, pre .hljs-built_in, pre .hljs-title.class_ { color: ${HL.type}; }
pre .hljs-attr, pre .hljs-attribute, pre .hljs-variable, pre .hljs-template-variable,
pre .hljs-property, pre .hljs-params, pre .hljs-symbol, pre .hljs-bullet,
pre .hljs-selector-class, pre .hljs-selector-id, pre .hljs-selector-attr,
pre .hljs-selector-pseudo { color: ${HL.attr}; }
pre .hljs-deletion { color: ${HL.deletion}; }
pre .hljs-addition { color: ${HL.addition}; }
pre .hljs-strong { font-weight: 600; }`;

/**
 * 6.13 : impression (et PDF). Marges de page ; sauts de page évités DANS les blocs
 * de code, tableaux, formules, diagrammes et citations (un bloc plus haut qu'une
 * page est quand même coupé par le moteur) ; pas de saut juste après un titre ; code
 * replié à la ligne (rien de coupé à droite) ; couleurs gardées.
 */
export const PRINT_CSS = `@page { margin: 18mm 16mm; }
@media print {
  html, body { background: #ffffff; }
  body { font-size: 11pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .ml-export { max-width: none; padding: 0; }
  pre, table, figure, blockquote, .ml-math-block, .katex-display, img, tr { break-inside: avoid; page-break-inside: avoid; }
  h1, h2, h3, h4, h5, h6 { break-after: avoid; page-break-after: avoid; }
  pre { white-space: pre-wrap; overflow: visible; }
  table { display: table; overflow: visible; }
  .ml-math-block { overflow: visible; }
  a { color: inherit; text-decoration: underline; }
}`;

/** Règle `@font-face` de KaTeX, avec son fichier woff2 (sans extension). */
interface FontFace {
  readonly family: string;
  readonly style: string;
  readonly weight: string;
  readonly file: string;
}

/**
 * Feuille de style de KaTeX pour les formules présentes : règles d'origine, et
 * `@font-face` des seules familles utilisées (une règle s'applique si toutes ses
 * classes sont présentes dans les formules rendues ; approximation large : une
 * police en trop, jamais une en moins), en woff2 seulement.
 */
export async function katexCss(used: ReadonlySet<string>, fonts: FontSource): Promise<string> {
  const { default: css } = await import("katex/dist/katex.min.css?raw");
  const faces: FontFace[] = [];
  const rules = css.replace(/@font-face\{([^}]*)\}/gu, (_all, body: string) => {
    const family = /font-family:([^;}]+)/u.exec(body)?.[1]?.trim();
    const style = /font-style:([^;}]+)/u.exec(body)?.[1]?.trim() ?? "normal";
    const weight = /font-weight:([^;}]+)/u.exec(body)?.[1]?.trim() ?? "400";
    const file = /url\(fonts\/([A-Za-z0-9_-]+)\.woff2\)/u.exec(body)?.[1];
    if (family && file) faces.push({ family, style, weight, file });
    return "";
  });
  const families = new Set<string>();
  for (const match of rules.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
    const [, selectors = "", declarations = ""] = match;
    const named = declarations.match(/KaTeX_[A-Za-z0-9]+/gu);
    if (!named) continue;
    const applies = selectors.split(",").some((selector) => {
      const classes = [...selector.matchAll(/\.([A-Za-z0-9_-]+)/gu)].map((m) => m[1] ?? "");
      return classes.length > 0 && classes.every((name) => used.has(name));
    });
    if (applies) for (const family of named) families.add(family);
  }
  const kept = faces.filter((face) => families.has(face.family));
  const declared = await Promise.all(
    kept.map(
      async (face) =>
        `@font-face{font-display:block;font-family:${face.family};font-style:${face.style};` +
        `font-weight:${face.weight};src:url(${await fonts(face.file)}) format("woff2")}`,
    ),
  );
  return `${declared.join("\n")}\n${rules}\n`;
}
