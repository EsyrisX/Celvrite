// @vitest-environment jsdom
/**
 * 0.6.0 (étape 2) : bouton « Copier » des blocs de code en mode formaté
 * (`src/editor/rich-copy.ts`, décisions 11 et 13 de `docs/PDF-RENDU-ETUDE.md`).
 *
 * Règles 3 et 4 : copier n'envoie aucune transaction ; le Markdown et l'indicateur
 * « modifié » ne changent pas. Le presse-papiers est simulé (jsdom n'en a pas).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NodeSelection, TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor } from "../src/editor/rich";
import { ensureLanguage } from "../src/editor/rich-code";
import { COPIED_MS } from "../src/editor/rich-copy";
import type { EditorAdapter } from "../src/editor/types";
import { t } from "../src/i18n";

// Code avec tabulations, lignes vides (y compris en tête et en fin) et indentation.
const CODE = "\tdef f(x):\n\n        return x  # deux espaces en fin  \n\t\t\n}";
const DOC = [
  "Avant.",
  "",
  '```python title="a.py"',
  CODE,
  "```",
  "",
  "```",
  "sans langage",
  "```",
  "",
  "```mermaid",
  "flowchart LR",
  "  A --> B",
  "```",
  "",
  "Après.",
  "",
].join("\n");

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;
let writeText: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;
let failures: string[];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}

beforeEach(async () => {
  writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  setClipboard({ writeText });
  failures = [];
  host = document.createElement("div");
  document.body.append(host);
  editor = await createRichEditor(host, {
    onView: (v) => {
      view = v;
    },
    onCopyFailed: (reason) => failures.push(reason),
  });
  editor.load(DOC);
  // La coloration envoie une transaction (`setMeta` seul) quand la grammaire Python
  // finit de charger : on l'attend ici, pour ne compter ensuite que celles de la copie.
  await ensureLanguage("python");
  for (let i = 0; i < 5; i++) await tick();
});

afterEach(() => {
  vi.useRealTimers();
  editor.destroy();
  host.remove();
  setClipboard(undefined);
});

function blockPos(nth: number): number {
  let found = -1;
  let seen = 0;
  view.state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (node.type.name === "code_block" && seen++ === nth) found = pos;
    return true;
  });
  if (found === -1) throw new Error("bloc introuvable");
  return found;
}

function buttons(): HTMLButtonElement[] {
  return [...host.querySelectorAll<HTMLButtonElement>("button.ml-copy")];
}

/** Compte les transactions envoyées par l'éditeur pendant `run`. */
async function transactionsDuring(run: () => unknown): Promise<number> {
  let count = 0;
  const original = view.dispatch.bind(view);
  view.dispatch = (tr) => {
    count++;
    original(tr);
  };
  try {
    await run();
    await tick();
  } finally {
    view.dispatch = original;
  }
  return count;
}

describe("0.6.0 (étape 2) : bouton « Copier », mode formaté", () => {
  it("un bouton par bloc, diagramme compris, hors du contenu modifiable, textes du dictionnaire", () => {
    const all = buttons();
    expect(all).toHaveLength(3);
    for (const button of all) {
      expect(button.type).toBe("button");
      expect(button.textContent).toBe(t.codeCopy.button);
      expect(button.getAttribute("aria-label")).toBe(t.codeCopy.label);
      expect(button.title).toBe(t.codeCopy.title);
      // Nom accessible : contient le texte visible (WCAG 2.5.3).
      expect(t.codeCopy.label).toContain(t.codeCopy.button);
      const tools = button.parentElement;
      expect(tools?.getAttribute("contenteditable")).toBe("false");
      // Jamais dans le `<pre>` : son texte reste celui du code.
      expect(button.closest("pre")).toBeNull();
    }
    const pre = host.querySelector(".ml-code pre");
    expect(pre?.textContent).toBe(CODE);
    expect(host.querySelector(".ml-diagram .ml-copy")).not.toBeNull();
  });

  it("copie le code exact (tabulations, lignes vides, espaces), sans accents graves ni langage", async () => {
    buttons()[0]?.click();
    await tick();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(CODE);
    buttons()[2]?.click();
    await tick();
    expect(writeText).toHaveBeenLastCalledWith("flowchart LR\n  A --> B");
  });

  it("règles 3 et 4 : aucune transaction, Markdown, révision et « modifié » inchangés", async () => {
    const revision = editor.revision;
    const count = await transactionsDuring(() => {
      for (const button of buttons()) {
        button.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
        button.click();
      }
    });
    expect(count).toBe(0);
    expect(editor.revision).toBe(revision);
    expect(editor.getMarkdown()).toBe(DOC);
    expect(editor.isModified()).toBe(false);
  });

  it("document déjà modifié : il le reste après une copie (règle 4)", async () => {
    view.dispatch(view.state.tr.insertText("x", 1));
    expect(editor.isModified()).toBe(true);
    const markdown = editor.getMarkdown();
    const count = await transactionsDuring(() => buttons()[0]?.click());
    expect(count).toBe(0);
    expect(editor.isModified()).toBe(true);
    expect(editor.getMarkdown()).toBe(markdown);
  });

  it("le clic sur le bouton d'un diagramme n'ouvre pas sa source", async () => {
    const button = host.querySelector<HTMLButtonElement>(".ml-diagram .ml-copy");
    button?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    button?.click();
    await tick();
    expect(host.querySelector(".ml-diagram__field")).toBeNull();
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it("« Copié » affiché puis retiré, et annoncé poliment ; aucune transaction pour le texte du bouton", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const button = buttons()[0];
    if (!button) throw new Error("bouton absent");
    const live = host.querySelector<HTMLElement>("[aria-live='polite']");
    expect(live?.classList.contains("ml-sr-only")).toBe(true);
    let count = 0;
    const original = view.dispatch.bind(view);
    view.dispatch = (tr) => {
      count++;
      original(tr);
    };
    button.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(button.textContent).toBe(t.codeCopy.done);
    expect(button.classList.contains("ml-copy--done")).toBe(true);
    vi.advanceTimersByTime(60);
    expect(live?.textContent).toBe(t.codeCopy.announce);
    vi.advanceTimersByTime(COPIED_MS);
    expect(button.textContent).toBe(t.codeCopy.button);
    expect(button.classList.contains("ml-copy--done")).toBe(false);
    view.dispatch = original;
    expect(count).toBe(0);
    expect(failures).toEqual([]);
  });

  it("presse-papiers qui refuse : échec signalé, rien d'autre (ni « Copié », ni annonce)", async () => {
    writeText.mockImplementation(() =>
      Promise.reject(new DOMException("refusé", "NotAllowedError")),
    );
    const button = buttons()[0];
    button?.click();
    await tick();
    await tick();
    expect(failures).toEqual(["NotAllowedError"]);
    expect(button?.textContent).toBe(t.codeCopy.button);
    expect(host.querySelector("[aria-live='polite']")?.textContent).toBe("");
    expect(editor.getMarkdown()).toBe(DOC);
  });

  it("presse-papiers absent : échec « unavailable », aucun autre moyen essayé", async () => {
    setClipboard(undefined);
    buttons()[1]?.click();
    await tick();
    expect(failures).toEqual(["unavailable"]);
  });

  it("commande « Copier le bloc de code » : curseur dans un bloc, hors d'un bloc, diagramme sélectionné", async () => {
    const copy = editor.copyCodeBlock;
    if (!copy) throw new Error("commande absente");
    // Curseur au milieu du premier bloc.
    const first = blockPos(0);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, first + 3)));
    expect(host.querySelector(".ml-code--active pre")?.textContent).toBe(CODE);
    const count = await transactionsDuring(() => {
      expect(copy.call(editor)).toBe(true);
    });
    expect(count).toBe(0);
    expect(writeText).toHaveBeenLastCalledWith(CODE);
    // Retour visible sur le bouton du bloc.
    expect(buttons()[0]?.textContent).toBe(t.codeCopy.done);

    // Curseur dans un paragraphe : rien n'est copié.
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2)));
    expect(host.querySelector(".ml-code--active")).toBeNull();
    writeText.mockClear();
    expect(copy.call(editor)).toBe(false);
    expect(writeText).not.toHaveBeenCalled();

    // Sélection à cheval sur un bloc et un paragraphe : pas un bloc.
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 2, first + 3)));
    expect(copy.call(editor)).toBe(false);

    // Diagramme sélectionné en entier : sa source.
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, blockPos(2))));
    expect(copy.call(editor)).toBe(true);
    await tick();
    expect(writeText).toHaveBeenLastCalledWith("flowchart LR\n  A --> B");
    expect(editor.getMarkdown()).toBe(DOC);
    expect(editor.isModified()).toBe(false);
  });

  it("le bouton suit le texte du bloc modifié", async () => {
    const pos = blockPos(1);
    view.dispatch(view.state.tr.insertText("// ", pos + 1));
    buttons()[1]?.click();
    await tick();
    expect(writeText).toHaveBeenLastCalledWith("// sans langage");
  });

  it("diagramme vide : pas de bouton", async () => {
    editor.load("```mermaid\n```\n");
    await tick();
    const tools = host.querySelector<HTMLElement>(".ml-diagram .ml-code-tools");
    expect(tools?.hidden).toBe(true);
  });
});
