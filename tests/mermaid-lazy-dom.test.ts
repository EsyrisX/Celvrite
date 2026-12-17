// @vitest-environment jsdom
/**
 * 5.3 : Mermaid n'est chargé qu'à la rencontre d'un bloc `mermaid` (fichier à part :
 * chaque fichier de test a ses propres modules, donc Mermaid n'y est pas encore
 * chargé). Le paquet lui-même est vérifié par `scripts/check-bundle.mjs`.
 */
import { afterEach, beforeEach, expect, it } from "vitest";
import { createRichEditor } from "../src/editor/rich";
import { diagramsIdle, mermaidLoaded, pendingDiagrams } from "../src/editor/rich-mermaid";
import type { EditorAdapter } from "../src/editor/types";

let host: HTMLElement;
let editor: EditorAdapter;

beforeEach(async () => {
  host = document.createElement("div");
  document.body.append(host);
  editor = await createRichEditor(host, {});
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

it("document sans diagramme : Mermaid n'est pas chargé ; avec : il l'est", async () => {
  editor.load("Texte\n\n```js\nflowchart LR\n```\n\n$x$\n");
  await tick();
  await tick();
  expect(pendingDiagrams()).toBe(0);
  expect(mermaidLoaded()).toBe(false);
  editor.load("```mermaid\nflowchart LR\n  A --> B\n```\n");
  await tick();
  await diagramsIdle();
  expect(mermaidLoaded()).toBe(true);
  expect(host.querySelector("img.ml-diagram__image")).not.toBeNull();
});
