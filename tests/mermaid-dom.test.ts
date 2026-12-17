// @vitest-environment jsdom
/**
 * 5.3 : diagrammes Mermaid en mode formaté. Fidélité (règles 3 et 4), image `data:`
 * isolée (jamais de SVG dans la page), étiquettes en texte SVG, erreurs sans élément
 * parasite, édition de la source, thème, accessibilité, file de rendu.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NodeSelection, TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor, richRoundTrip } from "../src/editor/rich";
import { diagramsIdle, mermaidLoaded, pendingDiagrams } from "../src/editor/rich-mermaid";
import { renderDiagram } from "../src/editor/mermaid-render";
import type { EditorAdapter } from "../src/editor/types";
import { t } from "../src/i18n";

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;

beforeEach(async () => {
  delete document.documentElement.dataset.theme;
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
  delete document.documentElement.dataset.theme;
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Attend la fin de la file de rendu. */
async function rendered(): Promise<void> {
  await tick();
  await diagramsIdle();
  await tick();
}

function diagrams(): HTMLElement[] {
  return [...host.querySelectorAll<HTMLElement>(".ml-diagram")];
}

/** Position du n-ième bloc de code. */
function codeBlockPos(nth = 0): number {
  let found = -1;
  let seen = 0;
  view.state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (node.type.name === "code_block" && seen++ === nth) found = pos;
    return true;
  });
  if (found === -1) throw new Error("bloc de code introuvable");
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

function key(target: Element, init: KeyboardEventInit): void {
  target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
}

/** Source délicate : en-tête `---`, commentaire `%%`, indentation, ligne vide, tabulation. */
const TRICKY = [
  "---",
  "title: Commande",
  "config:",
  "  theme: forest",
  "---",
  "flowchart LR",
  "  %% commentaire",
  "    A[Début] --> B{Choix}",
  "",
  "\tB -->|oui| C[Fin]   ",
].join("\n");

const DOC = [
  "Intro",
  "",
  "```mermaid",
  "flowchart LR",
  "  A[Début] --> B[Fin]",
  "```",
  "",
  "```mermaid",
  TRICKY,
  "```",
  "",
  "```js",
  "const a = 1;",
  "```",
  "",
].join("\n");

describe("5.3 : fidélité", () => {
  it("chargement et lecture sans édition : le Markdown est restitué à l'octet près", async () => {
    editor.load(DOC);
    await rendered();
    expect(editor.getMarkdown()).toBe(DOC);
  });

  it("après une édition ailleurs, la source des diagrammes est réécrite à l'identique", async () => {
    editor.load(DOC);
    typeAtEndOfFirstParagraph(" modifiée");
    expect(editor.getMarkdown()).toBe(DOC.replace("Intro", "Intro modifiée"));
    const once = await richRoundTrip(DOC);
    expect(once).toBe(DOC);
    expect(await richRoundTrip(once)).toBe(once);
  });

  it("ouvrir puis valider sans changer la source ne modifie rien", async () => {
    editor.load(DOC);
    await rendered();
    const revision = editor.revision;
    diagrams()[0]?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const field = host.querySelector<HTMLTextAreaElement>(".ml-diagram__field");
    expect(field).not.toBeNull();
    if (!field) return;
    key(field, { key: "Enter", ctrlKey: true });
    expect(editor.revision).toBe(revision);
    expect(editor.getMarkdown()).toBe(DOC);
  });
});

describe("5.3 : affichage isolé", () => {
  it("chaque bloc mermaid est une image data:, jamais du SVG dans la page", async () => {
    editor.load(DOC);
    await rendered();
    const images = host.querySelectorAll<HTMLImageElement>("img.ml-diagram__image");
    expect(images).toHaveLength(2);
    for (const image of images) expect(image.src.startsWith("data:image/svg+xml")).toBe(true);
    expect(host.querySelector("svg")).toBeNull();
    expect(document.querySelector("svg")).toBeNull();
    // Le bloc js garde l'affichage du code.
    expect(host.querySelector("pre code")?.textContent).toBe("const a = 1;");
  });

  it("les étiquettes sont du texte SVG (aucun foreignObject), sans script ni lien javascript:", async () => {
    const result = await renderDiagram(
      'flowchart LR\n  A[Début] --> B[Fin]\n  click A "javascript:alert(1)"\n  click B call alert()',
      "light",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const svg = decodeURIComponent(result.src.slice(result.src.indexOf(",") + 1));
    expect(svg).toContain(">Début</text>");
    expect(svg).toContain(">Fin</text>");
    expect(svg).not.toContain("foreignObject");
    expect(svg).not.toMatch(/<script|javascript:|\son[a-z]+=/iu);
    // Couleurs écrites en clair : rien ne dépend de la page ni de `color(from …)`.
    expect(svg).not.toContain("var(--");
    expect(svg).not.toContain("color(from");
  });

  it("aucune ressource externe dans le SVG produit, quel que soit le type", async () => {
    const sources = [
      "sequenceDiagram\n  Alice->>Bob: Bonjour",
      "classDiagram\n  Animal <|-- Chat",
      'pie title Parts\n  "A" : 40\n  "B" : 60',
      "erDiagram\n  CLIENT ||--o{ COMMANDE : passe",
      "gantt\n  title Projet\n  dateFormat YYYY-MM-DD\n  section S\n  Tâche :a1, 2026-01-01, 3d",
    ];
    for (const source of sources) {
      const result = await renderDiagram(source, "dark");
      expect(result.ok, source).toBe(true);
      if (!result.ok) continue;
      const svg = decodeURIComponent(result.src.slice(result.src.indexOf(",") + 1));
      expect(svg, source).toMatch(/<text\b/u);
      expect(svg, source).not.toMatch(
        /foreignObject|<script|url\(\s*['"]?https?:|@import|<image\b/iu,
      );
    }
  });
});

describe("5.3 : erreurs", () => {
  it("un diagramme invalide affiche sa source et un message court, sans élément parasite", async () => {
    const before = document.body.children.length;
    const source = "flowchart LR\n  A -- B -->";
    editor.load(`Avant\n\n\`\`\`mermaid\n${source}\n\`\`\`\n\nAprès\n`);
    await rendered();
    const [diagram] = diagrams();
    expect(diagram?.classList.contains("ml-diagram--error")).toBe(true);
    expect(diagram?.querySelector(".ml-diagram__source")?.textContent).toBe(source);
    expect(diagram?.querySelector(".ml-diagram__error")?.textContent).toBe(
      t.diagram.error.syntax(2, 13),
    );
    // Rien d'ajouté à la page en dehors de l'éditeur.
    expect(document.body.children.length).toBe(before);
    // Le document reste utilisable.
    typeAtEndOfFirstParagraph("!");
    expect(editor.getMarkdown()).toBe(`Avant!\n\n\`\`\`mermaid\n${source}\n\`\`\`\n\nAprès\n`);
  });

  it("type inconnu : message dédié", async () => {
    const result = await renderDiagram("pasUnDiagramme\n  a", "light");
    expect(result.ok).toBe(false);
    editor.load("```mermaid\npasUnDiagramme\n  a\n```\n");
    await rendered();
    expect(host.querySelector(".ml-diagram__error")?.textContent).toBe(t.diagram.error.unsupported);
  });

  it("bloc vide : message, aucun rendu", async () => {
    editor.load("```mermaid\n```\n");
    await rendered();
    expect(host.querySelector(".ml-diagram__note")?.textContent).toBe(t.diagram.empty);
    expect(editor.getMarkdown()).toBe("```mermaid\n```\n");
  });
});

describe("5.3 : édition de la source", () => {
  it("clic : champ étiqueté ; Ctrl+Entrée valide, le diagramme est rendu à nouveau", async () => {
    editor.load("```mermaid\nflowchart LR\n  A --> B\n```\n");
    await rendered();
    const first = host.querySelector<HTMLImageElement>("img")?.src;
    diagrams()[0]?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const field = host.querySelector<HTMLTextAreaElement>(".ml-diagram__field");
    expect(field?.getAttribute("aria-label")).toBe(t.diagram.source);
    if (!field) return;
    expect(field.value).toBe("flowchart LR\n  A --> B");
    field.value = "flowchart LR\n  A --> B\n\n  %% ajouté\n  B --> C";
    key(field, { key: "Enter" }); // Entrée seule : nouvelle ligne, pas de validation
    expect(host.querySelector(".ml-diagram__field")).not.toBeNull();
    key(field, { key: "Enter", ctrlKey: true });
    expect(host.querySelector(".ml-diagram__field")).toBeNull();
    expect(editor.getMarkdown()).toBe(
      "```mermaid\nflowchart LR\n  A --> B\n\n  %% ajouté\n  B --> C\n```\n",
    );
    await rendered();
    const second = host.querySelector<HTMLImageElement>("img")?.src;
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
    // Le bloc reste un bloc de code `mermaid`.
    expect(view.state.doc.firstChild?.type.name).toBe("code_block");
    expect(view.state.doc.firstChild?.attrs.language).toBe("mermaid");
  });

  it("Échap annule et ne sort pas du mode concentration", async () => {
    editor.load("```mermaid\nflowchart LR\n  A --> B\n```\n");
    await rendered();
    diagrams()[0]?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const field = host.querySelector<HTMLTextAreaElement>(".ml-diagram__field");
    if (!field) throw new Error("champ absent");
    field.value = "flowchart LR\n  X --> Y";
    let reachedWindow = false;
    const listener = () => {
      reachedWindow = true;
    };
    window.addEventListener("keydown", listener);
    key(field, { key: "Escape" });
    window.removeEventListener("keydown", listener);
    expect(reachedWindow).toBe(false);
    expect(editor.getMarkdown()).toBe("```mermaid\nflowchart LR\n  A --> B\n```\n");
    expect(editor.isModified()).toBe(false);
  });

  it("Entrée sur le diagramme sélectionné ouvre la source", async () => {
    editor.load("Texte\n\n```mermaid\nflowchart LR\n  A --> B\n```\n");
    await rendered();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, codeBlockPos())));
    key(view.dom, { key: "Enter" });
    expect(host.querySelector(".ml-diagram__field")).not.toBeNull();
  });

  it("un curseur placé dans le texte caché du bloc sélectionne le bloc entier", () => {
    editor.load("Texte\n\n```mermaid\nflowchart LR\n  A --> B\n```\n");
    const pos = codeBlockPos();
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos + 3)));
    const selection = view.state.selection;
    expect(selection).toBeInstanceOf(NodeSelection);
    expect(selection.from).toBe(pos);
    // Taper ne peut donc pas modifier la source en cachette.
    expect(editor.getMarkdown()).toBe("Texte\n\n```mermaid\nflowchart LR\n  A --> B\n```\n");
  });

  it("source vidée : le bloc est retiré", async () => {
    editor.load("Avant\n\n```mermaid\nflowchart LR\n  A --> B\n```\n");
    await rendered();
    diagrams()[0]?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const field = host.querySelector<HTMLTextAreaElement>(".ml-diagram__field");
    if (!field) throw new Error("champ absent");
    field.value = "  \n";
    key(field, { key: "Enter", ctrlKey: true });
    expect(editor.getMarkdown()).toBe("Avant\n");
  });

  it("commande « Diagramme » : le bloc créé ouvre aussitôt sa source", () => {
    editor.load("flowchart LR\n");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    expect(editor.execute({ id: "mermaid" })).toBe(true);
    const field = host.querySelector<HTMLTextAreaElement>(".ml-diagram__field");
    expect(field?.value).toBe("flowchart LR");
    expect(editor.getMarkdown()).toBe("```mermaid\nflowchart LR\n```\n");
  });

  it("un bloc js changé en mermaid devient un diagramme, et inversement", async () => {
    editor.load("```js\nflowchart LR\n  A --> B\n```\n");
    expect(diagrams()).toHaveLength(0);
    const pos = codeBlockPos();
    view.dispatch(view.state.tr.setNodeAttribute(pos, "language", "mermaid"));
    await rendered();
    expect(diagrams()).toHaveLength(1);
    view.dispatch(view.state.tr.setNodeAttribute(pos, "language", "js"));
    expect(diagrams()).toHaveLength(0);
    expect(host.querySelector("pre code")?.textContent).toBe("flowchart LR\n  A --> B");
  });
});

describe("5.3 : thème et accessibilité", () => {
  it("rendu à nouveau quand le thème change", async () => {
    editor.load("```mermaid\nflowchart LR\n  A --> B\n```\n");
    await rendered();
    const light = host.querySelector<HTMLImageElement>("img")?.src;
    document.documentElement.dataset.theme = "dark";
    await tick(); // MutationObserver
    await rendered();
    const dark = host.querySelector<HTMLImageElement>("img")?.src;
    expect(dark).not.toBe(light);
    expect(editor.isModified()).toBe(false);
  });

  it("texte alternatif : titre accessible s'il existe, sinon « Diagramme » et le type", async () => {
    editor.load(
      "```mermaid\nflowchart LR\n  accTitle: Flux de commande\n  A --> B\n```\n\n```mermaid\nsequenceDiagram\n  A->>B: x\n```\n",
    );
    await rendered();
    const images = [...host.querySelectorAll<HTMLImageElement>("img")];
    expect(images.map((image) => image.alt)).toEqual([
      "Flux de commande",
      t.diagram.alt(t.diagram.types.sequence ?? "sequence"),
    ]);
  });
});

describe("5.3 : file de rendu", () => {
  it("30 diagrammes : rendus un par un, la saisie n'attend pas la file", async () => {
    const blocks = Array.from(
      { length: 30 },
      (_, i) => `\`\`\`mermaid\nflowchart LR\n  A${i} --> B${i}\n\`\`\``,
    );
    const doc = `Intro\n\n${blocks.join("\n\n")}\n`;
    editor.load(doc);
    // Juste après le chargement : rien n'est encore rendu, tout est en file.
    expect(pendingDiagrams()).toBe(30);
    expect(host.querySelectorAll("img")).toHaveLength(0);
    typeAtEndOfFirstParagraph("!");
    expect(editor.getMarkdown().startsWith("Intro!")).toBe(true);
    await tick();
    expect(pendingDiagrams()).toBeGreaterThan(0); // pas tous d'un coup
    await rendered();
    expect(host.querySelectorAll("img")).toHaveLength(30);
    expect(mermaidLoaded()).toBe(true);
  });
});
