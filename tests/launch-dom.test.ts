// @vitest-environment jsdom
/**
 * 6.1 / 6.2 : fichiers reçus du système (arguments au démarrage, second lancement,
 * macOS). Sur le modèle de `startup-open-dom.test.ts` : démarrage en mode formaté
 * avec Milkdown retenu (fenêtre masquée, machine lente). Les fichiers suivent le
 * chemin de « Ouvrir » : décision de mode prise sur le contenu (jeton G2), onglet de
 * départ réutilisé, onglet réactivé s'il est déjà ouvert, un argument illisible
 * donne un message sans empêcher les autres.
 *
 * 6.2 : un fichier reçu pendant une fermeture (question « Enregistrer ? »
 * affichée) attend que la question soit réglée, sans l'annuler ni la contourner.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createLaunchHandler } from "../src/commands/launch";
import type { LaunchItem, OpenOutcome } from "../src/ipc";
import { errorMessage } from "../src/ui/errors";
import { createTabsFixture, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";

const RISKY = "---\ntitle: secret-du-front-matter\n---\n\nTexte\n";
const PLAIN = "# Ordinaire\n\nTexte sans risque.\n";
const OTHER = "# Autre\n";

async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

/** Double de Rust : la file des fichiers reçus et `open_launched`. */
class FakeLaunch {
  waiting: LaunchItem[] = [];
  /** Réponse d'`open_launched` par identifiant (Error : rejet AppError). */
  outcomes = new Map<number, OpenOutcome | { kind: string; path: string }>();
  readonly opened: number[] = [];

  push(id: number, outcome: OpenOutcome | { kind: string; path: string }): void {
    this.waiting.push({ id, name: `f${String(id)}.md` });
    this.outcomes.set(id, outcome);
  }

  pending = (): Promise<LaunchItem[]> => {
    const items = this.waiting;
    this.waiting = [];
    return Promise.resolve(items);
  };

  open = (id: number): Promise<OpenOutcome> => {
    this.opened.push(id);
    const outcome = this.outcomes.get(id);
    this.outcomes.delete(id);
    if (outcome === undefined || !("docId" in outcome || outcome.kind === "tooLarge")) {
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- objet AppError, comme Tauri
      return Promise.reject(outcome ?? { kind: "unknownPendingOpen", path: "" });
    }
    return Promise.resolve(outcome as OpenOutcome);
  };
}

interface Startup {
  fx: TabsFixture;
  launch: FakeLaunch;
  drain: () => Promise<void>;
  richContent: string[];
  release(): void;
}

/** Démarre comme main.ts (mode formaté, Milkdown retenu), avec la file des fichiers reçus. */
function start(): Startup {
  let release = (): void => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const richContent: string[] = [];
  const launch = new FakeLaunch();
  const fx = createTabsFixture({
    defaultMode: "rich",
    holdRich: () => gate,
    onRichContent: (md) => richContent.push(md),
    openLaunched: launch.open,
  });
  void fx.workspace.active.modes.applyDefaultMode("rich");
  const drain = createLaunchHandler({
    api: { pending: launch.pending },
    open: (id) => fx.workspace.openLaunched(id),
    notifyError: (m) => fx.errors.push(m),
  });
  return { fx, launch, drain, richContent, release };
}

let current: TabsFixture | null = null;
afterEach(() => {
  current?.destroy();
  current = null;
});

describe("6.1 : fichiers reçus au démarrage", () => {
  it("plusieurs fichiers, un illisible, un en double : tous traités, Milkdown jamais attendu", async () => {
    const { fx, launch, drain, richContent, release } = start();
    current = fx;
    const startTab = fx.workspace.active;
    const missing = { kind: "notFound", path: "/absent.md" };
    launch.push(1, opened(1, RISKY));
    launch.push(2, missing);
    launch.push(3, opened(3, PLAIN));
    launch.push(4, { kind: "alreadyOpen", docId: 1 });

    // Milkdown n'est PAS chargé : le premier fichier (onglet de départ réutilisé)
    // et l'argument illisible sont traités sans l'attendre.
    const draining = drain();
    await settle();
    expect(launch.opened.slice(0, 3)).toEqual([1, 2, 3]);
    expect(fx.workspace.tabs[0]).toBe(startTab);
    expect(startTab.session.getMarkdown()).toBe(RISKY);
    expect(startTab.session.mode).toBe("raw");
    // Message « ouvert en brut » affiché (puis effacé par l'ouverture suivante,
    // comme tout message d'information périmé, G3).
    expect(fx.logs.join("\n")).toMatch(/mode\.message\.ouvert-en-brut/);
    // L'argument illisible : un message clair, avec le chemin.
    expect(fx.errors).toEqual([errorMessage(missing)]);
    expect(fx.errors[0]).toContain("/absent.md");

    // Fin du chargement de Milkdown : les suivants s'ouvrent dans de nouveaux
    // onglets (le mode par défaut d'un nouvel onglet attend Milkdown).
    release();
    await draining;
    await settle();
    expect(launch.opened).toEqual([1, 2, 3, 4]);
    const [first, second] = fx.workspace.tabs;
    expect(fx.workspace.tabs).toHaveLength(2);
    expect(second?.session.getMarkdown()).toBe(PLAIN);
    expect(second?.session.mode).toBe("rich");
    // Le fichier en double réactive son onglet, resté en brut.
    expect(fx.workspace.active).toBe(first);
    expect(first?.session.mode).toBe("raw");
    expect(fx.errors).toHaveLength(1);
    // Milkdown n'a jamais analysé le fichier à risque.
    expect(richContent).not.toContain(RISKY);
    expect(richContent).toContain(PLAIN);
  });

  it("chaque fichier n'est ouvert qu'une fois, dans l'ordre de réception, même avec des signaux rapprochés", async () => {
    const { fx, launch, drain, release } = start();
    current = fx;
    release();
    launch.push(1, opened(1, PLAIN));
    launch.push(2, opened(2, OTHER));
    // Démarrage : lecture de la file ET signal arrivé entre-temps.
    const a = drain();
    launch.push(3, opened(3, RISKY));
    const b = drain();
    const c = drain(); // signal sans nouveau fichier
    await Promise.all([a, b, c]);
    await settle();
    expect(launch.opened).toEqual([1, 2, 3]);
    expect(fx.workspace.tabs.map((tab) => tab.session.getMarkdown())).toEqual([
      PLAIN,
      OTHER,
      RISKY,
    ]);
  });

  it("sans `launches` (tests, autres câblages) : rien n'est ouvert", async () => {
    const fx = createTabsFixture();
    current = fx;
    expect(await fx.workspace.openLaunched(1)).toBeNull();
    expect(fx.workspace.tabs).toHaveLength(1);
  });

  it("main.ts : écoute AVANT de lire la file, ouvre par Workspace.openLaunched", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const main = readFileSync(join(import.meta.dirname, "..", "src", "main.ts"), "utf8");
    expect(main).toMatch(/open: \(id\) => workspace\.openLaunched\(id\)/);
    expect(main).toMatch(/\.onLaunch\([\s\S]*?\)\s*\.finally\(\(\) => \{\s*void openLaunched\(\);/);
    // Une question (gros fichier) attend que la fenêtre soit visible.
    expect(main).toMatch(/confirm: async \(name, size\) => \{\s*await revealed;/);
  });
});

/** Onglet actif modifié (au clavier, comme l'utilisateur). */
function modify(fx: TabsFixture): void {
  typeAtEnd(fx, fx.workspace.active, "modifié");
  expect(fx.workspace.active.store.state.modified).toBe(true);
}

describe("6.2 : fichier reçu pendant une fermeture", () => {
  it("fenêtre : il attend la réponse ; « Annuler » : il est ouvert ensuite, dans un nouvel onglet", async () => {
    const { fx, launch, release } = start();
    current = fx;
    release();
    await settle();
    modify(fx);
    let answer = (): void => undefined;
    fx.disk.questionGate = new Promise((resolve) => {
      answer = resolve;
    });
    fx.disk.answers = ["cancel"];
    launch.push(1, opened(1, PLAIN));

    const closing = fx.workspace.canCloseWindow();
    await settle();
    expect(fx.disk.asked).toHaveLength(1); // question affichée
    const opening = fx.workspace.openLaunched(1);
    await settle();
    // Pendant la question : rien n'est lu, aucun onglet ajouté ni activé.
    expect(launch.opened).toEqual([]);
    expect(fx.workspace.tabs).toHaveLength(1);
    expect(fx.logs.join("\n")).toMatch(/ouvrir\.reçu\.attend-fermeture/);

    answer();
    expect(await closing).toBe(false); // la fermeture n'est ni annulée ni contournée
    const tab = await opening;
    expect(launch.opened).toEqual([1]);
    expect(fx.workspace.tabs).toHaveLength(2);
    expect(tab?.session.getMarkdown()).toBe(PLAIN);
    // Le document modifié est intact.
    expect(fx.workspace.tabs[0]?.store.state.modified).toBe(true);
  });

  it("fenêtre : « Ne pas enregistrer » (elle se ferme) : le fichier n'est pas ouvert", async () => {
    const { fx, launch, release } = start();
    current = fx;
    release();
    await settle();
    modify(fx);
    let answer = (): void => undefined;
    fx.disk.questionGate = new Promise((resolve) => {
      answer = resolve;
    });
    fx.disk.answers = ["discard"];
    launch.push(1, opened(1, PLAIN));
    const closing = fx.workspace.canCloseWindow();
    await settle();
    const opening = fx.workspace.openLaunched(1);
    answer();
    expect(await closing).toBe(true);
    expect(await opening).toBeNull();
    expect(launch.opened).toEqual([]);
    expect(fx.logs.join("\n")).toMatch(/ouvrir\.reçu\.abandonné/);
  });

  it("onglet en cours de fermeture : le fichier attend, puis s'ouvre", async () => {
    const { fx, launch, release } = start();
    current = fx;
    release();
    await settle();
    modify(fx);
    const modified = fx.workspace.active;
    let answer = (): void => undefined;
    fx.disk.questionGate = new Promise((resolve) => {
      answer = resolve;
    });
    fx.disk.answers = ["discard"];
    launch.push(1, opened(1, OTHER));
    const closing = fx.workspace.closeTab(modified);
    await settle();
    const opening = fx.workspace.openLaunched(1);
    await settle();
    expect(launch.opened).toEqual([]);
    expect(fx.workspace.active).toBe(modified);
    answer();
    expect(await closing).toBe(true);
    const tab = await opening;
    expect(tab?.session.getMarkdown()).toBe(OTHER);
    expect(fx.workspace.tabs).toEqual([tab]);
  });
});
