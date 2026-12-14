// @vitest-environment jsdom
/**
 * Mesure (optionnelle) du coût du mode formaté selon la taille du document,
 * qui a servi à fixer `RICH_MODE_SIZE_LIMIT`. Ignorée par défaut (lente et
 * gourmande en mémoire). Lancer avec :
 *   BENCH=1 pnpm vitest run tests/perf-rich.test.ts --reporter=verbose
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "vitest";
import { Editor, parserCtx, rootCtx, serializerCtx } from "@milkdown/kit/core";
import { commonmark } from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { createRichEditor } from "../src/editor/rich";

const base = ["01-basics.md", "02-lists.md", "03-blocks.md", "07-footnotes.md"]
  .map((f) => readFileSync(join(import.meta.dirname, "fixtures", f), "utf8"))
  .join("\n\n");

it.runIf(process.env.BENCH === "1")(
  "coût du mode formaté selon la taille",
  async () => {
    const headless = await Editor.make()
      .config((c) => {
        c.set(rootCtx, document.createElement("div"));
      })
      .use(commonmark)
      .use(gfm)
      .create();
    const parse = (m: string) => headless.action((c) => c.get(parserCtx)(m));
    const serialize = (d: ReturnType<typeof parse>) =>
      headless.action((c) => c.get(serializerCtx)(d));
    serialize(parse(base)); // échauffement du compilateur JavaScript

    const host = document.createElement("div");
    document.body.append(host);
    const editor = await createRichEditor(host);
    editor.load(base);
    for (const kb of [25, 50, 100, 200, 300]) {
      const md = base.repeat(Math.ceil((kb * 1024) / base.length)).slice(0, kb * 1024);
      let start = performance.now();
      const doc = parse(md);
      const parseMs = performance.now() - start;
      start = performance.now();
      serialize(doc);
      const serializeMs = performance.now() - start;
      start = performance.now();
      editor.load(md);
      const loadMs = performance.now() - start;
      console.log(
        `${kb} Ko : analyse ${parseMs.toFixed(0)} ms, sérialisation ${serializeMs.toFixed(0)} ms, chargement complet ${loadMs.toFixed(0)} ms`,
      );
    }
  },
  600_000,
);
