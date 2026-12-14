/**
 * Commandes Fichier : nouveau, ouvrir, enregistrer, enregistrer sous,
 * et la confirmation avant de perdre des modifications.
 *
 * Toutes les dépendances sont injectées (API Rust, éditeur, store, affichage des
 * erreurs) : la logique se teste sans Tauri ni DOM.
 */
import type { DocumentContent } from "../editor/types";
import type { DocId, FileApi, SaveRequest } from "../ipc";
import type { DocumentStore } from "../state/document";
import { t } from "../i18n";
import { displayName } from "../ui/title";
import { errorMessage } from "../ui/errors";

export interface FileControllerDeps {
  api: FileApi;
  /** Contenu du document : en pratique la `DocumentSession` (les deux éditeurs). */
  editor: DocumentContent;
  store: DocumentStore;
  notifyError: (message: string) => void;
  /**
   * Appelé avec le nouveau contenu juste AVANT de le charger dans l'éditeur
   * (« Nouveau », « Ouvrir »). Sert à quitter le mode formaté si ce contenu le
   * déconseille, avant que Milkdown ne doive l'analyser (A2).
   */
  beforeDocumentLoad?: (content: string) => Promise<void>;
  /** Appelé après « Nouveau » ou « Ouvrir » réussi (ex. vérifier le mode formaté). */
  onDocumentLoaded?: () => void;
}

export class FileController {
  readonly #deps: FileControllerDeps;
  /**
   * Opération en cours (dialogue, lecture, écriture), ou `null`. Une seule à la
   * fois : une commande lancée pendant une autre (ex. Ctrl+S tapé deux fois très
   * vite) est ignorée. La fermeture de la fenêtre, elle, attend (voir `canClose`).
   */
  #current: Promise<unknown> | null = null;
  /** Demande de fermeture en cours, partagée si l'utilisateur clique plusieurs fois. */
  #pendingClose: Promise<boolean> | null = null;

  constructor(deps: FileControllerDeps) {
    this.#deps = deps;
    // Le store ne notifie que si la valeur change : appeler `update` à chaque
    // frappe ne redessine le titre qu'au passage modifié <-> non modifié.
    deps.editor.onChange(() => {
      deps.store.update({ modified: deps.editor.isModified() });
    });
  }

  async newFile(): Promise<void> {
    await this.#exclusive(async () => {
      if (!(await this.#confirmDiscard())) return;
      const previous = this.#deps.store.state.docId;
      await this.#deps.beforeDocumentLoad?.("");
      this.#deps.editor.load("");
      this.#deps.store.update({
        docId: null,
        path: null,
        lineEnding: "lf",
        hasBom: false,
        modified: false,
      });
      this.#release(previous);
      this.#deps.onDocumentLoaded?.();
    });
  }

  async open(): Promise<void> {
    await this.#exclusive(async () => {
      if (!(await this.#confirmDiscard())) return;
      const file = await this.#deps.api.openDialog();
      if (file === null) return;
      const previous = this.#deps.store.state.docId;
      await this.#deps.beforeDocumentLoad?.(file.content);
      this.#deps.editor.load(file.content);
      this.#deps.store.update({
        docId: file.docId,
        path: file.path,
        lineEnding: file.lineEnding,
        hasBom: file.hasBom,
        modified: false,
      });
      this.#release(previous);
      this.#deps.onDocumentLoaded?.();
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
   *
   * Si une opération est en cours (enregistrement, dialogue), on attend sa fin
   * puis on traite la fermeture normalement, au lieu de l'ignorer sans rien dire.
   * Plusieurs demandes rapprochées partagent la même réponse (une seule question).
   * En cas d'erreur inattendue, on refuse la fermeture : mieux vaut une fenêtre
   * qui reste ouverte qu'un travail perdu.
   */
  canClose(): Promise<boolean> {
    this.#pendingClose ??= this.#closeWhenIdle().finally(() => {
      this.#pendingClose = null;
    });
    return this.#pendingClose;
  }

  // --- Implémentation -------------------------------------------------------

  async #closeWhenIdle(): Promise<boolean> {
    // Boucle : une autre commande a pu démarrer pendant qu'on attendait.
    while (this.#current !== null) await this.#current;
    return (await this.#exclusive(() => this.#confirmDiscard())) ?? false;
  }

  async #exclusive<T>(action: () => Promise<T>): Promise<T | undefined> {
    if (this.#current !== null) return undefined;
    const running = this.#guarded(action);
    this.#current = running;
    try {
      return await running;
    } finally {
      this.#current = null;
    }
  }

  /** Exécute l'action ; toute erreur est affichée et transformée en `undefined`. */
  async #guarded<T>(action: () => Promise<T>): Promise<T | undefined> {
    try {
      return await action();
    } catch (err) {
      this.#deps.notifyError(errorMessage(err));
      return undefined;
    }
  }

  /**
   * Prévient Rust qu'un document n'est plus affiché. Nettoyage best-effort : un
   * échec ne gêne pas l'utilisateur (l'entrée restera simplement en mémoire côté
   * Rust jusqu'à la fermeture de l'application), il n'est donc pas affiché.
   */
  #release(docId: DocId | null): void {
    if (docId === null) return;
    this.#deps.api.release(docId).catch(() => undefined);
  }

  #request(): { req: SaveRequest; marker: unknown } {
    const { content, marker } = this.#deps.editor.snapshot();
    const { lineEnding, hasBom } = this.#deps.store.state;
    return { req: { content, lineEnding, hasBom }, marker };
  }

  async #save(): Promise<boolean> {
    const { docId } = this.#deps.store.state;
    if (docId === null) return this.#saveAs();
    const { req, marker } = this.#request();
    await this.#deps.api.save(docId, req);
    this.#deps.editor.markSaved(marker);
    return true;
  }

  async #saveAs(): Promise<boolean> {
    const state = this.#deps.store.state;
    const suggested = state.path === null ? `${t.untitled}.md` : displayName(state);
    const { req, marker } = this.#request();
    const saved = await this.#deps.api.saveAs(state.docId, suggested, req);
    if (saved === null) return false;
    this.#deps.store.update({ docId: saved.docId, path: saved.path });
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
