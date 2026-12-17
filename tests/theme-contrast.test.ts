/**
 * 4.12 : contraste WCAG AA des deux thèmes, calculé à partir des variables CSS de
 * `styles/main.css` (et non de valeurs recopiées) : changer une couleur sans
 * respecter le contraste fait échouer ce test.
 *
 * Seuils : 4,5:1 pour le texte (WCAG 1.4.3), 3:1 pour les éléments d'interface
 * (contour de focus, onglet actif, WCAG 1.4.11) et pour les boutons désactivés
 * (demandé par la revue, WCAG les exempte). Les couleurs semi-transparentes sont
 * composées sur le fond où elles s'affichent.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WINDOW_BACKGROUND } from "../src/ui/theme";

const css = readFileSync(join(import.meta.dirname, "..", "src", "styles", "main.css"), "utf8");

type Rgb = readonly [number, number, number];
type Rgba = readonly [number, number, number, number];

/** Contenu (entre accolades) du premier bloc qui suit `selector`. */
function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`bloc introuvable : ${selector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}

function variables(body: string): Map<string, string> {
  const vars = new Map<string, string>();
  for (const match of body.matchAll(/(--ml-[a-z-]+):\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) vars.set(name, value.trim());
  }
  return vars;
}

function parseColor(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex?.[1] !== undefined) {
    const n = Number.parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (rgba) {
    const [, r, g, b, a] = rgba.map(Number);
    if (r !== undefined && g !== undefined && b !== undefined && a !== undefined) {
      return [r, g, b, a];
    }
  }
  throw new Error(`couleur non reconnue : ${value}`);
}

/** Couleur semi-transparente posée sur un fond opaque. */
function over(color: Rgba, background: Rgb): Rgb {
  const [r, g, b, a] = color;
  return [
    Math.round(a * r + (1 - a) * background[0]),
    Math.round(a * g + (1 - a) * background[1]),
    Math.round(a * b + (1 - a) * background[2]),
  ];
}

function luminance([r, g, b]: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const LIGHT = variables(block(":root"));
const DARK = variables(block(':root[data-theme="dark"]'));
const DARK_MEDIA = variables(block(":root:not([data-theme])"));

/** Résout une variable du thème en couleur opaque (fond de la page par défaut). */
function resolver(theme: Map<string, string>) {
  const raw = (name: string): Rgba => {
    const value = theme.get(`--ml-${name}`);
    if (value === undefined) throw new Error(`variable absente : --ml-${name}`);
    return parseColor(value);
  };
  const bg = over(raw("bg"), [255, 255, 255]);
  const color = (name: string, base: Rgb = bg): Rgb => over(raw(name), base);
  return { bg, color };
}

interface Pair {
  readonly fg: string;
  readonly bg: string;
  /** Fond sous `bg` quand celui-ci est semi-transparent (défaut : la page). */
  readonly under?: string;
  readonly min: number;
}

const TEXT = 4.5;
const UI = 3;

const PAIRS: readonly Pair[] = [
  // Texte principal sur chaque fond où il s'affiche.
  { fg: "fg", bg: "bg", min: TEXT },
  { fg: "fg", bg: "toolbar-bg", min: TEXT },
  { fg: "fg", bg: "hover", min: TEXT },
  { fg: "fg", bg: "active-line", min: TEXT },
  { fg: "fg", bg: "btn-active-bg", min: TEXT },
  // Sélection et surlignage de recherche (texte lisible dessous).
  { fg: "fg", bg: "selection", min: TEXT },
  { fg: "fg", bg: "search-match", min: TEXT },
  { fg: "fg", bg: "search-current", min: TEXT },
  { fg: "fg", bg: "search-match", under: "active-line", min: TEXT },
  { fg: "fg", bg: "search-current", under: "active-line", min: TEXT },
  // Texte secondaire (barre d'état, aides, compteur de recherche).
  { fg: "muted", bg: "bg", min: TEXT },
  { fg: "muted", bg: "toolbar-bg", min: TEXT },
  { fg: "muted", bg: "hover", min: TEXT },
  { fg: "muted", bg: "active-line", min: TEXT },
  // Liens, code, syntaxe Markdown du mode brut.
  { fg: "link", bg: "bg", min: TEXT },
  { fg: "link", bg: "active-line", min: TEXT },
  { fg: "code", bg: "bg", min: TEXT },
  { fg: "code", bg: "hover", min: TEXT },
  { fg: "code", bg: "active-line", min: TEXT },
  { fg: "markup", bg: "bg", min: TEXT },
  { fg: "markup", bg: "active-line", min: TEXT },
  // Coloration des blocs de code du mode formaté (5.1), sur leur fond.
  ...[
    "keyword",
    "string",
    "comment",
    "number",
    "title",
    "type",
    "attr",
    "deletion",
    "addition",
  ].map((token): Pair => ({ fg: `hl-${token}`, bg: "toolbar-bg", min: TEXT })),
  // Erreurs.
  { fg: "danger-fg", bg: "danger-bg", min: TEXT },
  { fg: "danger-fg", bg: "bg", min: TEXT },
  { fg: "danger-fg", bg: "toolbar-bg", min: TEXT },
  // Boutons désactivés.
  { fg: "disabled", bg: "toolbar-bg", min: UI },
  { fg: "disabled", bg: "bg", min: UI },
  // Contour de focus, indicateur d'onglet actif.
  { fg: "accent", bg: "bg", min: UI },
  { fg: "accent", bg: "toolbar-bg", min: UI },
];

describe.each([
  ["clair", LIGHT],
  ["sombre", DARK],
])("4.12 : contraste WCAG AA, thème %s", (_name, theme) => {
  const { bg, color } = resolver(theme);

  it.each(PAIRS.map((p) => [`${p.fg} / ${p.bg}${p.under ? ` sur ${p.under}` : ""}`, p] as const))(
    "%s",
    (_label, pair) => {
      const base = pair.under !== undefined ? color(pair.under) : bg;
      const ratio = contrast(color(pair.fg), color(pair.bg, base));
      expect(ratio, `${pair.fg} sur ${pair.bg} : ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(
        pair.min,
      );
    },
  );

  it("le résultat courant se distingue des autres résultats", () => {
    // Critère propre à MarkLite (pas de seuil WCAG pour deux surlignages) :
    // au moins 1,25:1 entre les deux fonds.
    expect(contrast(color("search-current"), color("search-match"))).toBeGreaterThanOrEqual(1.25);
  });

  it("le désactivé se distingue du texte normal", () => {
    expect(contrast(color("disabled"), color("fg"))).toBeGreaterThanOrEqual(UI);
  });
});

describe("4.12 : cohérence des thèmes", () => {
  it("les deux blocs sombres (choix manuel et système) sont identiques", () => {
    expect(DARK_MEDIA).toEqual(DARK);
  });

  it("chaque couleur du thème clair existe dans le thème sombre", () => {
    const colorNames = [...LIGHT.keys()].filter(
      (n) => !n.startsWith("--ml-font") && n !== "--ml-editor-size",
    );
    for (const name of colorNames) expect(DARK.has(name), name).toBe(true);
  });

  it("le fond natif de la fenêtre est celui de la page (pas d'éclair au démarrage)", () => {
    expect(LIGHT.get("--ml-bg")).toBe(WINDOW_BACKGROUND.light);
    expect(DARK.get("--ml-bg")).toBe(WINDOW_BACKGROUND.dark);
  });

  it("aucune transparence (`opacity`) sur du texte : le contraste ne serait plus vérifiable", () => {
    expect(css).not.toMatch(/\bopacity\s*:/);
  });
});

describe("5.1 / 5.2 : couleurs de la coloration et des formules", () => {
  const rich = readFileSync(join(import.meta.dirname, "..", "src", "editor", "rich.css"), "utf8");
  const katexCss = readFileSync(
    join(import.meta.dirname, "..", "node_modules", "katex", "dist", "katex.min.css"),
    "utf8",
  );

  it("les classes de coloration n'utilisent que des variables du thème", () => {
    const section = rich.slice(rich.indexOf("Coloration des blocs de code (5.1)"));
    const colors = [...section.matchAll(/color:\s*([^;]+);/g)].map((m) => m[1]);
    expect(colors.length).toBeGreaterThan(0);
    for (const value of colors) expect(value).toMatch(/^var\(--ml-/);
  });

  it("KaTeX dessine dans la couleur du texte (currentColor seulement)", () => {
    const fixed = [...katexCss.matchAll(/(?<![-\w])color:\s*([^;}]+)/g)].map((m) => m[1]);
    for (const value of fixed) expect(value).toBe("currentColor");
    expect(rich).toMatch(/\.ml-rich \.ml-math \{\s*color: var\(--ml-fg\);/);
  });
});
