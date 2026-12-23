// @vitest-environment jsdom
/**
 * P4 : le langage Markdown du mode brut (lang-markdown, qui importe HTML, CSS et
 * JavaScript) est dans un fichier à part, chargé par `main.ts` avant la création des
 * éditeurs. Coloration et analyse identiques à avant ; un échec de chargement laisse
 * l'éditeur utilisable (texte sans coloration) et donne un message.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { ensureSyntaxTree } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { createRawEditor } from "../src/editor/raw";
import { currentRawLanguage } from "../src/editor/raw-language-loader";
import { fr } from "../src/i18n/fr";

const read = (...p: string[]): string =>
  readFileSync(join(import.meta.dirname, "..", ...p), "utf8");

const SAMPLE = [
  "# Title",
  "",
  "Some **bold**, *italic*, ~~gone~~ and `code`, a [link](https://example.com).",
  "",
  '<div class="note">raw <b>HTML</b></div>',
  "",
  "<style>p { color: red; }</style>",
  "<script>let answer = 42;</script>",
  "",
  "- [x] task",
  "",
  "| a | b |",
  "| - | - |",
  "| 1 | 2 |",
  "",
  "```js",
  "const x = 1;",
  "```",
].join("\n");

/** Nœuds de l'arbre de syntaxe (nom et position), dans l'ordre. */
function nodesOf(state: EditorState): string[] {
  const tree = ensureSyntaxTree(state, state.doc.length, 5000);
  const out: string[] = [];
  tree?.iterate({
    enter: (node) => {
      out.push(`${node.name}:${String(node.from)}-${String(node.to)}`);
    },
  });
  return out;
}

describe("P4 : langage du mode brut chargé à part", () => {
  it("aucun import statique de lang-markdown dans raw.ts ; main.ts l'attend avant les éditeurs", () => {
    const raw = read("src", "editor", "raw.ts");
    expect(raw).not.toMatch(/from "@codemirror\/lang-markdown"/u);
    const main = read("src", "main.ts");
    const load = main.indexOf("await loadRawLanguage()");
    expect(load).toBeGreaterThan(0);
    expect(main.indexOf("createTabFactory(")).toBeGreaterThan(load);
    expect(main).toContain("t.loading.failed(t.loading.rawLanguage)");
  });

  it("même analyse qu'avec lang-markdown directement (coloration inchangée), HTML compris", () => {
    expect(currentRawLanguage()).not.toBeNull();
    const host = document.createElement("div");
    document.body.append(host);
    const editor = createRawEditor(host);
    editor.load(SAMPLE);
    const view = EditorView.findFromDOM(host);
    if (!view) throw new Error("vue introuvable");
    const reference = EditorState.create({
      doc: SAMPLE,
      extensions: [markdown({ base: markdownLanguage })],
    });
    const actual = nodesOf(view.state);
    expect(actual).toEqual(nodesOf(reference));
    expect(actual.some((n) => n.startsWith("HTMLBlock:"))).toBe(true);
    expect(actual.some((n) => n.startsWith("Table:"))).toBe(true);
    host.remove();
  });
});

describe("P4 : échec du chargement", () => {
  it("l'éditeur reste utilisable sans coloration ; un nouvel essai réussit", async () => {
    vi.resetModules();
    const loader = await import("../src/editor/raw-language-loader");
    const rawModule = await import("../src/editor/raw");
    await expect(
      loader.loadRawLanguage(() => Promise.reject(new Error("fichier manquant"))),
    ).rejects.toThrow("fichier manquant");
    expect(loader.currentRawLanguage()).toBeNull();
    const host = document.createElement("div");
    document.body.append(host);
    const editor = rawModule.createRawEditor(host);
    editor.load("# Titre\n");
    editor.setMarkdown("# Titre modifié\n", { resetHistory: false });
    expect(editor.getMarkdown()).toBe("# Titre modifié\n");
    // Nouvel essai : le vrai fichier se charge.
    await loader.loadRawLanguage();
    expect(loader.currentRawLanguage()).not.toBeNull();
    host.remove();
  });

  it("message clair, dans les deux langues", () => {
    expect(fr.loading.failed(fr.loading.rawLanguage)).toBe(
      "Impossible de charger la coloration du mode brut. Vos documents ne sont pas touchés ; réessayez, ou redémarrez Celvrite.",
    );
  });
});
