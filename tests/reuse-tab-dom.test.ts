// @vitest-environment jsdom
/**
 * H3 (recette, journal : `reuse=true tabMode=raw defaultMode=rich`) : un fichier
 * ouvert dans l'onglet vide réutilisé prend le mode par défaut, comme dans un nouvel
 * onglet, et non le mode qu'avait cet onglet vide. Décision sur le contenu AVANT le
 * chargement ; message si l'on reste en brut alors que le formaté était voulu.
 * Un fichier DÉJÀ ouvert garde le mode de son onglet (voulu, non modifié).
 */
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import type { EditorMode } from "../src/editor/types";
import { createTabsFixture, opened, type TabsFixture } from "./helpers/tabs";

const PLAIN = "# Ordinaire\n\nTexte sans risque.\n";
const RISKY = "---\ntitle: x\n---\n\nTexte\n";

async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((resolve) => setTimeout(resolve, 0));
}

let fx: TabsFixture | null = null;
afterEach(() => {
  fx?.destroy();
  fx = null;
});

/** Mode par défaut modifiable (comme le panneau de paramètres), onglet de départ vide. */
function start(defaultMode: EditorMode): { fx: TabsFixture; richContent: string[] } {
  const richContent: string[] = [];
  fx = createTabsFixture({ defaultMode, onRichContent: (md) => richContent.push(md) });
  return { fx, richContent };
}

describe("H3 : onglet vide réutilisé et mode par défaut", () => {
  it("défaut « formaté », onglet vide en brut : un fichier ordinaire s'ouvre en formaté", async () => {
    const { fx } = start("rich");
    const first = fx.workspace.active;
    expect(first.session.mode).toBe("raw");
    fx.disk.toOpen = [opened(1, PLAIN)];
    const tab = await fx.workspace.open();
    await settle();
    expect(tab).toBe(first); // réutilisé
    expect(tab?.session.mode).toBe("rich");
    expect(tab?.store.state.mode).toBe("rich");
    expect(tab?.session.getMarkdown()).toBe(PLAIN);
    expect(fx.infoMessages()).toEqual([]);
  });

  it("défaut « formaté », onglet vide en brut : un fichier à risque reste en brut AVEC le message, sans passer par Milkdown", async () => {
    const { fx, richContent } = start("rich");
    fx.disk.toOpen = [opened(1, RISKY)];
    const tab = await fx.workspace.open();
    await settle();
    expect(tab?.session.mode).toBe("raw");
    expect(fx.infoMessages()).toHaveLength(1);
    expect(fx.infoMessages()[0]).toContain(t.mode.openedInRaw);
    expect(richContent).not.toContain(RISKY);
  });

  it("défaut « brut », onglet vide passé en formaté : le fichier s'ouvre en brut, sans message ni analyse par Milkdown", async () => {
    const { fx, richContent } = start("raw");
    const first = fx.workspace.active;
    await first.modes.switchTo("rich");
    expect(first.session.mode).toBe("rich");
    fx.disk.toOpen = [opened(1, PLAIN)];
    const tab = await fx.workspace.open();
    await settle();
    expect(tab).toBe(first);
    expect(tab?.session.mode).toBe("raw");
    expect(fx.infoMessages()).toEqual([]);
    expect(richContent).not.toContain(PLAIN);
  });

  it("fichier déjà ouvert : son onglet garde son mode (inchangé)", async () => {
    const { fx } = start("rich");
    fx.disk.toOpen = [opened(1, PLAIN)];
    const tab = await fx.workspace.open();
    await settle();
    expect(tab?.session.mode).toBe("rich");
    await tab?.modes.switchTo("raw");
    fx.disk.toOpen = [{ kind: "alreadyOpen", docId: 1 }];
    const again = await fx.workspace.open();
    await settle();
    expect(again).toBe(tab);
    expect(again?.session.mode).toBe("raw");
  });
});
