/**
 * Bascules pendant un chargement asynchrone (A1) et ordre « décider du mode,
 * puis charger » (A2), avec une vraie `DocumentSession` et de faux éditeurs.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModeController } from "../src/commands/mode";
import type { DialogApi } from "../src/ipc";
import { DocumentStore } from "../src/state/document";
import { DocumentSession } from "../src/state/session";
import { FakeAdapter } from "./helpers/fake-adapter";

const SIMPLE = "# Simple\n";
const FRONT = "---\ntitle: x\n---\n\n# Article\n";

let raw: FakeAdapter;
let rich: FakeAdapter;
let releaseRich: () => void;
let session: DocumentSession;
let store: DocumentStore;
let confirm: ReturnType<typeof vi.fn<DialogApi["confirm"]>>;
let notices: { message: string; kind: string }[];
let ctl: ModeController;

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => {
  raw = new FakeAdapter("raw");
  rich = new FakeAdapter("rich");
  releaseRich = () => undefined;
  // Chargement de Milkdown retardé : il ne se termine qu'à l'appel de `releaseRich`.
  const loader = () =>
    new Promise<FakeAdapter>((resolve) => {
      releaseRich = () => {
        resolve(rich);
      };
    });
  session = new DocumentSession(raw, loader);
  store = new DocumentStore();
  confirm = vi.fn<DialogApi["confirm"]>().mockResolvedValue(true);
  notices = [];
  ctl = new ModeController({
    session,
    store,
    dialogs: { confirm },
    notify: (message, kind) => notices.push({ message, kind }),
    onLoading: () => undefined,
  });
});

describe("A1 : document changé pendant le premier chargement du mode formaté", () => {
  it("ouverture d'un document à risque pendant le chargement : retour en brut avec message", async () => {
    session.load(SIMPLE);
    const switching = ctl.switchTo("rich"); // pas d'avertissement : document simple
    await flush();
    session.load(FRONT); // ouverture pendant le chargement de Milkdown
    await ctl.documentLoaded();
    releaseRich();
    await switching;
    await flush();
    expect(session.mode).toBe("raw");
    expect(store.state.mode).toBe("raw");
    expect(notices).toHaveLength(1);
    expect(notices[0]?.kind).toBe("info");
    expect(notices[0]?.message).toContain("front matter");
    expect(session.getMarkdown()).toBe(FRONT);
  });

  it("« Nouveau » pendant le chargement : document vide, reste en formaté, accord non hérité", async () => {
    session.load(FRONT);
    const switching = ctl.switchTo("rich"); // avertissement accepté pour FRONT
    await flush();
    expect(confirm).toHaveBeenCalledOnce();
    session.load(""); // « Nouveau » pendant le chargement
    await ctl.documentLoaded();
    releaseRich();
    await switching;
    await flush();
    expect(session.mode).toBe("rich");
    expect(notices).toEqual([]);
    // L'accord donné pour FRONT ne vaut pas pour un autre document.
    await ctl.switchTo("raw");
    session.load(FRONT);
    await ctl.documentLoaded();
    await ctl.switchTo("rich");
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});
