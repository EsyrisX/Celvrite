// @vitest-environment jsdom
/**
 * P3 (0.3.0) : l'export PMD ne modifie jamais le document ni son état « enregistré »
 * (règle de 6.11), avec les vrais éditeurs, dans les deux modes, document modifié ou
 * non. L'écrivain ne reçoit que le texte (lecture seule) : contenu, « modifié »,
 * métadonnées, historique et mode restent identiques, et le fichier du document n'est
 * jamais écrit.
 */
import { afterEach, describe, expect, it } from "vitest";
import { producePmd } from "../src/export/pmd-writer";
import { loadPmdFace } from "../src/export/pmd-fonts";
import { createTabsFixture, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";

let fx: TabsFixture | null = null;
afterEach(() => {
  fx?.destroy();
  fx = null;
});

const settle = async (rounds = 20): Promise<void> => {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
};

describe("P3 : l'export PMD ne modifie jamais le document", () => {
  it.each(["raw", "rich"] as const)(
    "mode %s : document non modifié puis modifié : contenu, état « enregistré », historique intacts",
    async (mode) => {
      fx = createTabsFixture({ defaultMode: mode });
      fx.disk.toOpen.push(
        opened(1, "# Titre\n\nTexte avec $x$, un cœur et `code`.\n\n- [ ] tâche\n"),
      );
      const tab = await fx.workspace.open();
      if (!tab) throw new Error("ouverture");
      await tab.modes.applyDefaultMode(mode);
      await settle();
      expect(tab.session.mode).toBe(mode);
      const fixture = fx;
      const check = async (): Promise<void> => {
        const before = {
          markdown: tab.session.getMarkdown(),
          modified: tab.session.isModified(),
          stored: { ...tab.store.state },
          undo: tab.session.getActiveState().canUndo,
        };
        const result = await producePmd(
          { markdown: tab.session.getMarkdown(), name: "doc1.md", docId: tab.store.state.docId },
          { readImage: () => Promise.reject(new Error("aucune image")), loadFont: loadPmdFace },
        );
        expect(result.kind).toBe("file");
        expect(tab.session.getMarkdown()).toBe(before.markdown);
        expect(tab.session.isModified()).toBe(before.modified);
        expect(tab.store.state).toEqual(before.stored);
        expect(tab.session.getActiveState().canUndo).toBe(before.undo);
        expect(tab.session.mode).toBe(mode);
      };
      await check();
      expect(tab.session.isModified()).toBe(false);
      typeAtEnd(fixture, tab, " ajout");
      expect(tab.session.isModified()).toBe(true);
      await check();
      expect(tab.session.isModified()).toBe(true);
      expect(fixture.disk.saves).toHaveLength(0);
    },
    30_000,
  );
});
