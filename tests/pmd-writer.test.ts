// P3 (0.3.0) : écrivain PMD, un test par ligne du tableau de la section 2 de
// docs/PMD-ETUDE.md (traduction exacte ou perte annoncée), plus le refus des
// caractères sans glyphe et les règles du conteneur (SPEC.md 1 et 2).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  escapeCodeLines,
  frontMatterMeta,
  isPmdDate,
  missingGlyphsMessage,
  PMD_MAX_DEPTH,
  pmdRefusalMessage,
  pmdLosses,
  producePmd,
  slugger,
  asciiId,
  styleSection,
  alternateRowClasses,
  PMD_BLOCK_STYLE,
  PDF_PAGE,
  PMD_EXPORT_PAGE,
  svgHasSize,
  type PmdServices,
} from "../src/export/pmd-writer";
import { loadPmdFace } from "../src/export/pmd-fonts";
import { inflateSync } from "node:zlib";
import { pmdTool } from "./helpers/pmd";
import type { LossKind } from "../src/export/types";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const SVG = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5"/>',
);

/** Images en mémoire (cible → contenu) ; absente : erreur « introuvable ». */
function services(images: Record<string, { mime: string; bytes: Uint8Array }> = {}): PmdServices {
  return {
    readImage: (_docId, target) => {
      const image = images[target];
      // AppError : objet { kind, path } comme l'envoie Rust, pas une Error.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      return image ? Promise.resolve(image) : Promise.reject({ kind: "notFound", path: target });
    },
    loadFont: loadPmdFace,
  };
}

interface Exported {
  content: string;
  body: string;
  meta: string;
  losses: Map<LossKind, number>;
}

async function run(
  markdown: string,
  options: { images?: Parameters<typeof services>[0]; docId?: number | null; name?: string } = {},
): Promise<Exported> {
  const result = await producePmd(
    {
      markdown,
      name: options.name ?? "notes.md",
      docId: options.docId === undefined ? 1 : options.docId,
    },
    services(options.images),
  );
  if (result.kind !== "file") throw new Error(`refusé : ${JSON.stringify(result)}`);
  const { content } = result;
  const body = content.slice(content.indexOf("%PMD:body\n") + 10, content.indexOf("%PMD:style\n"));
  const meta = content.slice(content.indexOf("%PMD:meta\n") + 10, content.indexOf("%PMD:body\n"));
  return { content, body, meta, losses: new Map(result.losses) };
}

const loss = (e: Exported, kind: LossKind): number => e.losses.get(kind) ?? 0;

describe("conteneur (SPEC.md 1, 2)", () => {
  it("UTF-8 sans BOM, LF seulement, sections dans l'ordre, %PMD:end suivi d'un saut de ligne", async () => {
    const e = await run("\uFEFF# Titre\r\n\r\nTexte\rsuite\r\n\n```js\nx\n```\n");
    expect(e.content.startsWith("%PMD-0.1\n%PMD:meta\n")).toBe(true);
    expect(e.content).not.toContain("\r");
    expect(e.content).not.toContain("\uFEFF");
    const markers = e.content.split("\n").filter((l) => l.startsWith("%PMD"));
    expect(markers).toEqual([
      "%PMD-0.1",
      "%PMD:meta",
      "%PMD:body",
      "%PMD:style",
      "%PMD:asset serif-regular font/ttf base64",
      "%PMD:asset serif-bold font/ttf base64",
      "%PMD:asset mono-regular font/ttf base64",
      "%PMD:end",
    ]);
    expect(e.content.endsWith("%PMD:end\n")).toBe(true);
    expect(e.body).toBe("# Titre\n\nTexte\nsuite\n\n```js\nx\n```\n");
  });

  it("document vide : méta avec le nom, corps vide, police du texte seulement", async () => {
    const e = await run("", { name: "vide.md" });
    expect(e.meta).toBe("title: vide.md\n");
    expect(e.body).toBe("");
    expect(e.content).toContain("%PMD:asset serif-regular font/ttf base64\n");
    expect(e.content).not.toContain("serif-bold");
  });

  it("style minimal : crédit OFL, @font-face des faces intégrées, A4, police du texte et du code", () => {
    const style = styleSection(["serif-regular", "mono-regular"]);
    expect(style).toContain("SIL Open Font License, Version 1.1");
    expect(style).toContain("Copyright 2022 The Noto Project Authors");
    expect(style).toContain(
      '@font-face { font-family: "Noto Serif"; src: url(asset:serif-regular); font-weight: 400; font-style: normal; }',
    );
    expect(style).toContain("@page { size: A4; margin: 25mm; }");
    expect(style).toContain('body { font-family: "Noto Serif"; }');
    expect(style).toContain(
      'pre, code { font-family: "Noto Sans Mono"; font-weight: 400; font-style: normal; }',
    );
    expect(styleSection(["serif-regular"])).not.toContain("pre, code");
  });

  // P4 (0.5.0, D4) : page du nouvel export PDF ; celle de l'export PMD ne change pas.
  // S1 (0.5.0) : modifié. Le deuxième argument est l'ensemble des blocs présents
  // (`{}` : aucun), et non plus le seul booléen des notes.
  it("page du PDF : A4 ou Letter, marges 25 mm, numéro « n / N » en bas au centre", () => {
    const numbers = '@bottom-center { content: counter(page) " / " counter(pages); }';
    expect(styleSection(["serif-regular"], {}, PDF_PAGE.a4)).toContain(
      `@page { size: A4; margin: 25mm; ${numbers} }`,
    );
    expect(styleSection(["serif-regular"], {}, PDF_PAGE.letter)).toContain(
      `@page { size: letter; margin: 25mm; ${numbers} }`,
    );
    expect(styleSection(["serif-regular"])).toContain("@page { size: A4; margin: 25mm; }");
    expect(styleSection(["serif-regular"], {}, PMD_EXPORT_PAGE)).toBe(
      styleSection(["serif-regular"]),
    );
  });

  it("producePmd : page de l'export PMD par défaut, page du PDF sur demande", async () => {
    const source = { markdown: "# Titre\n\nTexte.", name: "n.md", docId: 1 };
    const pmd = await producePmd(source, services());
    const pdf = await producePmd(source, services(), PDF_PAGE.letter);
    if (pmd.kind !== "file" || pdf.kind !== "file") throw new Error("refusé");
    expect(pmd.content).toContain("@page { size: A4; margin: 25mm; }\n");
    expect(pdf.content).toContain("@page { size: letter; margin: 25mm; @bottom-center");
    // Rien d'autre ne change : même corps, mêmes polices.
    expect(pdf.content.replace(/@page \{.*\}\n/u, "")).toBe(
      pmd.content.replace(/@page \{.*\}\n/u, ""),
    );
  });

  it("seules les faces utilisées sont intégrées (gras, italique, gras italique, code)", async () => {
    const faces = (c: string): string[] =>
      c
        .split("\n")
        .filter((l) => l.startsWith("%PMD:asset "))
        .map((l) => l.split(" ")[1] ?? "");
    expect(faces((await run("texte")).content)).toEqual(["serif-regular"]);
    expect(faces((await run("*a*")).content)).toEqual(["serif-regular", "serif-italic"]);
    expect(faces((await run("**a**")).content)).toEqual(["serif-regular", "serif-bold"]);
    expect(faces((await run("# *a*")).content)).toEqual(["serif-regular", "serif-bold-italic"]);
    expect(faces((await run("| *a* |\n|--|\n| b |")).content)).toEqual([
      "serif-regular",
      "serif-bold-italic",
    ]);
    expect(faces((await run("# `code`")).content)).toEqual(["serif-regular", "mono-regular"]);
  });
});

describe("méta (SPEC.md 2.1)", () => {
  it("title : premier titre de niveau 1, sinon nom du document", async () => {
    expect((await run("## Deux\n\n# Un\n\n# Autre")).meta).toBe("title: Un\n");
    expect((await run("Texte", { name: "notes.md" })).meta).toBe("title: notes.md\n");
    expect((await run("# Un *mot*  en\tgras")).meta).toBe("title: Un mot en gras\n");
  });

  it("front matter : title, author, date, keywords traduits ; le reste perdu (frontMatterDropped)", async () => {
    const e = await run(
      '---\ntitle: "Mon titre"\nauthors:\n  - A\n  - B\ndate: 2026-12-14\nkeywords: [x, y]\ntags: t\ndraft: true\n---\n# Autre\n',
    );
    expect(e.meta).toBe(
      "title: Mon titre\nauthor: A\nauthor: B\ndate: 2026-12-14\nkeyword: x\nkeyword: y\n",
    );
    expect(loss(e, "frontMatterDropped")).toBe(2);
    expect(loss(e, "frontMatter")).toBe(0);
    expect(e.body).toBe("# Autre\n");
  });

  it("front matter : date invalide, second titre, ligne illisible, TOML : perdus", () => {
    expect(frontMatterMeta("---\ndate: 2026-02-30\ntitle: a\ntitle: b\n: x\n---")).toEqual({
      entries: [["title", "a"]],
      dropped: 3,
    });
    expect(frontMatterMeta("+++\ntitle = 'a'\n+++")).toEqual({ entries: [], dropped: 1 });
    expect(frontMatterMeta("---\nkeywords: a, b\nauthor: Moi\n---").entries).toEqual([
      ["keyword", "a"],
      ["keyword", "b"],
      ["author", "Moi"],
    ]);
  });

  it("dates : vraie date, heure avec fuseau", () => {
    for (const ok of [
      "2026-12-23",
      "2024-02-29",
      "2026-10-05T14:30:00Z",
      "2026-10-05T14:30+02:00",
    ]) {
      expect(isPmdDate(ok), ok).toBe(true);
    }
    for (const bad of [
      "2026-02-29",
      "2026-13-01",
      "2026-10-05T14:30",
      "23/12/2026",
      "2026-10-05T25:00Z",
    ]) {
      expect(isPmdDate(bad), bad).toBe(false);
    }
  });

  it("aucune langue écrite (inconnue, comme le HTML exporté : M1)", async () => {
    expect((await run("# Titre")).meta).not.toContain("lang");
  });
});

describe("corps : traduction exacte (section 2 de l'étude)", () => {
  it("titres ATX ; titres soulignés réécrits en #", async () => {
    expect((await run("# A\n\n###### F")).body).toBe("# A\n\n###### F\n");
    expect((await run("Un\n===\n\nDeux\n---")).body).toBe("# Un\n\n## Deux\n");
  });

  it("titre : accolade et # final échappés (bloc d'attributs, séquence de clôture)", async () => {
    expect((await run("# A {b}")).body).toBe("# A \\{b}\n");
    expect((await run("# C\\#")).body).toBe("# C\\#\n");
  });

  it("paragraphes, sauts de ligne durs, règles", async () => {
    expect((await run("a\nb\\\nc  \nd\n\n***")).body).toBe("a\nb\\\nc\\\nd\n\n---\n");
  });

  it("gras, italique, barré, code en ligne", async () => {
    expect((await run("**g** _i_ ~b~ ~~bb~~ `c`")).body).toBe("**g** *i* ~~b~~ ~~bb~~ `c`\n");
  });

  it("emphase collée à une ponctuation : forme acceptée par PMD (référence de caractère)", async () => {
    expect((await run("Fin entie&#x72;*.*")).body).toBe("Fin entie&#x72;*.*\n");
  });

  it("citations imbriquées", async () => {
    expect((await run("> a\n>\n> > b")).body).toBe("> a\n>\n> > b\n");
  });

  it("listes : puces -, numéros, début conservé, indentation exacte", async () => {
    expect((await run("* a\n  * b\n\n3) c\n4) d")).body).toBe("- a\n  - b\n\n3. c\n4. d\n");
    expect((await run("10. a\n    suite")).body).toBe("10. a\n    suite\n");
  });

  it("listes de tâches : case de l'élément", async () => {
    expect((await run("- [ ] a\n- [x] b")).body).toBe("- [ ] a\n- [x] b\n");
  });

  it("tableaux : barres aux deux bouts, alignement, \\| conservé, une cellule par colonne", async () => {
    expect((await run("a|b\n:-|-:\n`x\\|y`|2")).body).toBe(
      "| a      |  b |\n| :----- | -: |\n| `x\\|y` |  2 |\n",
    );
    expect((await run("| a | b |\n|--|--|\n| 1 | 2 | 3 |\n| 4 |")).body).toBe(
      "| a | b |\n| - | - |\n| 1 | 2 |\n| 4 |   |\n",
    );
  });

  it("blocs de code : chaîne d'info gardée, clôture plus longue que le contenu", async () => {
    expect((await run("~~~python title=a\nx = '```'\n~~~")).body).toBe(
      "````python title=a\nx = '```'\n````\n",
    );
    expect((await run("    indenté")).body).toBe("```\nindenté\n```\n");
  });

  it("liens absolus gardés (titre compris), adresses nues entre < >", async () => {
    const e = await run('[a](https://e.org "T") <https://x.org> www.y.org m@z.org');
    expect(e.body).toBe(
      '[a](https://e.org "T") <https://x.org> [www.y.org](http://www.y.org) <m@z.org>\n',
    );
  });

  it("liens par référence écrits en ligne, aucune définition (inutilisée ou non)", async () => {
    const e = await run(
      "[a][r] et ![i][img]\n\n[r]: https://e.org\n[img]: x.png\n[jamais]: https://n.org",
    );
    expect(e.body).toBe("[a](https://e.org) et i\n");
    expect(loss(e, "unreadableImage")).toBe(1);
  });

  // Q1 : l'identifiant écrit est désormais en ASCII (`{#mon-titre-été}` était refusé
  // par pmd) ; le lien vise toujours l'identifiant à la GitHub, comme l'écran.
  it("ancre #… : {#id} posé sur le titre visé (relié par l'identifiant à la GitHub)", async () => {
    const e = await run(
      "[voir](#mon-titre-été) et [deux](#Mon-Titre-Été)\n\n## Mon titre, été\n\n## Autre",
    );
    expect(e.body).toBe(
      "[voir](#mon-titre-ete) et [deux](#mon-titre-ete)\n\n## Mon titre, été {#mon-titre-ete}\n\n## Autre\n",
    );
    expect(e.losses.size).toBe(0);
  });

  // Q1 (revue de l'étape 2) : `pmd` (d2d8b89) refuse un identifiant non ASCII
  // (`unknown-id` : `{#été}` n'est pas lu comme attributs). Identifiants écrits en
  // ASCII ; le lien, qui vise l'identifiant à la GitHub (accents compris), est
  // relié à son titre avant la conversion.
  it("Q1 : identifiants écrits en ASCII, liens réécrits (accents, apostrophe, œ)", async () => {
    const e = await run(
      "# Titre\n\n## Été à l'école\n\n## Cœur d'Œuvre\n\n[c](#été-à-lécole) [d](#cœur-dœuvre) [e](#%C3%A9t%C3%A9-%C3%A0-l%C3%A9cole)",
    );
    expect(e.body).toBe(
      "# Titre\n\n## Été à l'école {#ete-a-lecole}\n\n## Cœur d'Œuvre {#coeur-doeuvre}\n\n" +
        "[c](#ete-a-lecole) [d](#coeur-doeuvre) [e](#ete-a-lecole)\n",
    );
    expect(e.losses.size).toBe(0);
  });

  it("Q1 : titres de ponctuation seule, chiffres en tête, doublons : identifiants de repli uniques", async () => {
    const e = await run(
      "## ?!\n\n## ?!\n\n## 2026 : bilan\n\n## Été\n\n## Ete\n\n## Été\n\n" +
        "[a](#-1) [b](#2026--bilan) [c](#été) [d](#ete) [f](#été-1)",
    );
    expect(e.body).toBe(
      "## ?!\n\n## ?! {#section-2}\n\n## 2026 : bilan {#section-2026-bilan}\n\n" +
        "## Été {#ete}\n\n## Ete {#ete-1}\n\n## Été {#ete-2}\n\n" +
        "[a](#section-2) [b](#section-2026-bilan) [c](#ete) [d](#ete-1) [f](#ete-2)\n",
    );
    expect(e.losses.size).toBe(0);
  });

  it("Q1 : asciiId (caractères acceptés par pmd : lettres et chiffres ASCII, -)", () => {
    expect(asciiId("été-à-lécole")).toBe("ete-a-lecole");
    expect(asciiId("cœur-æther-straße-łódź-øre")).toBe("coeur-aether-strasse-lodz-ore");
    expect(asciiId("a_b--c-")).toBe("a-b-c");
    expect(asciiId("中文")).toBe("");
    expect(asciiId("-1")).toBe("1");
  });

  it("identifiants : doublons suffixés comme GitHub", () => {
    const slug = slugger();
    expect([slug("A b"), slug("A b"), slug("Ça, va ?")]).toEqual(["a-b", "a-b-1", "ça-va-"]);
  });

  it("entités gardées", async () => {
    // `&` seul est du texte en PMD (SPEC.md 3.3).
    expect((await run("&copy; &#169; &amp;")).body).toBe("© © &\n");
  });

  it("ligne %PMD: échappée dans le texte et dans le code", async () => {
    expect((await run("%PMD:end\n\n```\n%PMD:end\n\\%PMD:x\n```")).body).toBe(
      "\\%PMD:end\n\n```\n\\%PMD:end\n\\\\%PMD:x\n```\n",
    );
    expect(escapeCodeLines("a\n%PMD:end\n\\\\%PMD:b")).toBe("a\n\\%PMD:end\n\\\\\\%PMD:b");
  });

  it("syntaxe des directives échappée (::: en début de ligne, :nom[ ou :nom{)", async () => {
    expect((await run("::: note\n\nVoir :abbr[x] et :n{a=b} ; 10:30[a].")).body).toBe(
      "\\::: note\n\nVoir \\:abbr\\[x] et \\:n{a=b} ; 10:30\\[a].\n",
    );
  });

  it("`$` du texte : caractère ordinaire", async () => {
    expect((await run("5 $ et \\$x")).body).toBe("5 $ et $x\n");
  });
});

describe("corps : pertes annoncées (section 2 de l'étude)", () => {
  it("coloration du code : codeColors (blocs d'un langage connu)", async () => {
    const e = await run("```js\nx\n```\n\n```inconnu\ny\n```\n\n```\nz\n```");
    expect(loss(e, "codeColors")).toBe(1);
  });

  it("formules : source exacte gardée en texte (\\, compris), perte math", async () => {
    const e = await run("En ligne $\\int x\\,dx$ et $$a$$.\n\n$$$\nb \\, c\n$$$");
    expect(e.body).toBe("En ligne $\\int x\\\\,dx$ et $$a$$.\n\n$$$\nb \\\\, c\n$$$\n");
    expect(loss(e, "math")).toBe(3);
  });

  it("diagrammes Mermaid : code gardé, perte diagram", async () => {
    const e = await run("```mermaid\ngraph TD; A-->B\n```");
    expect(e.body).toBe("```mermaid\ngraph TD; A-->B\n```\n");
    expect(loss(e, "diagram")).toBe(1);
    expect(loss(e, "codeColors")).toBe(0);
  });

  it("images PNG, JPEG, SVG locales : assets base64 (une lecture par cible)", async () => {
    // Base64 coupé à 76 caractères par ligne (sauts de ligne ignorés : SPEC.md 2.2).
    const wrapped = (b: Uint8Array): string =>
      Buffer.from(b)
        .toString("base64")
        .replace(/(.{76})/gu, "$1\n");
    const e = await run("![a](a.png) ![b](b.svg) ![a2](a.png)", {
      images: {
        "a.png": { mime: "image/png", bytes: PNG },
        "b.svg": { mime: "image/svg+xml", bytes: SVG },
      },
    });
    expect(e.body).toBe("![a](asset:image-1) ![b](asset:image-2) ![a2](asset:image-1)\n");
    expect(e.content).toContain(`%PMD:asset image-1 image/png base64\n${wrapped(PNG)}\n`);
    expect(e.content).toContain(`%PMD:asset image-2 image/svg+xml base64\n${wrapped(SVG)}\n`);
    expect(e.losses.size).toBe(0);
  });

  it("image data: PNG intégrée ; GIF, WebP, BMP, ICO, AVIF : imageFormat sans lecture", async () => {
    const data = `data:image/png;base64,${Buffer.from(PNG).toString("base64")}`;
    const e = await run(
      `![p](${data}) ![g](a.gif) ![w](b.webp) ![bm](c.bmp) ![i](d.ico) ![av](e.avif)`,
    );
    expect(e.body).toBe("![p](asset:image-1) g w bm i av\n");
    expect(loss(e, "imageFormat")).toBe(5);
  });

  it("type lu non accepté ou SVG sans dimensions : imageFormat", async () => {
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'><rect/></svg>");
    const e = await run("![a](a.png) ![b](b.svg)", {
      images: {
        "a.png": { mime: "image/gif", bytes: PNG },
        "b.svg": { mime: "image/svg+xml", bytes: svg },
      },
    });
    expect(e.body).toBe("a b\n");
    expect(loss(e, "imageFormat")).toBe(2);
  });

  it("SVG : dimensions lues (width/height ou viewBox)", () => {
    const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
    expect(svgHasSize(enc('<svg width="10" height="5mm">'))).toBe(true);
    expect(svgHasSize(enc('<svg viewBox="0 0 10 5">'))).toBe(true);
    expect(svgHasSize(enc('<svg width="100%" height="5">'))).toBe(false);
    expect(svgHasSize(enc('<svg viewBox="0 0 0 5">'))).toBe(false);
  });

  it("images distantes, d'une autre adresse, d'un document jamais enregistré, illisibles", async () => {
    expect(loss(await run("![a](https://e.org/a.png)"), "remoteImage")).toBe(1);
    expect(loss(await run("![a](ftp://e.org/a.png)"), "unsupportedImage")).toBe(1);
    expect(loss(await run("![a](a.png)", { docId: null }), "unsavedImage")).toBe(1);
    const e = await run("![texte](absente.png)");
    expect(e.body).toBe("texte\n");
    expect(loss(e, "unreadableImage")).toBe(1);
  });

  it("lien javascript: (valide en PMD) refusé : unsafeLink, texte gardé", async () => {
    const e = await run("[a](javascript:alert(1)) [b](JaVa&#x53;cript:x)");
    expect(e.body).toBe("a b\n");
    expect(loss(e, "unsafeLink")).toBe(2);
  });

  it("liens relatifs et vides : relativeLink, texte gardé", async () => {
    const e = await run("[a](autre.md) [b](../x) [c]()");
    expect(e.body).toBe("a b c\n");
    expect(loss(e, "relativeLink")).toBe(3);
  });

  it("ancre absente : unknownAnchor, texte gardé", async () => {
    const e = await run("[a](#nulle) [b](#)");
    expect(e.body).toBe("a b\n");
    expect(loss(e, "unknownAnchor")).toBe(2);
  });

  // P2 (0.5.0, D5) : modifié. Avant, appels et notes restaient en texte brut
  // (`\[^1]`) ; ils sont écrits comme `pmd compile` (d2d8b89) : appel `[1]` lié à la
  // note, note dans une directive `footnote` avec son identifiant ; ici, en fin de
  // document (décision D5). Le `[` du début de la note est échappé (`\\[1]`, règle
  // de mdast-util-to-markdown) : même rendu que le `[1]` de `pmd compile`. La perte
  // `footnotes` reste annoncée.
  it("notes de bas de page : appel [1] lié, note en fin de document, perte footnotes", async () => {
    const e = await run("Voir[^1].\n\n[^1]: La note.\n    Suite.\n\nFin.");
    expect(e.body).toBe(
      "Voir[\\[1\\]](#fn-1).\n\nFin.\n\n::: footnote {#fn-1}\n\\[1] La note.\nSuite.\n:::\n",
    );
    expect(loss(e, "footnotes")).toBe(1);
    expect(e.content).toContain("footnote { font-size: 0.9em; }");
  });

  it("notes : ordre des premiers appels, notes sans appel ensuite, appel sans note en texte", async () => {
    const e = await run(
      "A[^b] puis B[^a], encore[^b], et [^zz].\n\n[^a]: Note a.\n\n[^seule]: Sans appel.\n\n[^b]: Note b.",
    );
    expect(e.body).toBe(
      "A[\\[b\\]](#fn-b) puis B[\\[a\\]](#fn-a), encore[\\[b\\]](#fn-b), et \\[^zz].\n\n" +
        "::: footnote {#fn-b}\n\\[b] Note b.\n:::\n\n" +
        "::: footnote {#fn-a}\n\\[a] Note a.\n:::\n\n" +
        "::: footnote {#fn-seule}\n\\[seule] Sans appel.\n:::\n",
    );
    expect(loss(e, "footnotes")).toBe(3);
  });

  it("notes : identifiants ASCII uniques, jamais celui d'un titre visé", async () => {
    const e = await run(
      "# Fn 1\n\n[titre](#fn-1) x[^1] y[^été] z[^ete].\n\n[^1]: Un.\n\n[^été]: Deux.\n\n[^ete]: Trois.",
    );
    expect(e.body).toContain("# Fn 1 {#fn-1}");
    expect(e.body).toContain("x[\\[1\\]](#fn-1-1)");
    expect(e.body).toContain("y[\\[été\\]](#fn--t-)");
    expect(e.body).toContain("z[\\[ete\\]](#fn-ete)");
    expect(e.body).toContain("::: footnote {#fn-1-1}\n\\[1] Un.");
    expect(e.body).toContain("::: footnote {#fn--t-}\n\\[été] Deux.");
  });

  it("note qui commence par autre chose qu'un paragraphe : [1] seul, puis le bloc", async () => {
    const e = await run("x[^1]\n\n[^1]:\n    - item");
    expect(e.body).toBe("x[\\[1\\]](#fn-1)\n\n::: footnote {#fn-1}\n\\[1]\n\n- item\n:::\n");
  });

  it("sans note : pas de style footnote", async () => {
    const e = await run("Texte.");
    expect(e.content).not.toContain("footnote {");
  });

  it("HTML brut : texte avec \\<, perte rawHtml", async () => {
    const e = await run("<div>\nbloc\n</div>\n\nDu <b>gras</b> <!-- c -->.");
    expect(e.body).toBe("\\<div>\nbloc\n\\</div>\n\nDu \\<b>gras\\</b> \\<!-- c -->.\n");
    expect(loss(e, "rawHtml")).toBe(4);
  });

  it("liens wiki : texte, perte wikiLinks", async () => {
    const e = await run("Voir [[Page]].");
    expect(e.body).toBe("Voir \\[\\[Page]].\n");
    expect(loss(e, "wikiLinks")).toBe(1);
  });

  it("pmdLosses : mêmes pertes que produce, sauf celles connues à la lecture", async () => {
    const md = "---\nx: 1\n---\n<b>a</b> [r](r.md) ![i](a.gif) ![j](lu.png) $x$\n";
    const e = await run(md);
    const known = new Map(pmdLosses({ markdown: md, name: "n.md", docId: 1 }));
    expect(known.get("unreadableImage")).toBeUndefined();
    expect(loss(e, "unreadableImage")).toBe(1);
    e.losses.delete("unreadableImage");
    expect(known).toEqual(e.losses);
  });
});

describe("caractères sans glyphe : export refusé", () => {
  it("refus avec la liste des caractères, dans l'ordre d'apparition", async () => {
    const result = await producePmd(
      // P3 (0.5.0) : modifié. Le grec est désormais dans les polices : l'hébreu le
      // remplace comme exemple de caractère sans glyphe.
      { markdown: "Hébreu א, émoji 🎉, encore א, chinois 中文, `code ב`.", name: "n.md", docId: 1 },
      services(),
    );
    // Q2 : le refus porte désormais sa raison (glyphes manquants ou profondeur).
    expect(result).toEqual({
      kind: "refused",
      reason: "missingGlyphs",
      missing: [0x5d0, 0x1f389, 0x4e2d, 0x6587, 0x5d1],
    });
  });

  it("P3 (0.5.0) : grec et cyrillique acceptés dans le texte, le gras, l'italique et le code", async () => {
    const e = await run(
      "Ελληνικά, **Ώρα**, *λόγος*, ***ΰ ϕ ϰ***, `Ϳ ϖ`.\n\nКириллица, **Ёж**, *Їжак*, ***ҐЄ***, `Ѣ ӿ ѐ`.",
    );
    expect(e.body).toContain("Ελληνικά");
    expect(e.body).toContain("`Ѣ ӿ ѐ`");
  });

  it("fixture 01-basics (émoji, chinois) refusée", async () => {
    const path = join(process.cwd(), "tests", "fixtures", "01-basics.md");
    const result = await producePmd(
      { markdown: readFileSync(path, "utf8"), name: "01.md", docId: 1 },
      services(),
    );
    expect(result.kind).toBe("refused");
    if (result.kind === "refused" && result.reason === "missingGlyphs") {
      expect(result.missing).toEqual([0x1f389, 0x4e2d, 0x6587]);
    } else expect.unreachable("refus attendu pour glyphes manquants");
  });

  it("caractères couverts (œ, U+202F, U+2009, €, guillemets, tirets) acceptés", async () => {
    const e = await run("Cœur\u202f; fine\u2009; 5 € ; « a » “b” ‘c’ — – … •");
    expect(e.body).toContain("Cœur\u202f;");
  });

  it("message : quelques caractères, puis « et N autres » (fr et en)", () => {
    const msg = missingGlyphsMessage([0x3b1, 0x3b2, 0x3b3, 0x3b4, 0x3b5, 0x3b6, 0x3b7]);
    expect(msg).toContain("α (U+03B1)");
    expect(msg).toContain("ε (U+03B5)");
    expect(msg).not.toContain("ζ");
    expect(msg).toContain("et 2 autres");
    expect(missingGlyphsMessage([0x3b1, 0x3b2, 0x3b3, 0x3b4, 0x3b5, 0x3b6])).toContain(
      "et 1 autre.",
    );
    expect(missingGlyphsMessage([0x3b1])).not.toContain("autre");
  });
});

describe("textes des pertes PMD dans les deux langues", () => {
  it("chaque nouvelle sorte a un texte en français et en anglais", async () => {
    const kinds: LossKind[] = [
      "frontMatterDropped",
      "unknownAnchor",
      "imageFormat",
      "math",
      "diagram",
      "codeColors",
      "footnotes",
    ];
    const { fr } = await import("../src/i18n/fr");
    const { en } = await import("../src/i18n/en");
    for (const kind of kinds) {
      for (const dict of [fr, en]) {
        const text = dict.export.losses[kind];
        expect(typeof text === "function" ? text(2) : text).toMatch(/\(2/u);
      }
    }
    expect(en.export.pmdMissingGlyphs("α (U+03B1)", 2)).toContain("and 2 others");
  });
});

// Q2 (revue de l'étape 2) : 40 citations ou une liste de 40 niveaux donnaient un
// fichier invalide (`too-deep`). PMD limite à 32 les blocs qui contiennent des blocs
// (SPEC.md 5) ; `pmd` compte chaque citation, chaque élément de liste et chaque
// directive de bloc (`block.rs`, `hold`). Au-delà : refus avant toute écriture.
const quotes = (n: number): string => `${">".repeat(n)} x\n`;
const list = (n: number): string =>
  Array.from({ length: n }, (_, i) => `${"  ".repeat(i)}- a`).join("\n");
/** n - 1 éléments de liste imbriqués, le dernier contenant une citation : n niveaux. */
const mixed = (n: number): string => `${list(n - 2)}\n${"  ".repeat(n - 2)}- > q`;

describe("Q2 : imbrication au plus 32 niveaux", () => {
  it.each([
    ["citations", quotes],
    ["liste", list],
    ["liste et citation", mixed],
  ] as const)("%s : 32 accepté, 33 et 40 refusés", async (_name, make) => {
    expect(PMD_MAX_DEPTH).toBe(32);
    const ok = await producePmd({ markdown: make(32), name: "n.md", docId: 1 }, services());
    expect(ok.kind).toBe("file");
    for (const n of [33, 40]) {
      const refused = await producePmd({ markdown: make(n), name: "n.md", docId: 1 }, services());
      expect(refused).toEqual({ kind: "refused", reason: "tooDeep", depth: n, limit: 32 });
    }
  });

  it("refus sans lire d'image ni de police", async () => {
    const calls: string[] = [];
    const result = await producePmd(
      { markdown: `![i](a.png)\n\n${quotes(33)}`, name: "n.md", docId: 1 },
      {
        readImage: (_d, target) => {
          calls.push(target);
          return Promise.reject(new Error("lu"));
        },
        loadFont: (face) => {
          calls.push(face);
          return loadPmdFace(face);
        },
      },
    );
    expect(result.kind).toBe("refused");
    expect(calls).toEqual([]);
  });

  it("message : la limite de PMD (fr et en)", async () => {
    const msg = pmdRefusalMessage({ kind: "refused", reason: "tooDeep", depth: 40, limit: 32 });
    expect(msg).toContain("32");
    expect(msg).toContain("40");
    expect(pmdRefusalMessage({ kind: "refused", reason: "missingGlyphs", missing: [0x3b1] })).toBe(
      missingGlyphsMessage([0x3b1]),
    );
    const { en } = await import("../src/i18n/en");
    expect(en.export.pmdTooDeep(40, 32)).toContain("32 levels");
  });
});

const tool = pmdTool();

describe.skipIf(tool === null)("Q2 : 32 niveaux validés par pmd check et pmd pdf", () => {
  it.each([
    ["citations", quotes],
    ["liste", list],
    ["liste et citation", mixed],
  ] as const)("%s", async (name, make) => {
    const result = await producePmd({ markdown: make(32), name: "n.md", docId: 1 }, services());
    if (result.kind !== "file") throw new Error("refusé");
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { spawnSync } = await import("node:child_process");
    const dir = mkdtempSync(join(tmpdir(), "celvrite-q2-"));
    try {
      const file = join(dir, `${name}.pmd`);
      writeFileSync(file, result.content);
      const check = spawnSync(tool ?? "pmd", ["check", file], { encoding: "utf8" });
      expect(check.stdout + check.stderr).toContain(": ok");
      const pdf = spawnSync(tool ?? "pmd", ["pdf", file, join(dir, "x.pdf")], { encoding: "utf8" });
      expect(pdf.status, pdf.stdout + pdf.stderr).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe.skipIf(tool === null)(
  "P3 (0.5.0) : grec et cyrillique validés par pmd check et pmd pdf",
  () => {
    it("texte, gras, italique, gras italique et code", async () => {
      const markdown =
        "# Ελληνικά και Кириллица\n\nΤο **Ώρα**, *λόγος*, ***ΰ ϕ ϰ***, `Ϳ ϖ`.\n\n" +
        "Кириллица, **Ёж**, *Їжак*, ***ҐЄ***, `Ѣ ӿ ѐ`.\n";
      const result = await producePmd({ markdown, name: "n.md", docId: 1 }, services());
      if (result.kind !== "file") throw new Error(`refusé : ${JSON.stringify(result)}`);
      const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
      const { tmpdir } = await import("node:os");
      const { spawnSync } = await import("node:child_process");
      const dir = mkdtempSync(join(tmpdir(), "celvrite-p3-"));
      try {
        const file = join(dir, "grec.pmd");
        writeFileSync(file, result.content);
        const check = spawnSync(tool ?? "pmd", ["check", file], { encoding: "utf8" });
        expect(check.stdout + check.stderr).toContain(": ok");
        const pdf = spawnSync(tool ?? "pmd", ["pdf", file, join(dir, "x.pdf")], {
          encoding: "utf8",
        });
        expect(pdf.status, pdf.stdout + pdf.stderr).toBe(0);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  },
);

/** Taille de la première page (points), lue dans les flux décompressés du PDF. */
function mediaBox(pdf: Buffer): number[] | null {
  const text = pdf.toString("latin1");
  const plain = [text];
  for (const m of text.matchAll(/stream\r?\n/gu)) {
    const start = m.index + m[0].length;
    const end = text.indexOf("endstream", start);
    try {
      plain.push(inflateSync(pdf.subarray(start, end)).toString("latin1"));
    } catch {
      // flux non compressé ou image
    }
  }
  for (const part of plain) {
    const box = /\/MediaBox\s*\[([^\]]*)\]/u.exec(part);
    if (box) return (box[1] ?? "").trim().split(/\s+/u).map(Number);
  }
  return null;
}

describe.skipIf(tool === null)("P4 (0.5.0) : page du PDF validée par pmd check et pmd pdf", () => {
  it.each([
    ["A4", PDF_PAGE.a4, [595.28, 841.89]],
    ["Letter", PDF_PAGE.letter, [612, 792]],
  ] as const)("%s", async (name, page, size) => {
    const markdown = Array.from({ length: 80 }, (_, i) => `Paragraphe ${i + 1}.`).join("\n\n");
    const result = await producePmd({ markdown, name: "n.md", docId: 1 }, services(), page);
    if (result.kind !== "file") throw new Error("refusé");
    const { mkdtempSync, readFileSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { spawnSync } = await import("node:child_process");
    const dir = mkdtempSync(join(tmpdir(), "celvrite-p4-"));
    try {
      const file = join(dir, `${name}.pmd`);
      writeFileSync(file, result.content);
      const check = spawnSync(tool ?? "pmd", ["check", file], { encoding: "utf8" });
      expect(check.stdout + check.stderr).toContain(": ok");
      const out = join(dir, "x.pdf");
      const pdf = spawnSync(tool ?? "pmd", ["pdf", file, out], { encoding: "utf8" });
      expect(pdf.status, pdf.stdout + pdf.stderr).toBe(0);
      expect(pdf.stdout).toMatch(/: [2-9] pages/u);
      const box = mediaBox(readFileSync(out));
      expect(box?.slice(2).map((v) => Math.round(v * 100) / 100)).toEqual([...size]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// S1 (0.5.0) : style des tableaux, du code et des citations ; lignes alternées du PDF.
describe("S1 (0.5.0) : style des blocs du PDF et de l'export PMD", () => {
  it("lignes 2, 4, 6... du corps : classe alt après le dernier |", () => {
    const table = [
      "| A | B |",
      "| - | - |",
      "| 1 | 2 |",
      "| 3 | 4 |",
      "| 5 | 6 |",
      "| 7 | 8 |",
    ].join("\n");
    expect(alternateRowClasses(table, 5).split("\n")).toEqual([
      "| A | B |",
      "| - | - |",
      "| 1 | 2 |",
      "| 3 | 4 | {.alt}",
      "| 5 | 6 |",
      "| 7 | 8 | {.alt}",
    ]);
    // Tableau qui n'a pas une ligne par rangée : laissé tel quel.
    expect(alternateRowClasses(table, 4)).toBe(table);
    expect(alternateRowClasses("| A |\n| - |\nx", 2)).toBe("| A |\n| - |\nx");
  });

  it("règles écrites seulement pour les blocs présents ; tr.alt pour le PDF seulement", () => {
    const all = { tables: true, code: true, quotes: true };
    const pmd = styleSection(["serif-regular"], all);
    const pdf = styleSection(["serif-regular"], all, PDF_PAGE.a4);
    for (const rule of [
      ...PMD_BLOCK_STYLE.tables,
      ...PMD_BLOCK_STYLE.code,
      ...PMD_BLOCK_STYLE.quotes,
    ]) {
      expect(pmd).toContain(rule);
      expect(pdf).toContain(rule);
    }
    expect(pmd).not.toContain("tr.alt");
    expect(pdf).toContain("tr.alt { background-color: #f4f4f4; }");
    const none = styleSection(["serif-regular"], {}, PDF_PAGE.a4);
    for (const element of ["table", "th ", "tr.alt", "pre {", "blockquote"]) {
      expect(none).not.toContain(element);
    }
  });

  it("couleurs : gris clairs sous un texte noir (lisible imprimé en noir et blanc)", () => {
    const rules = [
      ...PMD_BLOCK_STYLE.tables,
      ...PMD_BLOCK_STYLE.alternateRows,
      ...PMD_BLOCK_STYLE.code,
    ];
    const backgrounds = rules.flatMap((r) =>
      [...r.matchAll(/background-color: #([0-9a-f]{6})/gu)].map((m) => m[1] ?? ""),
    );
    expect(backgrounds.length).toBe(3);
    for (const hex of backgrounds) {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(r).toBe(g);
      expect(g).toBe(b);
      // Contraste du texte noir sur ce fond (WCAG) : au moins 15:1.
      const l = ((r ?? 0) / 255 + 0.055) / 1.055;
      const luminance = l ** 2.4;
      expect((luminance + 0.05) / 0.05).toBeGreaterThanOrEqual(15);
    }
  });

  it("export PMD : corps sans classe ; PDF : classes alt, même corps sinon", async () => {
    const markdown = "| A |\n| - |\n| 1 |\n| 2 |\n| 3 |\n\n```\nx\n```\n\n> c\n";
    const source = { markdown, name: "t.md", docId: 1 };
    const pmd = await producePmd(source, services());
    const pdf = await producePmd(source, services(), PDF_PAGE.a4);
    if (pmd.kind !== "file" || pdf.kind !== "file") throw new Error("refusé");
    expect(pmd.content).not.toContain("{.alt}");
    expect(pdf.content).toContain("| 2 | {.alt}\n");
    expect(pdf.content.split("{.alt}")).toHaveLength(2);
    expect(pmd.content).toContain("pre { background-color: #f2f2f2; padding: 6pt 8pt; }");
    expect(pmd.content).toContain("blockquote { border-inline-start: 2pt solid #9a9a9a;");
  });
});
