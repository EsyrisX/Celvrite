/**
 * Dialogues natifs un à la fois (phase 4). Avec plusieurs onglets, deux
 * opérations peuvent vouloir un dialogue en même temps (ex. « Tout enregistrer »
 * à la fermeture, ou deux « Enregistrer sous ») : chaque dialogue attend que le
 * précédent soit refermé. Les écritures, elles, ne passent pas par la file.
 */
import type { DialogApi, FileApi } from "./index";

export class DialogQueue {
  #last: Promise<unknown> = Promise.resolve();

  run<T>(dialog: () => Promise<T>): Promise<T> {
    const next = this.#last.then(dialog, dialog);
    // Une erreur ne doit pas bloquer les dialogues suivants.
    this.#last = next.catch(() => undefined);
    return next;
  }
}

/** Même API, dialogues sérialisés par `queue`. */
export function queuedFileApi(api: FileApi, queue: DialogQueue): FileApi {
  return {
    openDialog: () => queue.run(() => api.openDialog()),
    save: (docId, req) => api.save(docId, req),
    saveAs: (docId, name, req) => queue.run(() => api.saveAs(docId, name, req)),
    release: (docId) => api.release(docId),
    askUnsavedChanges: (name) => queue.run(() => api.askUnsavedChanges(name)),
    askUnsavedChangesMany: (names) => queue.run(() => api.askUnsavedChangesMany(names)),
  };
}

export function queuedDialogApi(api: DialogApi, queue: DialogQueue): DialogApi {
  return { confirm: (text) => queue.run(() => api.confirm(text)) };
}
