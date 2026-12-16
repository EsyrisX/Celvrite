/**
 * Fabrication d'un onglet : UNE seule source pour `main.ts` et pour les tests
 * (G3). Avant, la fixture des tests recâblait ses onglets à la main et oubliait
 * `beforeDocumentLoad` / `onDocumentLoaded` : le cas « fichier ouvert dans
 * l'onglet vide réutilisé » n'était donc jamais testé tel que l'application le
 * fait tourner.
 */
import type { EditorAdapter } from "../editor/types";
import type { DialogApi, FileApi } from "../ipc";
import { noLog, type Logger } from "../ipc/log";
import { FileController } from "../commands/file";
import { ModeController } from "../commands/mode";
import { DocumentStore, initialDocumentState } from "./document";
import { DocumentSession, type SharedRich } from "./session";
import type { Tab, Workspace } from "./workspace";

export interface TabFactoryDeps {
  readonly shared: SharedRich;
  readonly files: FileApi;
  readonly dialogs: DialogApi;
  /** Crée l'éditeur brut de l'onglet (CodeMirror). */
  createRaw(): EditorAdapter;
  readonly notify: (message: string, kind: "error" | "info") => void;
  readonly notifyError: (message: string) => void;
  /** Retire les messages d'information (un autre document arrive). */
  readonly clearInfo: () => void;
  readonly onLoading: (loading: boolean) => void;
  readonly log?: Logger;
}

export function createTabFactory(deps: TabFactoryDeps): (id: number) => Tab {
  const log = deps.log ?? noLog;
  return (id) => {
    const raw = deps.createRaw();
    const session = new DocumentSession(raw, deps.shared);
    const store = new DocumentStore(initialDocumentState("raw"));
    const modes = new ModeController({
      session,
      store,
      dialogs: deps.dialogs,
      notify: deps.notify,
      onLoading: deps.onLoading,
      log,
      label: `onglet-${String(id)}`,
    });
    const files = new FileController({
      api: deps.files,
      editor: session,
      store,
      notifyError: deps.notifyError,
      // A2 : le mode est décidé AVANT que le contenu n'entre dans un éditeur.
      beforeDocumentLoad: (content) => modes.prepareForContent(content),
      onDocumentLoaded: () => {
        // Le message du document précédent ne vaut plus (G3) ; documentLoaded
        // affiche ensuite celui du nouveau document, s'il y en a un.
        deps.clearInfo();
        void modes.documentLoaded();
      },
    });
    return {
      id,
      session,
      store,
      files,
      modes,
      destroy: () => {
        raw.destroy();
      },
    };
  };
}

/** Change d'onglet : les messages d'information de l'onglet quitté disparaissent (G3). */
export function clearInfoOnTabChange(workspace: Workspace, clearInfo: () => void): void {
  let current = workspace.active;
  workspace.onChange(() => {
    if (workspace.active === current) return;
    current = workspace.active;
    clearInfo();
  });
}
