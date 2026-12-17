// @vitest-environment jsdom
/**
 * I1 (revue de l'étape 1 de la phase 5) : un `\$` écrit par l'auteur n'est jamais
 * retiré ; un `$` tapé n'est échappé que s'il le faut (selon Pandoc et selon la
 * relecture de MarkLite) ; aucun `\` ajouté sans nécessité ; résultat stable.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor, richRoundTrip } from "../src/editor/rich";
import type { EditorAdapter } from "../src/editor/types";

/** Aller-retour avec édition, deux fois (stabilité). */
async function roundTrips(source: string): Promise<[string, string]> {
  const once = await richRoundTrip(source);
  return [once, await richRoundTrip(once)];
}

describe("I1 : `\\$` de l'auteur conservés (aller-retour avec édition)", () => {
  it.each([
    // Les trois constats de la revue.
    ["\\$5 et $x$\n"],
    ["\\$x \\$y\n"],
    ["Échappés : \\$x\\$ et \\$5.\n"],
    // Cas ajoutés par la revue.
    ["\\$a et b$\n"],
    ["$\\$5$\n"],
    // Rien n'est ajouté là où ce n'est pas nécessaire.
    ["Prix : 5 $ et 10 $.\n"],
    ["US $5 and $10 and $15.\n"],
    ["3$ ou 4$\n"],
    // Mélanges.
    ["Formule $x$ et \\$ seul, puis 5 $.\n"],
    ["- élément \\$5 et $y$\n"],
    // (tableau déjà écrit sous sa forme normalisée : colonnes alignées)
    ["| a   | b   |\n| --- | --- |\n| \\$5 | $c$ |\n"],
    ["> cité \\$x\\$ et $z$\n"],
    ["**gras \\$5** et $x$\n"],
  ])("%j : identique, et stable", async (source) => {
    const [once, twice] = await roundTrips(source);
    expect(once).toBe(source);
    expect(twice).toBe(once);
  });
});

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;

beforeEach(async () => {
  host = document.createElement("div");
  document.body.append(host);
  editor = await createRichEditor(host, {
    onView: (v) => {
      view = v;
    },
  });
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

/** Tape `text` au début du premier paragraphe (une vraie saisie, sans marque héritée). */
function typeAtStart(text: string): void {
  let start = -1;
  view.state.doc.descendants((node, pos) => {
    if (start === -1 && node.type.name === "paragraph") start = pos + 1;
    return start === -1;
  });
  view.dispatch(view.state.tr.insertText(text, start));
}

describe("I1 : `$` tapés en mode formaté", () => {
  it("devant une formule, un `$` qui l'ouvrirait selon Pandoc est échappé", async () => {
    editor.load("Soit $x$ ici\n");
    typeAtStart("$5 et ");
    const out = editor.getMarkdown();
    expect(out).toBe("\\$5 et Soit $x$ ici\n");
    expect(await richRoundTrip(out)).toBe(out);
  });

  it("un `$a$` tapé reste du texte (premier `$` échappé, seulement lui)", async () => {
    editor.load("Texte\n");
    typeAtStart("$a$ ");
    const out = editor.getMarkdown();
    expect(out).toBe("\\$a$ Texte\n");
    expect(await richRoundTrip(out)).toBe(out);
  });

  it("des prix tapés ne reçoivent aucun `\\`", () => {
    editor.load("Texte\n");
    typeAtStart("5 $ et 10 $, ou $5 and $10 ");
    expect(editor.getMarkdown()).toBe("5 $ et 10 $, ou $5 and $10 Texte\n");
  });

  it("une édition ailleurs ne touche à aucun `$` de l'auteur", () => {
    const source = "Premier\n\n\\$5 et $x$, 5 $ et \\$y\\$.\n";
    editor.load(source);
    typeAtStart("Le ");
    expect(editor.getMarkdown()).toBe(`Le ${source}`);
  });

  it("recherche et remplacement voient « $5 » malgré la marque du `$`", () => {
    editor.load("Prix \\$5 et 5 $.\n");
    const query = { text: "$5", caseSensitive: false, wholeWord: false, regex: false };
    expect(editor.search?.highlight(query).total).toBe(1);
    expect(editor.search?.replaceAll(query, "6 €")).toBe(1);
    expect(editor.getMarkdown()).toBe("Prix 6 € et 5 $.\n");
  });
});

/**
 * Constat hors I1 (antérieur, même sortie sur le code de l'étape 1) : micromark
 * donne aux formules la priorité sur les liens, comme au code en ligne. Un `$`
 * dans le texte d'un lien peut donc s'apparier avec un `$` après le lien. Aucun
 * `\$` n'est ajouté ni retiré ; ce sont le lien et le `[` qui changent. Sortie
 * actuelle figée ici (et stable) en attendant une décision ; voir
 * `tests/fixtures/README.md`.
 */
describe("constat : `$` dans le texte d'un lien (hors I1)", () => {
  it.each([
    ["Prix : [$](https://ex.org) et $x$ ici\n", "Prix : \\[$]\\(<https://ex.org>) et $x$ ici\n"],
    ["[$a](https://ex.org) b$\n", "\\[$a](https://ex.org) b$\n"],
  ])("%j : sortie actuelle, stable", async (source, expected) => {
    const [once, twice] = await roundTrips(source);
    expect(once).toBe(expected);
    expect(twice).toBe(expected);
  });
});

/** I2 : normalisation restante, documentée dans `tests/fixtures/README.md`. */
describe("normalisation restante : bloc `$$` non fermé (I2)", () => {
  it.each([
    ["$$\nx\n", "$$\nx\n$$\n"],
    ["Texte\n\n$$\nx^2\n", "Texte\n\n$$\nx^2\n$$\n"],
    ["> $$\n> x\n\nSuite\n", "> $$\n> x\n> $$\n\nSuite\n"],
  ])("%j reçoit sa clôture `$$`, puis reste stable", async (source, expected) => {
    const [once, twice] = await roundTrips(source);
    expect(once).toBe(expected);
    expect(twice).toBe(expected);
  });
});
