// @vitest-environment jsdom
/**
 * 6.11 / 6.12 : export HTML autonome.
 *
 * - Corpus `tests/fixtures/*.md` et document piégé `tests/fixtures/export/trapped.md` :
 *   la page exportée est exactement `tests/fixtures/export/NOM.html` (le contenu
 *   exact compte). Les polices de KaTeX y sont remplacées par leur nom (elles
 *   pèseraient plusieurs centaines de Ko par fichier) ; leur intégration réelle est
 *   testée à part.
 * - Sécurité du fichier produit (décision 7) : aucun script, aucun gestionnaire
 *   d'événement, aucun `iframe`, aucune ressource distante, adresses nettoyées
 *   après décodage, CSP dans le fichier.
 * - Pertes : comptées d'après le Markdown (`losses`), plus celles du rendu.
 *
 * Régénérer les fichiers de référence (puis relire le diff) :
 *   UPDATE_FIXTURES=1 pnpm vitest run tests/export-html.test.ts
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { htmlFormat, embeddedFont } from "../src/export/html";
import { printFormat } from "../src/export/print";
import { renderHtml, exportCsp } from "../src/export/render";
import { katexCss } from "../src/export/styles";
import type { ExportServices, ExportSource, LossKind } from "../src/export/types";
import type { LoadedImage } from "../src/ipc";

const DIR = join(import.meta.dirname, "fixtures");
const OUT = join(DIR, "export");
const UPDATE = process.env.UPDATE_FIXTURES === "1";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const TRAPPED_SVG = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script></svg>',
);

/** `read_image` simulé : quelques images, des erreurs Rust pour le reste. */
const services: ExportServices = {
  readImage: (_docId, target): Promise<LoadedImage> => {
    if (target === "piege.svg")
      return Promise.resolve({ mime: "image/svg+xml", bytes: TRAPPED_SVG });
    if (target.startsWith("images/") || target.endsWith(".png")) {
      return Promise.resolve({ mime: "image/png", bytes: PNG });
    }
    return Promise.reject(new Error("pas une erreur Rust"));
  },
};

/** Polices remplacées par leur nom (fichiers de référence lisibles). */
const namedFonts = (file: string): Promise<string> =>
  Promise.resolve(`data:font/woff2;base64,${file}`);

const source = (markdown: string, docId: number | null = 1): ExportSource => ({
  markdown,
  name: "notes.md",
  docId,
});

const render = async (markdown: string, docId: number | null = 1) =>
  renderHtml(source(markdown, docId), services, { fonts: namedFonts, fontSrc: "data:" });

const parse = (html: string): Document => new DOMParser().parseFromString(html, "text/html");

/** Vérifications de sécurité communes à toute page exportée. */
function expectSafe(html: string): void {
  const doc = parse(html);
  expect(
    doc.querySelectorAll("script, iframe, frame, object, embed, svg, form, link, base"),
  ).toHaveLength(0);
  const meta = doc.querySelectorAll("meta[http-equiv='Content-Security-Policy']");
  expect(meta).toHaveLength(1);
  expect(meta[0]?.getAttribute("content")).toBe(exportCsp("data:"));
  for (const el of doc.querySelectorAll("*")) {
    for (const attr of el.attributes) {
      expect(attr.name.startsWith("on"), `${el.tagName} ${attr.name}`).toBe(false);
      // `style` : seulement dans le rendu de KaTeX (hauteurs et décalages des formules).
      if (attr.name === "style") {
        expect(el.closest(".katex, .katex-error"), el.outerHTML).not.toBeNull();
      }
      expect(attr.value.toLowerCase()).not.toMatch(/^\s*(?:javascript|vbscript):/u);
    }
  }
  for (const a of doc.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href") ?? "";
    expect(href, href).toMatch(/^(?:https?:|mailto:|#|[^:]*$)/u);
  }
  for (const img of doc.querySelectorAll("img")) {
    expect(img.getAttribute("src") ?? "").toMatch(/^data:image\//u);
  }
  // Aucune ressource distante : ni image (ci-dessus), ni police, ni feuille de style.
  // (Le texte du HTML brut, échappé, peut contenir « src=… » : c'est du texte.)
  const css = [...doc.querySelectorAll("style")].map((st) => st.textContent).join("\n");
  expect(css).not.toMatch(/url\((?!data:)/iu);
  expect(css).not.toMatch(/@import/iu);
  for (const el of doc.querySelectorAll("[src], [href]")) {
    const value = el.getAttribute("src") ?? el.getAttribute("href") ?? "";
    if (el.tagName !== "A") expect(value).toMatch(/^data:/u);
  }
}

const corpus = readdirSync(DIR)
  .filter((f) => f.endsWith(".md") && !f.endsWith(".rich.md") && f !== "README.md")
  .map((f) => ({ name: f, path: join(DIR, f) }))
  .concat([{ name: "trapped.md", path: join(OUT, "trapped.md") }])
  .sort((a, b) => a.name.localeCompare(b.name));

describe.each(corpus)("6.12 : export de $name", ({ name, path }) => {
  it("page exportée identique au fichier de référence, sans rien de dangereux", async () => {
    const { html } = await render(readFileSync(path, "utf8"));
    const golden = join(OUT, name.replace(/\.md$/u, ".html"));
    if (UPDATE) writeFileSync(golden, html);
    expect(html).toBe(readFileSync(golden, "utf8"));
    expectSafe(html);
  }, 30_000);
});

describe("6.12 : sécurité (document piégé)", () => {
  const trapped = readFileSync(join(OUT, "trapped.md"), "utf8");

  it("liens dangereux sans adresse (texte gardé), liens sûrs intacts", async () => {
    const doc = parse((await render(trapped)).html);
    const hrefs = [...doc.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "https://exemple.org/?a=1&b=2",
        "#titre",
        "notes/page.md",
        "mailto:quelquun@exemple.org",
        "https://exemple.org",
      ]),
    );
    for (const text of [
      "direct",
      "majuscules",
      "entité",
      "tabulation",
      "barre oblique",
      "données",
      "vbscript",
      "chevrons",
      "référence",
      "javascript:alert(1)",
    ]) {
      const span = [...doc.querySelectorAll(".ml-unsafe-link")].find((s) => s.textContent === text);
      expect(span, text).toBeDefined();
    }
  });

  it("HTML brut : montré comme du texte, jamais interprété", async () => {
    const doc = parse((await render(trapped)).html);
    const raw = [...doc.querySelectorAll("pre.ml-raw-html")].map((p) => p.textContent);
    expect(raw).toContain('<script>alert("bloc")</script>');
    expect(raw).toContain('<iframe src="https://exemple.org"></iframe>');
    expect(raw).toContain('<img src="x" onerror="alert(1)">');
    expect(doc.body.textContent).toContain('<span onclick="alert(1)">gestionnaire</span>');
    expect(doc.body.textContent).toContain('<script>alert("entités")</script>');
  });

  it("SVG piégé : seulement dans une image data: (aucun script ne s'y exécute)", async () => {
    const doc = parse((await render(trapped)).html);
    const svg = doc.querySelector('img[alt="svg"]');
    expect(svg?.getAttribute("src")).toMatch(/^data:image\/svg\+xml;base64,/u);
    const inline = doc.querySelector('img[alt="données"]');
    expect(inline?.getAttribute("src")).toMatch(/^data:image\/svg\+xml,/u);
    // Image `javascript:` : remplacée par son texte alternatif.
    expect(doc.querySelector('img[alt="javascript"]')).toBeNull();
    expect(doc.body.textContent).toContain("[javascript]");
  });

  it("formules : \\href et \\htmlClass refusés (trust: false), aucune adresse produite", async () => {
    const { html } = await render(trapped);
    expect(html).not.toContain('href="javascript');
    const doc = parse(html);
    expect([...doc.querySelectorAll(".katex a")]).toHaveLength(0);
  });

  it("diagramme : image data:, liens `click` et HTML des étiquettes sans effet", async () => {
    const doc = parse((await render(trapped)).html);
    const figure = doc.querySelector("figure.ml-diagram img");
    expect(figure?.getAttribute("src")).toMatch(/^data:image\/svg\+xml/u);
    const svg = decodeURIComponent((figure?.getAttribute("src") ?? "").split(",")[1] ?? "");
    expect(svg).not.toMatch(/javascript:/u);
    expect(svg).not.toMatch(/<script/u);
  });

  it("pertes du document piégé", () => {
    const losses = htmlFormat.losses(source(trapped));
    // 9 liens écrits + le lien automatique <javascript:alert(1)>.
    expect(losses.get("unsafeLink")).toBe(10);
    expect(losses.get("rawHtml")).toBeGreaterThanOrEqual(5);
    expect(losses.get("unsupportedImage")).toBe(1);
    expect(losses.has("relativeLink")).toBe(false);
    // Le PDF compte aussi les liens relatifs (sans destination dans un PDF).
    // I1 (0.5.0) : modifié. L'ancien PDF par impression s'appelle « Imprimer… »
    // (`printFormat`, Windows) ; le nouveau PDF suit les règles de l'export PMD.
    expect(printFormat.losses(source(trapped)).get("relativeLink")).toBe(1);
  });
});

describe("6.11 : pertes (avertissement avant l'export)", () => {
  const counts = (markdown: string, docId: number | null = 1): Record<string, number> =>
    Object.fromEntries(htmlFormat.losses(source(markdown, docId)));

  it("document sans perte : liste vide", () => {
    expect(
      counts("# Titre\n\n**Gras**, [lien](https://exemple.org), $x$.\n\n![a](a.png)\n"),
    ).toEqual({});
  });

  it("front matter, HTML brut, liens wiki, images distantes", () => {
    expect(
      counts(
        "---\na: 1\n---\n\n<b>x</b> et [[Page]] et [[Autre|texte]]\n\n![d](https://ex.org/a.png) ![p](//ex.org/b.png)\n",
      ),
    ).toEqual({ frontMatter: 1, rawHtml: 2, wikiLinks: 2, remoteImage: 2 });
  });

  it("document jamais enregistré : ses images relatives (pas les absolues)", () => {
    const md = "![a](a.png) ![b](images/b.png) ![c](/tmp/c.png) ![d](file:///C:/d.png)\n";
    expect(counts(md, null)).toEqual({ unsavedImage: 2 });
    expect(counts(md, 1)).toEqual({});
  });

  it("produce : pertes du Markdown + celles du rendu (image illisible, diagramme invalide)", async () => {
    const out = await htmlFormat.produce(
      source(
        "![x](absent.gif) ![y](images/ok.png)\n\n```mermaid\nceci n'est pas un diagramme\n```\n\n<i>x</i>\n",
      ),
      services,
    );
    // R2 (0.3.0) : ExportOutput peut aussi être un refus ; le HTML n'en produit jamais.
    if (out.kind === "refused") throw new Error("refus inattendu");
    const losses = Object.fromEntries(out.losses) as Partial<Record<LossKind, number>>;
    // HTML brut compté par balise (`<i>` et `</i>`).
    expect(losses).toEqual({ rawHtml: 2, unreadableImage: 1, diagramError: 1 });
    expect(out.kind).toBe("file");
    if (out.kind !== "file") return;
    expect(out.format).toBe("html");
    // Diagramme invalide : exporté comme code source.
    expect(parse(out.content).querySelector("pre code.language-mermaid")?.textContent).toBe(
      "ceci n'est pas un diagramme",
    );
  }, 30_000);

  it("une image lue plusieurs fois n'est demandée qu'une fois à Rust", async () => {
    const targets: string[] = [];
    await htmlFormat.produce(source("![a](images/a.png) ![b](images/a.png) ![c](images/c.png)\n"), {
      readImage: (_d, target) => {
        targets.push(target);
        return Promise.resolve({ mime: "image/png", bytes: PNG });
      },
    });
    expect(targets).toEqual(["images/a.png", "images/c.png"]);
  });

  it("document jamais enregistré : Rust n'est jamais appelé pour une image relative", async () => {
    const targets: string[] = [];
    await htmlFormat.produce(source("![a](a.png) ![b](/abs/b.png)\n", null), {
      readImage: (_d, target) => {
        targets.push(target);
        return Promise.resolve({ mime: "image/png", bytes: PNG });
      },
    });
    expect(targets).toEqual(["/abs/b.png"]);
  });
});

describe("6.12 : polices de KaTeX", () => {
  it("intégrées en data: (woff2) dans le fichier exporté", async () => {
    const out = await htmlFormat.produce(source("$x$\n"), services);
    if (out.kind !== "file") throw new Error("fichier attendu");
    const faces = out.content.match(/@font-face\{[^}]*\}/gu) ?? [];
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces)
      expect(face).toMatch(/src:url\(data:font\/woff2;base64,[A-Za-z0-9+/=]+\) format\("woff2"\)/u);
    expect(await embeddedFont("KaTeX_Main-Regular")).toMatch(/^data:font\/woff2;base64,/u);
  });

  it("seules les familles utilisées par les formules sont intégrées", async () => {
    const families = async (markdown: string): Promise<string[]> => {
      const { html } = await render(markdown);
      const faces = html.matchAll(/@font-face\{[^}]*font-family:(KaTeX_[A-Za-z0-9]+)/gu);
      return [...new Set([...faces].map((m) => m[1] ?? ""))].sort();
    };
    expect(await families("Rien de mathématique.\n")).toEqual([]);
    const simple = await families("$x + 1$\n");
    expect(simple).toContain("KaTeX_Main");
    expect(simple).toContain("KaTeX_Math");
    expect(simple).not.toContain("KaTeX_Fraktur");
    expect(simple).not.toContain("KaTeX_AMS");
    expect(await families("$\\mathbb{R}$ et $\\mathfrak{g}$\n")).toEqual(
      expect.arrayContaining(["KaTeX_AMS", "KaTeX_Fraktur"]),
    );
  });

  it("katexCss : approximation large (une règle compte si toutes ses classes sont présentes)", async () => {
    const css = await katexCss(new Set(["katex"]), namedFonts);
    expect(css).toContain("font-family:KaTeX_Main;");
    expect(css).not.toContain("font-family:KaTeX_Size4;");
  });
});

describe("6.12 : page exportée", () => {
  it("titre de la page : nom du document sans extension ; thème clair ; feuille d'impression", async () => {
    const { html } = await renderHtml(
      { markdown: "Texte\n", name: "Compte <rendu>.md", docId: 1 },
      services,
      { fonts: namedFonts, fontSrc: "data:" },
    );
    expect(html).toContain("<title>Compte &lt;rendu&gt;</title>");
    expect(html).toContain("color-scheme: light");
    expect(html).toMatch(/@media print \{[\s\S]*break-inside: avoid/u);
    expect(html.startsWith("<!DOCTYPE html>\n")).toBe(true);
  });

  // I1 (0.5.0) : modifié, même raison (« Imprimer… », `printFormat`).
  it("PDF : même rendu, polices servies par l'application (CSP font-src 'self')", async () => {
    const out = await printFormat.produce(source("$x$\n"), services);
    expect(out.kind).toBe("print");
    if (out.kind !== "print") return;
    expect(out.html).toContain(exportCsp("'self'"));
    expect(out.html).not.toContain("data:font/");
  });
});
