// @vitest-environment jsdom
/**
 * 5.3 : document avec 30 diagrammes Mermaid. Ouverture en mode formaté (aucun rendu
 * pendant l'ouverture), frappe pendant que la file de rendu travaille, et plus longue
 * attente imposée à la saisie (un seul diagramme rendu par tâche).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor } from "../src/editor/rich";
import { diagramsIdle, pendingDiagrams } from "../src/editor/rich-mermaid";
import { renderDiagram } from "../src/editor/mermaid-render";
import type { EditorAdapter } from "../src/editor/types";
import { expectWithinBudget, measure, median } from "./helpers/perf";

const DIAGRAMS = 30;

/** Texte ordinaire et `count` diagrammes de 6 nœuds, chacun différent (pas de cache). */
function documentWith(count: number, salt: string): string {
  const parts: string[] = [];
  for (let i = 0; i < 120; i++) {
    parts.push(`Paragraphe ${String(i)} de texte ordinaire, avec une suite de mots pour remplir.`);
    if (i % 4 === 3 && i / 4 < count) {
      const n = `${salt}${String(i)}`;
      parts.push(
        `\`\`\`mermaid\nflowchart LR\n  A${n}[Début] --> B${n}{Choix}\n  B${n} -->|oui| C${n}[Suite]\n  B${n} -->|non| D${n}[Fin]\n  C${n} --> E${n} --> F${n}\n\`\`\``,
      );
    }
  }
  return `${parts.join("\n\n")}\n`;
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
  // Mermaid déjà chargé : on mesure le rendu, pas le téléchargement.
  await renderDiagram("flowchart LR\n  A --> B", "light");
});

afterEach(async () => {
  editor.destroy();
  host.remove();
  await diagramsIdle();
});

function endOfFirstParagraph(): number {
  let end = -1;
  view.state.doc.descendants((node, pos) => {
    if (end === -1 && node.type.name === "paragraph") end = pos + node.nodeSize - 1;
    return end === -1;
  });
  return end;
}

describe("5.3 : performance avec 30 diagrammes", () => {
  it("ouverture : comparable au même document sans diagramme ; rendu ensuite, un par tâche", async () => {
    let round = 0;
    const plainTimes = await measure(
      () => {
        editor.load(documentWith(0, `p${String(round++)}`));
      },
      { warmup: 2, samples: 5 },
    );
    const richTimes = await measure(
      () => {
        editor.load(documentWith(DIAGRAMS, `r${String(round++)}`));
      },
      { warmup: 2, samples: 5 },
    );
    await diagramsIdle();

    // Document neuf (sources jamais vues) : la file rend les 30 diagrammes.
    editor.load(documentWith(DIAGRAMS, "final"));
    expect(pendingDiagrams()).toBe(DIAGRAMS);
    const start = performance.now();
    let last = start;
    let longest = 0;
    let tasks = 0;
    while (pendingDiagrams() > 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
      tasks++;
    }
    const total = performance.now() - start;
    expect(host.querySelectorAll("img.ml-diagram__image")).toHaveLength(DIAGRAMS);
    console.log(
      `ouverture : sans diagramme ${median(plainTimes).toFixed(0)} ms, ` +
        `30 diagrammes ${median(richTimes).toFixed(0)} ms ; rendu des 30 ensuite : ` +
        `${total.toFixed(0)} ms en ${String(tasks)} tâches, plus longue attente ${longest.toFixed(0)} ms`,
    );
    expectWithinBudget("ouverture avec 30 diagrammes", richTimes, { local: 400 });
    // Surcoût des 30 diagrammes à l'ouverture (vues créées, aucun rendu) : un rapport
    // serait trop sensible sur des durées de l'ordre de 20 ms.
    const extra = richTimes.map((time, i) => time - (plainTimes[i] ?? 0));
    expectWithinBudget("surcoût des 30 diagrammes à l'ouverture", extra, { local: 50 });
    expectWithinBudget("plus longue attente imposée à la saisie", [longest], { local: 50 });
    expect(tasks).toBeGreaterThanOrEqual(DIAGRAMS);
  }, 120_000);

  it("frappe + isModified pendant que la file rend : budget de la phase 2 (100 ms)", async () => {
    editor.load(documentWith(DIAGRAMS, "frappe"));
    const end = endOfFirstParagraph();
    view.dispatch(view.state.tr.insertText("x", end));
    const times = await measure(
      () => {
        view.dispatch(view.state.tr.insertText("y", end));
        editor.isModified();
      },
      { samples: 15 },
    );
    expect(pendingDiagrams()).toBeGreaterThan(0); // la file n'a pas été attendue
    expectWithinBudget("frappe + isModified avec 30 diagrammes", times, { local: 100, ci: 200 });
  }, 60_000);
});
