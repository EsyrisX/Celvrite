import { beforeEach, describe, expect, it, vi } from "vitest";
import { ModeController, RICH_MODE_SIZE_LIMIT, type ModeSession } from "../src/commands/mode";
import type { EditorMode } from "../src/editor/types";
import type { ConfirmText, DialogApi } from "../src/ipc";
import { DocumentStore } from "../src/state/document";

class FakeSession implements ModeSession {
  mode: EditorMode = "raw";
  richLoaded = false;
  markdown = "# Simple\n";
  fail = false;
  setMode = vi.fn(async (mode: EditorMode) => {
    await Promise.resolve();
    if (this.fail) throw new Error("import impossible");
    this.richLoaded = true;
    this.mode = mode;
  });
  getMarkdown(): string {
    return this.markdown;
  }
  focus(): void {
    /* rien */
  }
}

let session: FakeSession;
let store: DocumentStore;
let confirm: ReturnType<typeof vi.fn<DialogApi["confirm"]>>;
let notices: { message: string; kind: string }[];
let loading: boolean[];
let ctl: ModeController;

function firstConfirmText(): ConfirmText {
  const call = confirm.mock.calls[0];
  if (!call) throw new Error("aucune confirmation demandée");
  return call[0];
}

beforeEach(() => {
  session = new FakeSession();
  store = new DocumentStore();
  confirm = vi.fn<DialogApi["confirm"]>().mockResolvedValue(true);
  notices = [];
  loading = [];
  ctl = new ModeController({
    session,
    store,
    dialogs: { confirm },
    notify: (message, kind) => notices.push({ message, kind }),
    onLoading: (l) => loading.push(l),
  });
});

describe("ModeController", () => {
  it("bascule sans question pour un document simple, avec indicateur au premier chargement", async () => {
    expect(await ctl.toggle()).toBe(true);
    expect(session.mode).toBe("rich");
    expect(store.state.mode).toBe("rich");
    expect(confirm).not.toHaveBeenCalled();
    expect(loading).toEqual([true, false]);
    expect(await ctl.toggle()).toBe(true);
    expect(store.state.mode).toBe("raw");
    expect(loading).toEqual([true, false]); // déjà chargé : pas d'indicateur
  });

  it("demande confirmation si le document contient un élément à risque", async () => {
    session.markdown = "---\ntitle: x\n---\n\n# T\n";
    confirm.mockResolvedValueOnce(false);
    expect(await ctl.toggle()).toBe(false);
    expect(session.mode).toBe("raw");
    const text = firstConfirmText();
    expect(text.message).toContain("front matter");
    expect(text.cancel).toBe("Rester en mode brut");
  });

  it("avertit pour les liens wiki", async () => {
    session.markdown = "Voir [[Page]]\n";
    confirm.mockResolvedValueOnce(false);
    await ctl.toggle();
    expect(firstConfirmText().message).toContain("liens wiki");
    expect(session.mode).toBe("raw");
  });

  it("ne redemande pas pour le même document après acceptation", async () => {
    session.markdown = "<b>html</b>\n";
    await ctl.toggle();
    await ctl.toggle();
    await ctl.toggle();
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("redemande après l'ouverture d'un autre document", async () => {
    session.markdown = "<b>html</b>\n";
    await ctl.toggle();
    await ctl.toggle(); // retour en brut
    await ctl.documentLoaded();
    await ctl.toggle();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("avertit au-delà du seuil de taille", async () => {
    session.markdown = "a".repeat(RICH_MODE_SIZE_LIMIT + 1);
    await ctl.toggle();
    const text = firstConfirmText();
    expect(text.message).toContain("volumineux");
  });

  it("un échec de chargement est signalé et laisse en mode brut", async () => {
    session.fail = true;
    expect(await ctl.toggle()).toBe(false);
    expect(notices[0]?.kind).toBe("error");
    expect(store.state.mode).toBe("raw");
    expect(loading).toEqual([true, false]);
  });

  it("ignore une seconde demande pendant une bascule en cours", async () => {
    const first = ctl.toggle();
    expect(await ctl.toggle()).toBe(false);
    await first;
    expect(session.setMode).toHaveBeenCalledOnce();
  });

  it("document à risque ouvert en mode formaté : repasse en brut et l'explique", async () => {
    await ctl.toggle();
    session.markdown = "[a]: https://x.y\n\n[lien][a]\n";
    await ctl.documentLoaded();
    expect(session.mode).toBe("raw");
    expect(notices[0]).toMatchObject({ kind: "info" });
    expect(notices[0]?.message).toContain("liens de référence");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("document simple ouvert en mode formaté : reste en mode formaté", async () => {
    await ctl.toggle();
    await ctl.documentLoaded();
    expect(session.mode).toBe("rich");
    expect(notices).toEqual([]);
  });
});
