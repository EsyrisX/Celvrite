/**
 * Commandes Fichier : nouveau, ouvrir, enregistrer, enregistrer sous,
 * et la confirmation avant de perdre des modifications.
 *
 * Toutes les dépendances sont injectées (API Rust, éditeur, store, affichage des
 * erreurs) : la logique se teste sans Tauri ni DOM.
 */
import type { EditorAdapter } from "../editor/types";
import type { FileApi, SaveRequest } from "../ipc";
import type { DocumentStore } from "../state/document";
import { t } from "../i18n";
import { displayName } from "../ui/title";
import { errorMessage } from "../ui/errors";

export interface FileControllerDeps {
  api: FileApi;
  editor: EditorAdapter;
  store: DocumentStore;
  notifyError: (message: string) => void;
}

export class FileController {
  readonly #deps: FileControllerDeps;
  /** Empêche deux opérations simultanées (ex. Ctrl+S tapé deux fois très vite). */
  #busy = false;

  constructor(deps: FileControllerDeps) {
    this.#deps = deps;
    deps.editor.onModifiedChange((modified) => {
      deps.store.update({ modified });
    });
  }

  async newFile(): Promise<void> {
    await this.#exclusive(async () => {
      if (!(await this.#confirmDiscard())) return;
      this.#deps.editor.load("");
      this.#deps.store.update({ path: null, lineEnding: "lf", hasBom: false, modified: false });
    });
  }

  async open(): Promise<void> {
    await this.#exclusive(async () => {
      if (!(await this.#confirmDiscard())) return;
      const file = await this.#deps.api.openDialog();
      if (file === null) return;
      this.#deps.editor.load(file.content);
      this.#deps.store.update({
        path: file.path,
        lineEnding: file.lineEnding,
        hasBom: file.hasBom,
        modified: false,
      });
    });
  }

  /** Renvoie `true` si le document a bien été enregistré. */
  async save(): Promise<boolean> {
    return (await this.#exclusive(() => this.#save())) ?? false;
  }

  async saveAs(): Promise<boolean> {
    return (await this.#exclusive(() => this.#saveAs())) ?? false;
  }

  /**
   * À appeler avant de fermer la fenêtre. Renvoie `true` si on peut fermer.
   * En cas d'erreur inattendue, on refuse la fermeture : mieux vaut une fenêtre
   * qui reste ouverte qu'un travail perdu.
   */
  async canClose(): Promise<boolean> {
    return (await this.#exclusive(() => this.#confirmDiscard())) ?? false;
  }

  // --- Implémentation -------------------------------------------------------

  async #exclusive<T>(action: () => Promise<T>): Promise<T | undefined> {
    if (this.#busy) return undefined;
    this.#busy = true;
    try {
      return await action();
    } catch (err) {
      this.#deps.notifyError(errorMessage(err));
      return undefined;
    } finally {
      this.#busy = false;
    }
  }

  #request(): { req: SaveRequest; marker: unknown } {
    const { content, marker } = this.#deps.editor.snapshot();
    const { lineEnding, hasBom } = this.#deps.store.state;
    return { req: { content, lineEnding, hasBom }, marker };
  }

  async #save(): Promise<boolean> {
    const { path } = this.#deps.store.state;
    if (path === null) return this.#saveAs();
    const { req, marker } = this.#request();
    await this.#deps.api.save(path, req);
    this.#deps.editor.markSaved(marker);
    return true;
  }

  async #saveAs(): Promise<boolean> {
    const state = this.#deps.store.state;
    const suggested = state.path === null ? `${t.untitled}.md` : displayName(state);
    const { req, marker } = this.#request();
    const newPath = await this.#deps.api.saveAs(suggested, req);
    if (newPath === null) return false;
    this.#deps.store.update({ path: newPath });
    this.#deps.editor.markSaved(marker);
    return true;
  }

  /** `true` = on peut continuer (rien à perdre, enregistré, ou abandon accepté). */
  async #confirmDiscard(): Promise<boolean> {
    const state = this.#deps.store.state;
    if (!state.modified) return true;
    const choice = await this.#deps.api.askUnsavedChanges(displayName(state));
    switch (choice) {
      case "save":
        return this.#save();
      case "discard":
        return true;
      case "cancel":
        return false;
    }
  }
}
