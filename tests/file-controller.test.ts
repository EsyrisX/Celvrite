import { beforeEach, describe, expect, it, vi } from "vitest";
import { FileController } from "../src/commands/file";
import type { EditorAdapter, EditorSnapshot } from "../src/editor/types";
import type { FileApi, OpenedFile, UnsavedChoice } from "../src/ipc";
import { DocumentStore } from "../src/state/document";

/** Faux éditeur : un simple texte et un numéro de version comme repère. */
class FakeEditor implements EditorAdapter {
  content = "";
  version = 0;
  savedVersion = 0;
  #listener: (modified: boolean) => void = () => undefined;

  type(text: string): void {
    this.content += text;
    this.version += 1;
    this.#listener(this.version !== this.savedVersion);
  }
  snapshot(): EditorSnapshot {
    return { content: this.content, marker: this.version };
  }
  load(content: string): void {
    this.content = content;
    this.version += 1;
    this.savedVersion = this.version;
    this.#listener(false);
  }
  markSaved(marker: unknown): void {
    this.savedVersion = marker as number;
    this.#listener(this.version !== this.savedVersion);
  }
  onModifiedChange(cb: (modified: boolean) => void): void {
    this.#listener = cb;
  }
  focus(): void {
    /* rien */
  }
  destroy(): void {
    /* rien */
  }
}

function fakeApi(overrides: Partial<FileApi> = {}): FileApi {
  return {
    openDialog: vi.fn<FileApi["openDialog"]>().mockResolvedValue(null),
    save: vi.fn<FileApi["save"]>().mockResolvedValue(undefined),
    saveAs: vi.fn<FileApi["saveAs"]>().mockResolvedValue(null),
    askUnsavedChanges: vi.fn<FileApi["askUnsavedChanges"]>().mockResolvedValue("cancel"),
    ...overrides,
  };
}

const crlfFile: OpenedFile = {
  path: "/docs/notes.md",
  content: "# Notes\n",
  lineEnding: "crlf",
  hasBom: true,
};

describe("FileController", () => {
  let editor: FakeEditor;
  let store: DocumentStore;
  let errors: string[];

  beforeEach(() => {
    editor = new FakeEditor();
    store = new DocumentStore();
    errors = [];
  });

  const make = (api: FileApi): FileController =>
    new FileController({ api, editor, store, notifyError: (m) => errors.push(m) });

  it("ouvre un fichier et mémorise ses métadonnées", async () => {
    const api = fakeApi({ openDialog: vi.fn().mockResolvedValue(crlfFile) });
    await make(api).open();
    expect(editor.content).toBe("# Notes\n");
    expect(store.state).toMatchObject({ path: "/docs/notes.md", lineEnding: "crlf", hasBom: true });
    expect(store.state.modified).toBe(false);
  });

  it("suit l'état modifié et le remet à zéro après enregistrement", async () => {
    const api = fakeApi({ openDialog: vi.fn().mockResolvedValue(crlfFile) });
    const ctl = make(api);
    await ctl.open();
    editor.type("texte");
    expect(store.state.modified).toBe(true);

    expect(await ctl.save()).toBe(true);
    expect(api.save).toHaveBeenCalledWith("/docs/notes.md", {
      content: "# Notes\ntexte",
      lineEnding: "crlf",
      hasBom: true,
    });
    expect(store.state.modified).toBe(false);
  });

  it("reste « modifié » si on a tapé pendant l'enregistrement", async () => {
    let finishSave: () => void = () => undefined;
    const api = fakeApi({
      openDialog: vi.fn().mockResolvedValue(crlfFile),
      save: vi.fn(
        () =>
          new Promise<void>((resolve) => {
            finishSave = resolve;
          }),
      ),
    });
    const ctl = make(api);
    await ctl.open();
    editor.type("a");
    const saving = ctl.save();
    await Promise.resolve();
    editor.type("b"); // frappe pendant l'écriture disque
    finishSave();
    await saving;
    expect(store.state.modified).toBe(true);
  });

  it("un document sans chemin passe par « Enregistrer sous »", async () => {
    const api = fakeApi({ saveAs: vi.fn().mockResolvedValue("/docs/nouveau.md") });
    const ctl = make(api);
    editor.type("Bonjour");
    expect(await ctl.save()).toBe(true);
    expect(api.saveAs).toHaveBeenCalledWith("Sans titre.md", {
      content: "Bonjour",
      lineEnding: "lf",
      hasBom: false,
    });
    expect(store.state.path).toBe("/docs/nouveau.md");
    expect(store.state.modified).toBe(false);
  });

  it("annuler « Enregistrer sous » ne change rien", async () => {
    const ctl = make(fakeApi());
    editor.type("x");
    expect(await ctl.saveAs()).toBe(false);
    expect(store.state.path).toBeNull();
    expect(store.state.modified).toBe(true);
  });

  it.each<[UnsavedChoice, boolean]>([
    ["cancel", false],
    ["discard", true],
  ])("fermeture avec modifications, choix %s => %s", async (choice, expected) => {
    const api = fakeApi({ askUnsavedChanges: vi.fn().mockResolvedValue(choice) });
    const ctl = make(api);
    editor.type("x");
    expect(await ctl.canClose()).toBe(expected);
    expect(api.askUnsavedChanges).toHaveBeenCalledWith("Sans titre");
  });

  it("choisir « Enregistrer » à la fermeture enregistre puis autorise la fermeture", async () => {
    const api = fakeApi({
      openDialog: vi.fn().mockResolvedValue(crlfFile),
      askUnsavedChanges: vi.fn().mockResolvedValue("save"),
    });
    const ctl = make(api);
    await ctl.open();
    editor.type("x");
    expect(await ctl.canClose()).toBe(true);
    expect(api.save).toHaveBeenCalledOnce();
  });

  it("pas de question si rien n'est modifié", async () => {
    const api = fakeApi();
    expect(await make(api).canClose()).toBe(true);
    expect(api.askUnsavedChanges).not.toHaveBeenCalled();
  });

  it("une erreur Rust est affichée et la fermeture est refusée", async () => {
    const api = fakeApi({
      openDialog: vi.fn().mockResolvedValue(crlfFile),
      askUnsavedChanges: vi.fn().mockResolvedValue("save"),
      save: vi.fn().mockRejectedValue({ kind: "permissionDenied", path: "/docs/notes.md" }),
    });
    const ctl = make(api);
    await ctl.open();
    editor.type("x");
    expect(await ctl.canClose()).toBe(false);
    expect(errors).toEqual(["Accès refusé : /docs/notes.md"]);
    expect(store.state.modified).toBe(true);
  });

  it("Nouveau vide l'éditeur et oublie le chemin", async () => {
    const api = fakeApi({ openDialog: vi.fn().mockResolvedValue(crlfFile) });
    const ctl = make(api);
    await ctl.open();
    await ctl.newFile();
    expect(editor.content).toBe("");
    expect(store.state).toMatchObject({ path: null, lineEnding: "lf", hasBom: false });
  });
});
