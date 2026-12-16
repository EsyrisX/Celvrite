// @vitest-environment jsdom
/**
 * G2 / G3 (recette 4.42) : enchaînement réel du démarrage avec le mode par défaut
 * « formaté ». L'onglet de départ bascule vers le formaté pendant que Milkdown se
 * charge (ici retenu volontairement, comme une fenêtre masquée ou une machine
 * lente), et l'utilisateur ouvre un fichier qui atterrit dans CET onglet
 * (onglet vide réutilisé). La décision pour le fichier ne doit dépendre ni de la
 * bascule en cours, ni de la fin du chargement de Milkdown.
 *
 * Câblage : `createTabFactory`, le même que `main.ts` (beforeDocumentLoad,
 * onDocumentLoaded, notificateur réel, effacement des messages).
 */
import { afterEach, describe, expect, it } from "vitest";
import { t } from "../src/i18n";
import { RICH_MODE_SIZE_LIMIT } from "../src/commands/mode";
import { createTabsFixture, opened, type TabsFixture } from "./helpers/tabs";

const RISKY = "---\ntitle: secret-du-front-matter\n---\n\nTexte\n";
const BIG = `# Gros\n\n${"Ligne de texte assez longue pour remplir. ".repeat(3000)}\n`;
const PLAIN = "# Ordinaire\n\nTexte sans risque.\n";

/** Laisse passer toutes les tâches en attente (promesses, temporisations à 0). */
async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

interface Startup {
  fx: TabsFixture;
  richContent: string[];
  release(): void;
}

/** Démarre comme main.ts : mode par défaut formaté, Milkdown retenu. */
function startSlowly(): Startup {
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const richContent: string[] = [];
  const fx = createTabsFixture({
    defaultMode: "rich",
    holdRich: () => gate,
    onRichContent: (md) => richContent.push(md),
  });
  // main.ts : onglet de départ, même règle que les nouveaux onglets.
  void fx.workspace.active.modes.applyDefaultMode("rich");
  return { fx, richContent, release };
}

let current: TabsFixture | null = null;
afterEach(() => {
  current?.destroy();
  current = null;
});

describe("G2 : fichier ouvert pendant la bascule de démarrage (onglet réutilisé)", () => {
  it.each([
    ["front matter", RISKY],
    ["gros fichier", BIG],
  ])(
    "%s : brut et message, SANS attendre Milkdown ; Milkdown ne l'analyse jamais",
    async (_name, content) => {
      if (content === BIG) expect(BIG.length).toBeGreaterThan(RICH_MODE_SIZE_LIMIT);
      const { fx, richContent, release } = startSlowly();
      current = fx;
      const startTab = fx.workspace.active;
      fx.disk.toOpen = [opened(1, content)];

      // Milkdown n'est PAS encore chargé : l'ouverture doit aboutir quand même.
      const tab = await fx.workspace.open();
      await settle();
      expect(tab).toBe(startTab); // onglet de départ réutilisé
      expect(tab?.session.mode).toBe("raw");
      expect(tab?.store.state.mode).toBe("raw");
      expect(tab?.session.getMarkdown()).toBe(content);
      expect(fx.infoMessages()).toHaveLength(1);
      expect(fx.infoMessages()[0]).toContain(t.mode.openedInRaw);

      // La bascule de démarrage se termine maintenant : elle ne doit rien changer.
      release();
      await settle();
      expect(tab?.session.mode).toBe("raw");
      expect(tab?.store.state.mode).toBe("raw");
      expect(richContent).not.toContain(content);
      expect(fx.infoMessages()).toHaveLength(1);
    },
  );

  it("fichier ordinaire : formaté une fois Milkdown chargé (le mode par défaut est respecté)", async () => {
    const { fx, richContent, release } = startSlowly();
    current = fx;
    fx.disk.toOpen = [opened(1, PLAIN)];
    const tab = await fx.workspace.open();
    expect(tab?.session.mode).toBe("raw"); // Milkdown pas encore là
    release();
    await settle();
    expect(tab?.session.mode).toBe("rich");
    expect(tab?.store.state.mode).toBe("rich");
    expect(tab?.session.getMarkdown()).toBe(PLAIN);
    expect(richContent).toContain(PLAIN);
    expect(fx.infoMessages()).toEqual([]);
  });

  it("puis un fichier à risque dans un nouvel onglet : brut et message", async () => {
    const { fx, richContent, release } = startSlowly();
    current = fx;
    release();
    await settle();
    expect(fx.workspace.active.session.mode).toBe("rich");
    fx.disk.toOpen = [opened(1, RISKY), opened(2, BIG)];
    const first = await fx.workspace.open(); // onglet de départ réutilisé, déjà en formaté
    await settle();
    expect(first?.session.mode).toBe("raw");
    const second = await fx.workspace.open(); // nouvel onglet
    await settle();
    expect(second).not.toBe(first);
    expect(second?.session.mode).toBe("raw");
    expect(richContent.some((md) => md === RISKY || md === BIG)).toBe(false);
    expect(fx.infoMessages()).toHaveLength(1);
  });
});

describe("G3 : message d'information périmé", () => {
  it("disparaît quand un autre document est ouvert", async () => {
    const { fx, release } = startSlowly();
    current = fx;
    release();
    await settle();
    fx.disk.toOpen = [opened(1, RISKY), opened(2, PLAIN)];
    await fx.workspace.open();
    await settle();
    expect(fx.infoMessages()).toHaveLength(1);
    const plain = await fx.workspace.open();
    await settle();
    expect(plain?.session.mode).toBe("rich");
    expect(fx.infoMessages()).toEqual([]);
  });

  it("disparaît quand on change d'onglet ; les erreurs, elles, restent", async () => {
    const fx = createTabsFixture({ defaultMode: "rich" });
    current = fx;
    fx.disk.toOpen = [opened(1, PLAIN), opened(2, RISKY)];
    await fx.workspace.open();
    await settle();
    const risky = await fx.workspace.open();
    await settle();
    expect(risky?.session.mode).toBe("raw");
    expect(fx.infoMessages()).toHaveLength(1);
    fx.notify("panne simulée", "error");
    await fx.workspace.cycle(1);
    expect(fx.infoMessages()).toEqual([]);
    expect(fx.notices.querySelectorAll(".ml-notice--error")).toHaveLength(1);
  });
});

describe("G1 : journal de diagnostic", () => {
  it("décrit les décisions sans jamais contenir le texte du document", async () => {
    const { fx, release } = startSlowly();
    current = fx;
    fx.disk.toOpen = [opened(1, RISKY)];
    await fx.workspace.open();
    release();
    await settle();
    const journal = fx.logs.join("\n");
    expect(journal).toMatch(/mode\.applyDefaultMode .*requested=rich/);
    expect(journal).toMatch(/onglets\.ouvrir .*reuse=true/);
    expect(journal).toMatch(/mode\.prepareForContent .*wantsRich=true .*risks=\[frontMatter\]/);
    expect(journal).toMatch(/mode\.switch\.abandonnée/);
    expect(journal).toMatch(/mode\.message\.ouvert-en-brut/);
    // Aucun extrait du document.
    expect(journal).not.toContain("secret-du-front-matter");
    expect(journal).not.toContain("Texte");
  });
});

describe("G3 : un seul câblage des onglets", () => {
  it("main.ts fabrique ses onglets par createTabFactory, comme les tests", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const main = readFileSync(join(import.meta.dirname, "..", "src", "main.ts"), "utf8");
    expect(main).toMatch(/createTab = createTabFactory\(/);
    expect(main).not.toMatch(/new (ModeController|FileController)\(/);
    expect(main).toMatch(/clearInfoOnTabChange\(workspace/);
  });

  it("journal : permission accordée (commande log seule) et plugin enregistré en premier", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const caps = JSON.parse(
      readFileSync(
        join(import.meta.dirname, "..", "src-tauri", "capabilities", "default.json"),
        "utf8",
      ),
    ) as { permissions: string[] };
    expect(caps.permissions).toContain("log:default");
    const lib = readFileSync(join(import.meta.dirname, "..", "src-tauri", "src", "lib.rs"), "utf8");
    expect(lib.indexOf(".plugin(log_plugin())")).toBeLessThan(
      lib.indexOf(".plugin(tauri_plugin_dialog"),
    );
    expect(lib).toMatch(/max_file_size\(LOG_MAX_BYTES\)/);
  });
});
