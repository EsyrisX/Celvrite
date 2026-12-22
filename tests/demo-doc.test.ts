// @vitest-environment jsdom
/**
 * D3 : `docs/demo.md`, document de démonstration (toute la syntaxe prise en charge,
 * captures du README). Mêmes contrôles que les fichiers de `tests/fixtures/` :
 *
 * 1. règle 3 : bascule brut -> formaté -> brut SANS édition, et enregistrement en
 *    mode formaté : aucun octet modifié ;
 * 2. il s'ouvre en mode formaté sans avertissement (aucun élément mal restitué,
 *    sous le seuil de taille) ;
 * 3. le document est écrit sous la forme canonique du mode formaté : même APRÈS une
 *    édition, il est réécrit à l'identique (pas de fichier `.rich.md` séparé).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createRawEditor } from "../src/editor/raw";
import { createRichEditor, richRoundTrip } from "../src/editor/rich";
import { DocumentSession } from "../src/state/session";
import { detectRichModeRisks } from "../src/markdown/risks";

const source = readFileSync(join(import.meta.dirname, "..", "docs", "demo.md"), "utf8");

describe("D3 : docs/demo.md", () => {
  it("couvre toute la syntaxe prise en charge", () => {
    for (const [what, pattern] of [
      ["titres", /^## /mu],
      ["gras, italique, barré, code", /\*\*bold\*\*.*\*italic\*.*~~strikethrough~~.*`inline/su],
      ["lien", /\]\(https:\/\/example\.com/u],
      ["lien automatique", /<https:\/\//u],
      ["citation imbriquée", /^> > /mu],
      ["liste imbriquée", /^ {4}- /mu],
      ["liste numérotée", /^1\. /mu],
      ["tâches", /^- \[x\] /mu],
      ["tableau aligné", /^\| :-+ \| :-+: \| -+: \|$/mu],
      ["code coloré", /^```(?:javascript|python|rust)$/mu],
      ["formule en ligne", /\$e\^\{i\\pi\} \+ 1 = 0\$/u],
      ["formule en bloc", /^\$\$$/mu],
      ["Mermaid", /^```mermaid$/mu],
      ["image locale", /!\[[^\]]+\]\(images\/landscape\.svg\)/u],
      ["note de bas de page", /^\[\^long\]: /mu],
      ["ligne horizontale", /^\*\*\*$/mu],
    ] as const) {
      expect(source, what).toMatch(pattern);
    }
  });

  it("s'ouvre en mode formaté sans avertissement", () => {
    expect(detectRichModeRisks(source)).toEqual([]);
    expect(source.length).toBeLessThan(102_400);
  });

  it("règle 3 : bascule sans édition, 0 octet modifié", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const session = new DocumentSession(createRawEditor(host), () => createRichEditor(host));
    session.load(source);
    await session.setMode("rich");
    expect(session.snapshot().content).toBe(source);
    expect(session.isModified()).toBe(false);
    await session.setMode("raw");
    expect(session.getMarkdown()).toBe(source);
    expect(session.isModified()).toBe(false);
    host.remove();
  });

  it("forme canonique : réécrit à l'identique même après une édition", async () => {
    expect(await richRoundTrip(source)).toBe(source);
  });
});
