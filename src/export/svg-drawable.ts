/**
 * P1 (0.5.0, décision D6) : une image SVG que `pmd-layout` sait dessiner dans un PDF.
 *
 * `pmd-layout` (`crates/pmd-layout/src/drawing.rs` au commit d2d8b89, celui de
 * l'application) ne dessine qu'une partie de SVG : les formes `rect`, `circle`,
 * `ellipse`, `line`, `polyline`, `polygon` et `path`, dans des groupes `g`, en couleurs
 * unies (`#rgb`, `#rrggbb`, `rgb(...)`, 20 noms de couleur, `currentColor`), avec traits,
 * opacités et transformations. Tout le reste fait échouer le PDF : texte, image,
 * `use`, `style`, `foreignObject`, SVG imbriqué, dégradés et motifs (`url(...)`),
 * `clip-path`, `mask`, `filter`, marqueurs, unités autres que px, pt, in, mm, cm et %,
 * opacité d'un groupe, et tout attribut illisible. `title`, `desc`, `metadata` et `defs`
 * sont passés sans être lus ; un élément `display: none` n'est pas dessiné.
 *
 * Ce module refait le même parcours, dans le même ordre, sans rien dessiner : il dit
 * seulement si `drawing::read` réussirait. Avant la 0.5.0, l'export PMD gardait une
 * telle image : `pmd check` acceptait le fichier, `pmd pdf` le refusait. Les verdicts
 * sont comparés à ceux de l'outil `pmd` par `tests/pmd-svg-drawable.test.ts`. À relire
 * à chaque changement du commit de `pmd-rs` (ARCHITECTURE.md, « Format PMD »).
 *
 * Seul écart volontaire : une forme dont le contour est vide (largeur nulle...) avec
 * une opacité, un remplissage et un trait est refusée ici et acceptée par
 * `pmd-layout` (qui ne la dessine pas) ; dans ce sens, l'image est seulement perdue.
 */

/** Un élément lu (nom, attributs dans l'ordre, enfants). */
interface Element {
  readonly name: string;
  readonly attrs: readonly (readonly [string, string])[];
  readonly children: Element[];
}

/** Refus : l'image n'est pas dessinée. */
class Refused extends Error {}
const refuse = (): never => {
  throw new Refused();
};

/** Blancs ASCII (`is_ascii_whitespace` de Rust). */
const ASCII_SPACE = new Set([" ", "\t", "\n", "\f", "\r"]);
const isDigit = (ch: string | undefined): boolean => ch !== undefined && ch >= "0" && ch <= "9";

function attr(element: Element, name: string): string | undefined {
  return element.attrs.find(([key]) => key === name)?.[1].trim();
}

/** Les éléments d'un document XML (`tree` de drawing.rs) ; `null` s'il est mal formé. */
function tree(text: string): Element | null {
  const open: { name: string; attrs: [string, string][]; children: Element[] }[] = [];
  let root: Element | null = null;
  let rest = text;
  for (;;) {
    const start = rest.indexOf("<");
    if (start < 0) break;
    rest = rest.slice(start);
    const skipped = (
      [
        ["<!--", "-->"],
        ["<![CDATA[", "]]>"],
        ["<?", "?>"],
      ] as const
    ).find(([from]) => rest.startsWith(from));
    if (skipped) {
      const inside = rest.slice(skipped[0].length);
      const end = inside.indexOf(skipped[1]);
      if (end < 0) return null;
      rest = inside.slice(end + skipped[1].length);
      continue;
    }
    if (rest.startsWith("<!")) {
      // Une déclaration qui a ses propres définitions n'est pas lue.
      const declaration = rest.slice(2);
      const end = declaration.indexOf(">");
      if (end < 0 || declaration.slice(0, end).includes("[")) return null;
      rest = declaration.slice(end + 1);
      continue;
    }
    let done: Element | null = null;
    if (rest.startsWith("</")) {
      const closing = rest.slice(2);
      const end = closing.indexOf(">");
      if (end < 0) return null;
      const element = open.pop();
      if (element?.name !== closing.slice(0, end).trimEnd()) return null;
      done = element;
      rest = closing.slice(end + 1);
    } else {
      const tag = rest.slice(1);
      const end = tag.search(/[\s/>]/u);
      if (end < 0) return null;
      const name = tag.slice(0, end);
      let at = tag.slice(end);
      const attrs: [string, string][] = [];
      let empty: boolean;
      for (;;) {
        at = at.trimStart();
        if (at.startsWith("/>")) {
          at = at.slice(2);
          empty = true;
          break;
        }
        if (at.startsWith(">")) {
          at = at.slice(1);
          empty = false;
          break;
        }
        const equals = at.indexOf("=");
        if (equals < 0) return null;
        const key = at.slice(0, equals).trimEnd();
        const value = at.slice(equals + 1).trimStart();
        const quote = value[0];
        if (quote !== '"' && quote !== "'") return null;
        const close = value.indexOf(quote, 1);
        if (close < 0) return null;
        if (key === "" || /[\s<>/"']/u.test(key)) return null;
        attrs.push([key, value.slice(1, close)]);
        at = value.slice(close + 1);
      }
      if (name === "" || open.length >= 64 || (open.length === 0 && root !== null)) return null;
      const element = { name, attrs, children: [] };
      if (empty) done = element;
      else open.push(element);
      rest = at;
    }
    if (done !== null) {
      const parent = open[open.length - 1];
      if (parent) parent.children.push(done);
      else root = done;
    }
  }
  return open.length === 0 ? root : null;
}

/** Lecture des nombres d'un attribut (`Numbers` de drawing.rs). */
class Numbers {
  constructor(public rest: string) {}

  /** Passe les blancs et les virgules ; dit s'il reste quelque chose. */
  more(): boolean {
    let at = 0;
    while (at < this.rest.length && (ASCII_SPACE.has(this.rest[at] ?? "") || this.rest[at] === ","))
      at += 1;
    this.rest = this.rest.slice(at);
    return this.rest.length > 0;
  }

  number(): number | null {
    this.more();
    const s = this.rest;
    const digits = (from: number): number => {
      let at = from;
      while (isDigit(s[at])) at += 1;
      return at;
    };
    const start = s.startsWith("+") || s.startsWith("-") ? 1 : 0;
    let end = digits(start);
    const whole = end - start;
    if (s[end] === ".") {
      end = digits(end + 1);
      if (whole === 0 && end === start + 1) return null;
    } else if (whole === 0) return null;
    if (s[end] === "e" || s[end] === "E") {
      const sign = s[end + 1] === "+" || s[end + 1] === "-" ? 1 : 0;
      const exponent = digits(end + 1 + sign);
      // Pas un exposant : l'unité `em`, par exemple.
      if (exponent > end + 1 + sign) end = exponent;
    }
    const value = Number(s.slice(0, end));
    if (Number.isNaN(value)) return null;
    this.rest = s.slice(end);
    return Math.abs(value) <= 1e9 ? value : null;
  }

  /** Un des deux drapeaux d'un arc, qui peut être collé à la suite. */
  flag(): boolean | null {
    this.more();
    const first = this.rest[0];
    if (first !== "0" && first !== "1") return null;
    this.rest = this.rest.slice(1);
    return first === "1";
  }

  letter(): string | null {
    const first = this.rest[0];
    if (first === undefined || !/^[A-Za-z]$/u.test(first)) return null;
    this.rest = this.rest.slice(1);
    return first;
  }

  /** Tous les nombres restants ; `null` s'il y a autre chose. */
  all(): number[] | null {
    const numbers: number[] = [];
    while (this.more()) {
      const n = this.number();
      if (n === null) return null;
      numbers.push(n);
    }
    return numbers;
  }
}

/** Une longueur (`length`) ; `whole` : ce dont un pourcentage est la part. */
function length(text: string, whole: boolean): number {
  const numbers = new Numbers(text);
  const value = numbers.number();
  if (value === null) return refuse();
  const scale: Record<string, number> = {
    "": 1,
    px: 1,
    pt: 4 / 3,
    in: 96,
    mm: 96 / 25.4,
    cm: 96 / 2.54,
  };
  if (numbers.rest === "%" && whole) return value;
  const unit = scale[numbers.rest];
  return unit === undefined ? refuse() : value * unit;
}

const NAMED = new Set([
  "black",
  "white",
  "red",
  "green",
  "blue",
  "yellow",
  "cyan",
  "aqua",
  "magenta",
  "fuchsia",
  "gray",
  "grey",
  "silver",
  "maroon",
  "olive",
  "lime",
  "navy",
  "purple",
  "teal",
  "orange",
]);

function color(text: string): void {
  if (text.startsWith("#")) {
    if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/u.test(text)) refuse();
    return;
  }
  if (text.startsWith("rgb(") && text.endsWith(")") && text.length >= 5) {
    const parts = new Numbers(text.slice(4, -1));
    for (let i = 0; i < 3; i += 1) {
      if (parts.number() === null) refuse();
      if (parts.rest.startsWith("%")) parts.rest = parts.rest.slice(1);
    }
    if (parts.more()) refuse();
    return;
  }
  if (!NAMED.has(text.toLowerCase())) refuse();
}

/** Une part de 0 à 1, éventuellement en pourcentage (`share`). */
function share(text: string): number {
  const numbers = new Numbers(text);
  const value = numbers.number();
  if (value === null || (numbers.rest !== "" && numbers.rest !== "%")) return refuse();
  return Math.min(1, Math.max(0, numbers.rest === "%" ? value / 100 : value));
}

/** Propriétés qui changent ce qu'on voit et que `pmd-layout` ne lit pas. */
const REFUSED = new Set([
  "clip-path",
  "mask",
  "filter",
  "marker",
  "marker-start",
  "marker-mid",
  "marker-end",
  "paint-order",
  "vector-effect",
  "mix-blend-mode",
  "isolation",
  "transform-origin",
  "transform-box",
]);

/** Ce qui compte de la peinture pour savoir si une forme est dessinée. */
interface Paint {
  fill: boolean;
  stroke: boolean;
  strokeWidth: number;
  fillOpacity: number;
  strokeOpacity: number;
  hidden: boolean;
}

/** `fill` ou `stroke` : y a-t-il une couleur ? */
function painted(value: string): boolean {
  if (value === "none" || value === "transparent") return false;
  if (value === "currentColor" || value === "currentcolor") return true;
  if (value.startsWith("url(")) return refuse(); // dégradé ou motif
  color(value);
  return true;
}

function setPaint(paint: Paint, name: string, value: string): void {
  if (value === "inherit") return;
  const keyword = (options: readonly string[]): number => {
    const found = options.indexOf(value);
    return found < 0 ? refuse() : found;
  };
  switch (name) {
    case "fill":
      paint.fill = painted(value);
      break;
    case "stroke":
      paint.stroke = painted(value);
      break;
    case "color":
      color(value);
      break;
    case "stroke-width":
      paint.strokeWidth = length(value, false);
      break;
    case "fill-opacity":
      paint.fillOpacity = share(value);
      break;
    case "stroke-opacity":
      paint.strokeOpacity = share(value);
      break;
    case "fill-rule":
      keyword(["nonzero", "evenodd"]);
      break;
    case "stroke-linecap":
      keyword(["butt", "round", "square"]);
      break;
    case "stroke-linejoin":
      keyword(["miter", "round", "bevel"]);
      break;
    case "stroke-miterlimit":
    case "stroke-dashoffset":
      length(value, false);
      break;
    case "stroke-dasharray": {
      if (value === "none") break;
      const dashes = new Numbers(value).all();
      if (dashes === null || dashes.some((d) => d < 0)) refuse();
      break;
    }
    case "visibility":
      paint.hidden = keyword(["visible", "hidden", "collapse"]) !== 0;
      break;
    default:
      if (REFUSED.has(name) && value !== "none" && value !== "normal") refuse();
  }
}

/** Les transformations d'un attribut `transform` (`transforms`). */
function transforms(text: string): void {
  const trim = (s: string): string => s.replace(/^[ ,\t\n\r]+/u, "");
  let rest = trim(text);
  const counts: Record<string, readonly number[]> = {
    matrix: [6],
    translate: [1, 2],
    scale: [1, 2],
    rotate: [1, 3],
    skewX: [1],
    skewY: [1],
  };
  while (rest !== "") {
    const open = rest.indexOf("(");
    if (open < 0) refuse();
    const close = rest.indexOf(")", open + 1);
    if (close < 0) refuse();
    const numbers = new Numbers(rest.slice(open + 1, close)).all();
    const allowed = counts[rest.slice(0, open).trim()];
    if (numbers === null || !allowed?.includes(numbers.length)) refuse();
    rest = trim(rest.slice(close + 1));
  }
}

/** Le contour d'un attribut `d` est-il lisible (`Outline::path`) ? */
function pathReadable(data: string): boolean {
  const numbers = new Numbers(data);
  const pair = (): boolean => numbers.number() !== null && numbers.number() !== null;
  let first = true;
  while (numbers.more()) {
    const letter = numbers.letter();
    if (letter === null) return false;
    const command = letter.toUpperCase();
    if (first && command !== "M") return false;
    first = false;
    if (command === "Z") continue;
    for (;;) {
      switch (command) {
        case "M":
        case "L":
        case "T":
          if (!pair()) return false;
          break;
        case "H":
        case "V":
          if (numbers.number() === null) return false;
          break;
        case "C":
          if (!pair() || !pair() || !pair()) return false;
          break;
        case "S":
        case "Q":
          if (!pair() || !pair()) return false;
          break;
        case "A":
          if (numbers.number() === null || numbers.number() === null || numbers.number() === null)
            return false;
          if (numbers.flag() === null || numbers.flag() === null || !pair()) return false;
          break;
        default:
          return false;
      }
      const next = numbers.more() ? numbers.rest[0] : undefined;
      if (next === undefined || !(isDigit(next) || "+-.".includes(next))) break;
    }
  }
  return true;
}

/** Parcourt un élément comme `Writer::element` ; lève `Refused` sinon. */
function element(node: Element, inherited: Paint, root: boolean): void {
  const name = node.name;
  if (name === "title" || name === "desc" || name === "metadata" || name === "defs") return;
  const paint = { ...inherited };
  let opacity = 1;
  let shown = true;
  const declared = (attr(node, "style") ?? "")
    .split(";")
    .map((part) => {
      const colon = part.indexOf(":");
      return colon < 0 ? null : ([part.slice(0, colon), part.slice(colon + 1)] as const);
    })
    .filter((pair) => pair !== null);
  // Ce que dit l'attribut `style` vient en dernier : il l'emporte.
  for (const [rawKey, rawValue] of [...node.attrs, ...declared]) {
    const key = rawKey.trim();
    const value = rawValue.trim();
    if (key === "opacity") opacity = share(value);
    else if (key === "display") shown = value !== "none";
    else setPaint(paint, key, value);
  }
  if (!shown) return;
  const transform = attr(node, "transform");
  if (transform !== undefined) transforms(transform);

  if (name === "g" || (name === "svg" && root)) {
    if (opacity !== 1) refuse(); // opacité d'un groupe
    for (const child of node.children) element(child, paint, false);
    return;
  }
  const get = (key: string, whole: boolean): number => {
    const value = attr(node, key);
    return value === undefined ? 0 : length(value, whole);
  };
  let drawn = true; // le contour a-t-il quelque chose (voir l'écart en tête du module)
  switch (name) {
    case "rect": {
      get("x", true);
      get("y", true);
      const w = get("width", true);
      const h = get("height", true);
      get("rx", true);
      get("ry", true);
      drawn = w > 0 && h > 0;
      break;
    }
    case "circle":
    case "ellipse": {
      get("cx", true);
      get("cy", true);
      const rx = name === "circle" ? get("r", false) : get("rx", true);
      const ry = name === "circle" ? get("r", false) : get("ry", true);
      drawn = rx > 0 && ry > 0;
      break;
    }
    case "line":
      paint.fill = false;
      get("x1", true);
      get("y1", true);
      get("x2", true);
      get("y2", true);
      break;
    case "polyline":
    case "polygon": {
      const points = new Numbers(attr(node, "points") ?? "").all();
      if (points === null || points.length % 2 !== 0) refuse();
      break;
    }
    case "path":
      if (!pathReadable(attr(node, "d") ?? "")) refuse();
      break;
    default:
      refuse(); // élément non lu : texte, image, use, style...
  }
  const fill = paint.fill && paint.fillOpacity * opacity > 0;
  const stroke = paint.stroke && paint.strokeWidth > 0 && paint.strokeOpacity * opacity > 0;
  if (!drawn || paint.hidden || (!fill && !stroke)) return;
  if (opacity !== 1 && fill && stroke) refuse(); // opacité d'une forme remplie et tracée
}

/** Les octets d'une image SVG seraient-ils dessinés par `pmd-layout` ? */
export function svgDrawable(bytes: Uint8Array): boolean {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  const root = tree(text);
  if (root?.name !== "svg") return false;
  try {
    const view = attr(root, "viewBox");
    if (view !== undefined) {
      const box = new Numbers(view).all();
      if (box?.length !== 4 || !((box[2] ?? 0) > 0) || !((box[3] ?? 0) > 0)) return false;
    } else {
      const side = (key: string): number => {
        const value = attr(root, key);
        return value === undefined ? refuse() : Math.max(0, length(value, false));
      };
      if (!(side("width") > 0) || !(side("height") > 0)) return false;
    }
    const ratio = attr(root, "preserveAspectRatio");
    if (ratio !== undefined && !["xMidYMid", "xMidYMid meet", "none"].includes(ratio)) return false;
    element(
      root,
      {
        fill: true,
        stroke: false,
        strokeWidth: 1,
        fillOpacity: 1,
        strokeOpacity: 1,
        hidden: false,
      },
      true,
    );
    return true;
  } catch (error) {
    if (error instanceof Refused) return false;
    throw error;
  }
}
