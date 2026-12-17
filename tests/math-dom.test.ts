// @vitest-environment jsdom
/**
 * 5.2 : formules en mode formaté. Fidélité (règles 3 et 4), rendu KaTeX chargé à
 * la demande, sécurité (trust: false, formule invalide, macro qui boucle),
 * édition de la source, accessibilité.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NodeSelection, TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor, richRoundTrip } from "../src/editor/rich";
import { KATEX_OPTIONS, loadKatex, renderFormula } from "../src/editor/rich-math";
import type { EditorAdapter } from "../src/editor/types";
import { t } from "../src/i18n";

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

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Position du premier nœud `name`. */
function nodePos(name: string, nth = 0): number {
  let found = -1;
  let seen = 0;
  view.state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (node.type.name === name && seen++ === nth) found = pos;
    return true;
  });
  if (found === -1) throw new Error(`${name} introuvable`);
  return found;
}

/** Tape du texte à la fin du premier paragraphe (une vraie édition). */
function typeAtEndOfFirstParagraph(text: string): void {
  let end = -1;
  view.state.doc.descendants((node, pos) => {
    if (end !== -1) return false;
    if (node.type.name === "paragraph") end = pos + node.nodeSize - 1;
    return true;
  });
  view.dispatch(view.state.tr.insertText(text, end));
}

function mathElements(): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>(".ml-math")];
}

const DOC = [
  "Intro $E = mc^2$ et $$x$$ et prix 5 $ et 10 $.",
  "",
  "$$",
  "\\int_0^1 x\\,dx",
  "$$",
  "",
  "| a | b |",
  "| - | - |",
  "| $c \\| d$ | e |",
  "",
  "- point $y$",
  "",
].join("\n");

describe("5.2 : fidélité", () => {
  it("bascule sans édition : le Markdown est restitué à l'octet près", () => {
    editor.load(DOC);
    expect(editor.getMarkdown()).toBe(DOC);
  });

  it("après une édition ailleurs, aucune formule n'est échappée ni réécrite", () => {
    editor.load(DOC);
    typeAtEndOfFirstParagraph(" Fin");
    const md = editor.getMarkdown();
    expect(md).toContain("Intro $E = mc^2$ et $$x$$ et prix 5 $ et 10 $. Fin");
    expect(md).toContain("$$\n\\int_0^1 x\\,dx\n$$");
    expect(md).toContain("$c \\| d$");
    expect(md).toContain("- point $y$");
    expect(md).not.toContain("\\$");
  });

  it("`$` monétaire et `\\$` restent du texte, sans formule", async () => {
    for (const source of ["Prix : 5 $ et 10 $\n", "US $5 and $10\n", "\\$x\\$\n", "$3$4\n"]) {
      editor.load(source);
      expect(mathElements(), source).toHaveLength(0);
      typeAtEndOfFirstParagraph(".");
      const out = editor.getMarkdown();
      // Relire la sortie ne crée toujours aucune formule.
      expect(await richRoundTrip(out), source).toBe(out);
      editor.load(out);
      expect(mathElements(), out).toHaveLength(0);
    }
  });

  it("un chiffre tapé juste après une formule ne la casse pas (`$x$5` n'en est pas une)", () => {
    editor.load("Soit $x$ ici\n");
    view.dispatch(view.state.tr.insertText("5", nodePos("math_inline") + 1));
    const md = editor.getMarkdown();
    expect(md).toBe("Soit $$x$$5 ici\n");
    editor.load(md);
    expect(mathElements()).toHaveLength(1);
  });
});

describe("5.2 : affichage KaTeX", () => {
  it("chargé à la demande : d'abord la source, sans bloquer, puis le rendu avec MathML", async () => {
    editor.load("Aire $\\pi r^2$\n");
    const [element] = mathElements();
    expect(element).toBeDefined();
    if (!element) return;
    // Rendu immédiat (KaTeX éventuellement pas encore chargé) : la source, lisible.
    if (element.classList.contains("ml-math--pending")) {
      expect(element.textContent).toBe("\\pi r^2");
    }
    await loadKatex();
    await tick();
    expect(element.classList.contains("ml-math--pending")).toBe(false);
    expect(element.querySelector(".katex")).not.toBeNull();
    // Accessibilité : la sortie MathML est présente pour les lecteurs d'écran.
    expect(element.querySelector("math")).not.toBeNull();
    expect(element.title).toBe(t.math.editHintInline);
  });

  it("dans un tableau, `\\|` est affiché comme une barre (KaTeX voit `|`)", async () => {
    await loadKatex();
    editor.load("| a |\n| - |\n| $c \\| d$ |\n");
    await tick();
    const [element] = mathElements();
    const annotation = element?.querySelector("annotation")?.textContent;
    expect(annotation).toBe("c | d");
  });

  it("options de sécurité : trust false, throwOnError false, maxExpand et maxSize bornés", () => {
    expect(KATEX_OPTIONS.trust).toBe(false);
    expect(KATEX_OPTIONS.throwOnError).toBe(false);
    expect(KATEX_OPTIONS.maxExpand).toBeLessThanOrEqual(1000);
    expect(KATEX_OPTIONS.maxSize).toBeLessThanOrEqual(50);
  });

  it("formule invalide : montrée comme source en erreur, le document reste intact", async () => {
    const katex = await loadKatex();
    const element = document.createElement("span");
    renderFormula(katex, element, "\\frac{a", false);
    expect(element.querySelector(".katex-error")?.textContent).toContain("\\frac{a");
    editor.load("Bad $\\frac{a$ ici\n");
    await tick();
    expect(mathElements()[0]?.textContent).toContain("\\frac{a");
    expect(editor.getMarkdown()).toBe("Bad $\\frac{a$ ici\n");
  });

  it("macro qui boucle : arrêtée (maxExpand), erreur affichée, pas de blocage", async () => {
    const katex = await loadKatex();
    const element = document.createElement("span");
    const start = performance.now();
    renderFormula(katex, element, "\\def\\a{\\a}\\a", false);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(element.querySelector(".katex-error")).not.toBeNull();
  });

  it("aucun lien ni script : \\href, \\url, \\htmlClass refusés (trust: false)", async () => {
    const katex = await loadKatex();
    for (const source of [
      "\\href{javascript:alert(1)}{x}",
      "\\url{javascript:alert(1)}",
      "\\htmlClass{x}{y}",
      "\\htmlData{onclick=alert(1)}{y}",
    ]) {
      const element = document.createElement("span");
      renderFormula(katex, element, source, false);
      expect(element.querySelector("a, script, [onclick], [href]"), source).toBeNull();
    }
  });

  it("taille démesurée bornée (maxSize) : \\rule de 100 000 em ramené à 20 em", async () => {
    const katex = await loadKatex();
    const element = document.createElement("span");
    renderFormula(katex, element, "\\rule{100000em}{1em}", false);
    const rule = element.querySelector<HTMLElement>(".katex-rule");
    expect(rule?.style.borderRightWidth).toBe(`${String(KATEX_OPTIONS.maxSize)}em`);
    expect(element.querySelector(".katex-html")?.innerHTML).not.toContain("100000");
  });
});

describe("5.2 : édition de la source", () => {
  it("clic : champ étiqueté ; Entrée valide ; c'est une édition (formule regénérée)", () => {
    editor.load("Soit $$x$$ ici\n");
    const [element] = mathElements();
    element?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    const field = host.querySelector<HTMLInputElement>("input.ml-math__source");
    expect(field?.getAttribute("aria-label")).toBe(t.math.sourceInline);
    expect(field?.value).toBe("x");
    if (!field) return;
    field.value = "y^2";
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(host.querySelector("input.ml-math__source")).toBeNull();
    expect(editor.getMarkdown()).toBe("Soit $y^2$ ici\n");
  });

  it("Échap annule (rien ne change) ; Entrée sur une formule sélectionnée ouvre l'édition", () => {
    editor.load("Soit $x$ ici\n");
    const pos = nodePos("math_inline");
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    const revisionBefore = editor.revision;
    view.dom.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
    const field = host.querySelector<HTMLInputElement>("input.ml-math__source");
    expect(field).not.toBeNull();
    if (!field) return;
    field.value = "changé";
    const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    field.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(editor.getMarkdown()).toBe("Soit $x$ ici\n");
    expect(editor.revision).toBe(revisionBefore);
  });

  it("bloc : Ctrl+Entrée valide, Entrée ajoute une ligne", () => {
    editor.load("$$\na\n$$\n");
    mathElements()[0]?.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
    );
    const field = host.querySelector<HTMLTextAreaElement>("textarea.ml-math__source");
    expect(field?.getAttribute("aria-label")).toBe(t.math.sourceBlock);
    if (!field) return;
    field.value = "a\\\\\nb";
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(host.querySelector("textarea.ml-math__source")).not.toBeNull(); // toujours ouvert
    field.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }),
    );
    expect(editor.getMarkdown()).toBe("$$\na\\\\\nb\n$$\n");
  });

  it("commande « Formule » sans sélection : édition ouverte ; vidée puis validée : rien n'est inséré", () => {
    editor.load("Texte\n");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
    expect(editor.execute({ id: "math", display: "inline" })).toBe(true);
    const field = host.querySelector<HTMLInputElement>("input.ml-math__source");
    expect(field).not.toBeNull();
    field?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(editor.getMarkdown()).toBe("Texte\n");
  });

  it("commande « Formule » puis saisie : `$...$` écrit ; Ctrl+Z l'annule d'un coup", () => {
    editor.load("Texte\n");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6)));
    editor.execute({ id: "math", display: "inline" });
    const field = host.querySelector<HTMLInputElement>("input.ml-math__source");
    if (!field) throw new Error("champ absent");
    field.value = "a+b";
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(editor.getMarkdown()).toBe("Texte$a+b$\n");
    editor.execute({ id: "undo" });
    editor.execute({ id: "undo" });
    expect(editor.getMarkdown()).toBe("Texte\n");
  });
});
