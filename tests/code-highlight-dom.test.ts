// @vitest-environment jsdom
/**
 * 5.1 : coloration des blocs de code en mode formaté. Grammaires chargées à la
 * demande (seulement celles des langages présents), décorations sans HTML, le
 * document n'est jamais modifié. (Chaque fichier de test a son propre état de
 * modules : `requestedLanguages` part de zéro ici.)
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor } from "../src/editor/rich";
import { ensureLanguage, requestedLanguages } from "../src/editor/rich-code";
import { LANGUAGE_LOADERS, languageId } from "../src/editor/code-languages";
import type { EditorAdapter } from "../src/editor/types";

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

async function settle(): Promise<void> {
  for (let i = 0; i < 30; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

const DOC = [
  "```javascript",
  "function carre(x) { return x * x; } // c",
  "```",
  "",
  "```py",
  "def f(): pass",
  "```",
  "",
  "```ts",
  "const n: number = 1;",
  "```",
  "",
  "```brainfrak",
  "+++",
  "```",
  "",
  "```",
  "sans langage",
  "```",
  "",
  "```mermaid",
  "graph TD",
  "```",
  "",
  "```html",
  '<script>alert("non")</script><img src=x onerror="alert(1)">',
  "```",
  "",
].join("\n");

describe("5.1 : coloration des blocs de code", () => {
  it("ne charge que les grammaires des langages présents dans le document", async () => {
    expect(requestedLanguages.size).toBe(0);
    editor.load(DOC);
    await settle();
    expect([...requestedLanguages].sort()).toEqual(["javascript", "python", "typescript", "xml"]);
  });

  it("colore par des décorations, sans modifier le document ni compter une édition", async () => {
    editor.load(DOC);
    const revision = editor.revision;
    await Promise.all(["javascript", "python", "typescript", "xml"].map(ensureLanguage));
    await settle();
    const keyword = host.querySelector("pre .hljs-keyword");
    expect(keyword?.textContent).toBe("function");
    expect(host.querySelector("pre .hljs-comment")?.textContent).toBe("// c");
    expect(editor.revision).toBe(revision);
    expect(editor.getMarkdown()).toBe(DOC);
  });

  it("aucun HTML interprété : le code reste du texte, aucun script ni attribut d'événement", async () => {
    editor.load(DOC);
    await ensureLanguage("xml");
    await settle();
    expect(host.querySelector("script, [onerror]")).toBeNull();
    const html = [...host.querySelectorAll("pre")].find((pre) => pre.textContent.includes("alert"));
    expect(html?.textContent).toBe('<script>alert("non")</script><img src=x onerror="alert(1)">');
    expect(html?.querySelector(".hljs-tag, .hljs-name")).not.toBeNull();
  });

  it("une frappe dans un bloc le recolore ; langage inconnu ou absent : pas de couleurs", async () => {
    editor.load(DOC);
    await ensureLanguage("javascript");
    await settle();
    let start = -1;
    view.state.doc.descendants((node, pos) => {
      if (start === -1 && node.type.name === "code_block") start = pos + 1;
      return start === -1;
    });
    view.dispatch(view.state.tr.insertText("const a = 1;\n", start));
    await settle();
    const keywords = [...host.querySelectorAll("pre .hljs-keyword")].map((e) => e.textContent);
    expect(keywords).toContain("const");
    const plain = [...host.querySelectorAll("pre")].filter(
      (pre) => pre.textContent === "+++" || pre.textContent === "sans langage",
    );
    expect(plain).toHaveLength(2);
    for (const pre of plain) expect(pre.querySelector("[class*='hljs']")).toBeNull();
    // Depuis 5.3, le bloc `mermaid` s'affiche en diagramme, jamais colorié.
    expect(host.querySelectorAll(".ml-diagram")).toHaveLength(1);
    expect(host.querySelector(".ml-diagram [class*='hljs']")).toBeNull();
  });
});

describe("5.1 : langages reconnus", () => {
  it("noms et alias courants, casse ignorée, info complète tolérée", () => {
    expect(languageId("JavaScript")).toBe("javascript");
    expect(languageId("js")).toBe("javascript");
    expect(languageId('json title="config.json"')).toBe("json");
    expect(languageId("sh")).toBe("bash");
    expect(languageId("html")).toBe("xml");
    expect(languageId("brainfrak")).toBeNull();
    expect(languageId("")).toBeNull();
    expect(languageId("mermaid")).toBeNull();
    expect(languageId("constructor")).toBeNull(); // pas une clé héritée d'Object
  });

  it("chaque grammaire de la liste se charge et s'enregistre", async () => {
    for (const id of Object.keys(LANGUAGE_LOADERS)) await ensureLanguage(id);
    expect(requestedLanguages.size).toBe(Object.keys(LANGUAGE_LOADERS).length);
  });
});
