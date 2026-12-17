// @vitest-environment jsdom
/**
 * 5.1 / 5.2 : ouverture en mode formaté d'un document de 100 Ko de texte contenant
 * 200 formules et 50 blocs de code, comparée à un document de 100 Ko sans formule
 * ni code (référence de la phase 2), avec KaTeX et les grammaires déjà chargés
 * (cas le plus lourd : tout est colorié et rendu à l'ouverture).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor } from "../src/editor/rich";
import { loadKatex, pendingFormulas } from "../src/editor/rich-math";
import { ensureLanguage } from "../src/editor/rich-code";
import type { EditorAdapter } from "../src/editor/types";
import {
  expectRatioWithinBudget,
  expectWithinBudget,
  measure,
  measurePair,
  median,
} from "./helpers/perf";

const SIZE = 100 * 1024;

/** 100 Ko de texte, `formulas` formules et `blocks` blocs de code répartis. */
function document100k(formulas: number, blocks: number): string {
  const parts: string[] = [];
  let f = 0;
  let b = 0;
  let i = 0;
  while (parts.join("\n\n").length < SIZE) {
    if (b < blocks && i % 6 === 5) {
      const lang = b % 2 === 0 ? "javascript" : "python";
      const body =
        lang === "javascript"
          ? `function f${String(b)}(x) {\n  // commentaire\n  return x * ${String(b)} + "texte";\n}`
          : `def f${String(b)}(x):\n    """doc"""\n    return x * ${String(b)}`;
      parts.push(`\`\`\`${lang}\n${body}\n\`\`\``);
      b++;
    } else {
      const formula =
        f < formulas ? ` avec $\\frac{a_${String(f)}}{b} + \\sqrt{x^2 + y^2}$ au milieu` : "";
      if (f < formulas) f++;
      parts.push(
        `Paragraphe ${String(i)} de texte ordinaire${formula}, puis une suite de mots pour remplir la ligne.`,
      );
    }
    i++;
  }
  return `${parts
    .join("\n\n")
    .slice(0, SIZE)
    .replace(/\n[^\n]*$/, "")}\n`;
}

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
  await loadKatex();
  await Promise.all(["javascript", "python"].map(ensureLanguage));
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

describe("5.1 / 5.2 : performance de l'ouverture en mode formaté", () => {
  it("100 Ko, 200 formules, 50 blocs de code : comparable à 100 Ko de texte", async () => {
    const rich = document100k(200, 50);
    const plain = document100k(0, 0);
    expect(rich.match(/\$\\frac/g)).toHaveLength(200);
    expect(rich.match(/^```(?:javascript|python)$/gm)).toHaveLength(50);
    expect(Math.abs(rich.length - SIZE)).toBeLessThan(200);

    // J1 : mesures entrelacées (texte, puis formules, à chaque tour) : une charge
    // passagère de la machine touche les deux séries de la même façon.
    const pair = await measurePair(
      () => {
        editor.load(plain);
      },
      () => {
        editor.load(rich);
      },
      { warmup: 2, samples: 11 },
    );
    const plainTimes = pair.a;
    const richTimes = pair.b;
    expect(host.querySelectorAll("pre .hljs-keyword").length).toBeGreaterThan(50);

    // Rendu des formules ensuite, par lots (la saisie reprend la main entre deux).
    const start = performance.now();
    let slices = 0;
    while (pendingFormulas() > 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      slices++;
    }
    const renderAll = performance.now() - start;
    expect(host.querySelectorAll(".ml-math .katex")).toHaveLength(200);
    console.log(
      `ouverture 100 Ko : texte ${median(plainTimes).toFixed(0)} ms, ` +
        `200 formules + 50 blocs ${median(richTimes).toFixed(0)} ms ; ` +
        `rendu des 200 formules ensuite : ${renderAll.toFixed(0)} ms en ${String(slices)} lots`,
    );
    expectWithinBudget("ouverture 100 Ko avec 200 formules et 50 blocs", richTimes, {
      local: 400,
    });
    // Pas plus de 1,5 fois le document de texte de même taille (seuil local
    // inchangé ; marge en CI).
    expectRatioWithinBudget("ouverture : formules et code / texte", pair, { local: 1.5 });
    expect(slices).toBeGreaterThan(1);
  }, 120_000);

  it("frappe + isModified dans ce document : budget de la phase 2 (100 ms)", async () => {
    editor.load(document100k(200, 50));
    let end = -1;
    view.state.doc.descendants((node, pos) => {
      if (end === -1 && node.type.name === "paragraph") end = pos + node.nodeSize - 1;
      return end === -1;
    });
    view.dispatch(view.state.tr.insertText("x", end));
    const times = await measure(
      () => {
        view.dispatch(view.state.tr.insertText("y", end));
        editor.isModified();
      },
      { samples: 15 },
    );
    expectWithinBudget("frappe + isModified sur 100 Ko avec formules et code", times, {
      local: 100,
      ci: 200,
    });
  }, 60_000);
});
