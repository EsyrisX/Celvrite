// @vitest-environment jsdom
/**
 * Fidélité du mode formaté sur le corpus `tests/fixtures/` (toute la syntaxe).
 *
 * Pour chaque `NOM.md` :
 * 1. bascule SANS édition (brut -> formaté -> brut, et enregistrement en mode
 *    formaté) : aucun octet modifié ;
 * 2. passage AVEC édition : le résultat est exactement `NOM.rich.md` (fichier de
 *    référence relu à la main ; les normalisations sont listées dans
 *    `tests/fixtures/README.md`) ;
 * 3. le résultat est stable : le repasser dans le mode formaté ne change plus rien.
 *
 * Régénérer les fichiers de référence après une mise à jour de Milkdown :
 *   UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts
 * puis relire le diff et mettre à jour le README des normalisations.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createRawEditor } from "../src/editor/raw";
import { createRichEditor, richRoundTrip } from "../src/editor/rich";
import { DocumentSession } from "../src/state/session";

const DIR = join(import.meta.dirname, "fixtures");
const UPDATE = process.env.UPDATE_FIXTURES === "1";
const names = readdirSync(DIR)
  .filter((f) => f.endsWith(".md") && !f.endsWith(".rich.md") && f !== "README.md")
  .sort();

const read = (file: string): string => readFileSync(join(DIR, file), "utf8");

function makeSession(): { session: DocumentSession; cleanup: () => void } {
  const host = document.createElement("div");
  document.body.append(host);
  const raw = createRawEditor(host);
  const session = new DocumentSession(raw, () => createRichEditor(host));
  return {
    session,
    cleanup: () => {
      host.remove();
    },
  };
}

describe.each(names)("%s", (name) => {
  const source = read(name);
  const goldenFile = name.replace(/\.md$/, ".rich.md");

  it("bascule sans édition : 0 octet modifié", async () => {
    const { session, cleanup } = makeSession();
    session.load(source);
    await session.setMode("rich");
    expect(session.snapshot().content).toBe(source);
    expect(session.isModified()).toBe(false);
    await session.setMode("raw");
    expect(session.getMarkdown()).toBe(source);
    await session.setMode("rich");
    await session.setMode("raw");
    expect(session.snapshot().content).toBe(source);
    expect(session.isModified()).toBe(false);
    cleanup();
  });

  it("avec édition : normalisations attendues (fichier .rich.md)", async () => {
    const output = await richRoundTrip(source);
    if (UPDATE) writeFileSync(join(DIR, goldenFile), output);
    expect(output).toBe(read(goldenFile));
  });

  it("le résultat normalisé est stable", async () => {
    const once = await richRoundTrip(source);
    expect(await richRoundTrip(once)).toBe(once);
  });
});
