/**
 * Bascules pendant un chargement asynchrone (A1) et ordre « décider du mode,
 * puis charger » (A2), avec une vraie `DocumentSession` et de faux éditeurs.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FileController } from "../src/commands/file";
import { ModeController, RICH_MODE_SIZE_LIMIT } from "../src/commands/mode";
import type { DialogApi, FileApi, OpenedFile } from "../src/ipc";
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

describe("A2 : décider du mode avant de charger le contenu dans l'éditeur formaté", () => {
  const BIG = `# Gros\n\n${"Ligne de texte assez longue pour grossir le fichier.\n".repeat(3000)}`;

  async function setupRichWithFiles(content: string) {
    session.load(SIMPLE);
    const switching = ctl.switchTo("rich");
    await flush();
    releaseRich();
    await switching;
    expect(session.mode).toBe("rich");
    const callsBefore = rich.setMarkdownCalls.length;
    const file: OpenedFile = {
      docId: 1,
      path: "/docs/fichier.md",
      content,
      lineEnding: "lf",
      hasBom: false,
      mixedLineEndings: false,
      loneCr: false,
    };
    const api: FileApi = {
      openDialog: vi.fn(),
      save: vi.fn(),
      saveAs: vi.fn(),
      release: vi.fn().mockResolvedValue(undefined),
      askUnsavedChanges: vi.fn(),
      askUnsavedChangesMany: vi.fn(),
    };
    const files = new FileController({
      api,
      editor: session,
      store,
      notifyError: () => undefined,
      beforeDocumentLoad: (markdown) => ctl.prepareForContent(markdown),
      onDocumentLoaded: () => {
        void ctl.documentLoaded();
      },
    });
    // « Ouvrir » vu de l'onglet (vide, en mode formaté) : chargement du fichier lu par Rust.
    return { open: () => files.adopt(file), callsBefore };
  }

  it("un fichier trop gros ouvert en mode formaté ne passe jamais par l'éditeur formaté", async () => {
    expect(BIG.length).toBeGreaterThan(RICH_MODE_SIZE_LIMIT);
    const { open, callsBefore } = await setupRichWithFiles(BIG);
    await open();
    await flush();
    const richCalls = rich.setMarkdownCalls.slice(callsBefore);
    expect(richCalls.some((c) => c.markdown === BIG)).toBe(false);
    expect(session.mode).toBe("raw");
    expect(session.getMarkdown()).toBe(BIG);
    expect(session.isModified()).toBe(false);
    // Le message d'information est toujours affiché.
    expect(notices).toHaveLength(1);
    expect(notices[0]?.message).toContain("volumineux");
  });

  it("un document à risque ouvert en mode formaté ne passe pas non plus par l'éditeur formaté", async () => {
    const { open, callsBefore } = await setupRichWithFiles(FRONT);
    await open();
    await flush();
    expect(rich.setMarkdownCalls.slice(callsBefore).some((c) => c.markdown === FRONT)).toBe(false);
    expect(session.mode).toBe("raw");
    expect(notices[0]?.message).toContain("front matter");
  });

  it("un document sans risque ouvert en mode formaté y reste", async () => {
    const { open } = await setupRichWithFiles("# Autre\n\nTexte.\n");
    await open();
    await flush();
    expect(session.mode).toBe("rich");
    expect(rich.getMarkdown()).toBe("# Autre\n\nTexte.\n");
    expect(notices).toEqual([]);
  });
});
