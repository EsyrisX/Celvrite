import { beforeEach, describe, expect, it, vi } from "vitest";
import { FileController } from "../src/commands/file";
import type { DocumentContent, EditorSnapshot } from "../src/editor/types";
import type { FileApi, OpenOutcome, OpenedFile, UnsavedChoice } from "../src/ipc";
import { DocumentStore } from "../src/state/document";

/** Faux contenu de document : un simple texte et un numéro de version comme repère. */
class FakeEditor implements DocumentContent {
  content = "";
  version = 0;
  savedVersion = 0;
  readonly #listeners = new Set<() => void>();

  #emit(): void {
    for (const l of this.#listeners) l();
  }
  type(text: string): void {
    this.content += text;
    this.version += 1;
    this.#emit();
  }
  snapshot(): EditorSnapshot {
    return { content: this.content, marker: this.version };
  }
  load(content: string): void {
    this.content = content;
    this.version += 1;
    this.savedVersion = this.version;
    this.#emit();
  }
  markSaved(marker: unknown): void {
    this.savedVersion = marker as number;
    this.#emit();
  }
  isModified(): boolean {
    return this.version !== this.savedVersion;
  }
  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  focus(): void {
    /* rien */
  }
}

function fakeApi(overrides: Partial<FileApi> = {}): FileApi {
  return {
    openDialog: vi.fn<FileApi["openDialog"]>().mockResolvedValue(null),
    save: vi.fn<FileApi["save"]>().mockResolvedValue(undefined),
    saveAs: vi.fn<FileApi["saveAs"]>().mockResolvedValue(null),
    release: vi.fn<FileApi["release"]>().mockResolvedValue(undefined),
    askUnsavedChanges: vi.fn<FileApi["askUnsavedChanges"]>().mockResolvedValue("cancel"),
    askUnsavedChangesMany: vi.fn<FileApi["askUnsavedChangesMany"]>().mockResolvedValue("cancel"),
    ...overrides,
  };
}

const crlfFile: OpenOutcome & OpenedFile = {
  kind: "opened",
  docId: 7,
  path: "/docs/notes.md",
  content: "# Notes\n",
  lineEnding: "crlf",
  hasBom: true,
  mixedLineEndings: false,
  loneCr: false,
};

/** « Ouvrir » vu de l'onglet : dialogue (faux) puis chargement dans l'onglet. */
async function openIn(ctl: FileController, api: FileApi): Promise<void> {
  const outcome = await api.openDialog();
  if (outcome?.kind === "opened") await ctl.adopt(outcome);
}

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
    await openIn(make(api), api);
    expect(editor.content).toBe("# Notes\n");
    expect(store.state).toMatchObject({
      docId: 7,
      path: "/docs/notes.md",
      lineEnding: "crlf",
      hasBom: true,
    });
    expect(store.state.modified).toBe(false);
  });

  it("suit l'état modifié et le remet à zéro après enregistrement", async () => {
    const api = fakeApi({ openDialog: vi.fn().mockResolvedValue(crlfFile) });
    const ctl = make(api);
    await openIn(ctl, api);
    editor.type("texte");
    expect(store.state.modified).toBe(true);

    expect(await ctl.save()).toBe(true);
    // P1 : on envoie l'identifiant attribué par Rust, jamais le chemin.
    expect(api.save).toHaveBeenCalledWith(7, {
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
    await openIn(ctl, api);
    editor.type("a");
    const saving = ctl.save();
    await Promise.resolve();
    editor.type("b"); // frappe pendant l'écriture disque
    finishSave();
    await saving;
    expect(store.state.modified).toBe(true);
  });

  it("un document sans chemin passe par « Enregistrer sous »", async () => {
    const api = fakeApi({
      saveAs: vi.fn().mockResolvedValue({ docId: 3, path: "/docs/nouveau.md" }),
    });
    const ctl = make(api);
    editor.type("Bonjour");
    expect(await ctl.save()).toBe(true);
    expect(api.saveAs).toHaveBeenCalledWith(null, "Sans titre.md", {
      content: "Bonjour",
      lineEnding: "lf",
      hasBom: false,
    });
    expect(store.state.path).toBe("/docs/nouveau.md");
    expect(store.state.docId).toBe(3);
    expect(store.state.modified).toBe(false);

    // L'enregistrement suivant réutilise l'identifiant reçu.
    editor.type("!");
    await ctl.save();
    expect(api.save).toHaveBeenCalledWith(3, expect.anything());
  });

  it("« Enregistrer sous » d'un fichier ouvert transmet son identifiant", async () => {
    const api = fakeApi({
      openDialog: vi.fn().mockResolvedValue(crlfFile),
      saveAs: vi.fn().mockResolvedValue({ docId: 7, path: "/docs/copie.md" }),
    });
    const ctl = make(api);
    await openIn(ctl, api);
    await ctl.saveAs();
    expect(api.saveAs).toHaveBeenCalledWith(7, "notes.md", expect.anything());
    expect(store.state).toMatchObject({ docId: 7, path: "/docs/copie.md" });
  });

  it("libère l'ancien document côté Rust quand on en ouvre un autre", async () => {
    const api = fakeApi({
      openDialog: vi
        .fn()
        .mockResolvedValueOnce(crlfFile)
        .mockResolvedValueOnce({ ...crlfFile, docId: 8, path: "/docs/autre.md" }),
    });
    const ctl = make(api);
    await openIn(ctl, api);
    expect(api.release).not.toHaveBeenCalled();
    await openIn(ctl, api);
    expect(api.release).toHaveBeenCalledWith(7);
    expect(store.state.docId).toBe(8);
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
    await openIn(ctl, api);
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
    await openIn(ctl, api);
    editor.type("x");
    expect(await ctl.canClose()).toBe(false);
    expect(errors).toEqual(["Accès refusé : /docs/notes.md"]);
    expect(store.state.modified).toBe(true);
  });

  it("fermer pendant un enregistrement attend sa fin au lieu d'être ignoré", async () => {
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
    await openIn(ctl, api);
    editor.type("x");
    const saving = ctl.save();
    const closing = ctl.canClose();
    let closeResult: boolean | undefined;
    void closing.then((r) => (closeResult = r));
    await Promise.resolve();
    await Promise.resolve();
    expect(closeResult).toBeUndefined(); // toujours en attente, pas refusé
    finishSave();
    await saving;
    // Enregistrement terminé, plus rien de modifié : fermeture autorisée sans question.
    expect(await closing).toBe(true);
    expect(api.askUnsavedChanges).not.toHaveBeenCalled();
  });

  it("deux demandes de fermeture simultanées ne posent qu'une question", async () => {
    let answer: (c: UnsavedChoice) => void = () => undefined;
    const api = fakeApi({
      askUnsavedChanges: vi.fn(
        () =>
          new Promise<UnsavedChoice>((resolve) => {
            answer = resolve;
          }),
      ),
    });
    const ctl = make(api);
    editor.type("x");
    const first = ctl.canClose();
    const second = ctl.canClose();
    await Promise.resolve();
    answer("discard");
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(api.askUnsavedChanges).toHaveBeenCalledOnce();
  });

  it("une erreur « document inconnu » est affichée en français", async () => {
    const api = fakeApi({
      openDialog: vi.fn().mockResolvedValue(crlfFile),
      save: vi.fn().mockRejectedValue({ kind: "unknownDocument", path: "", detail: "7" }),
    });
    const ctl = make(api);
    await openIn(ctl, api);
    editor.type("x");
    expect(await ctl.save()).toBe(false);
    expect(errors[0]).toContain("Enregistrer sous");
  });

  it("prévient après chaque document chargé, pas après une annulation", async () => {
    const loaded = vi.fn();
    const api = fakeApi({
      openDialog: vi.fn().mockResolvedValueOnce(crlfFile).mockResolvedValueOnce(null),
    });
    const ctl = new FileController({
      api,
      editor,
      store,
      notifyError: (m) => errors.push(m),
      onDocumentLoaded: loaded,
    });
    await openIn(ctl, api);
    await openIn(ctl, api); // dialogue annulé
    expect(loaded).toHaveBeenCalledTimes(1);
  });

  it("charger un fichier pendant un enregistrement de l'onglet est refusé (verrou par onglet)", async () => {
    let finish!: () => void;
    const api = fakeApi({
      save: vi.fn(
        () =>
          new Promise<void>((r) => {
            finish = r;
          }),
      ),
      openDialog: vi.fn().mockResolvedValue(crlfFile),
    });
    const ctl = make(api);
    await openIn(ctl, api);
    editor.type("x");
    const saving = ctl.save();
    expect(await ctl.adopt({ ...crlfFile, docId: 9 })).toBe(false);
    finish();
    expect(await saving).toBe(true);
    expect(store.state.docId).toBe(7);
  });
});
