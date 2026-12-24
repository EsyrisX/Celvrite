/**
 * Fabrication d'un onglet : UNE seule source pour `main.ts` et pour les tests
 * (G3). Avant, la fixture des tests recâblait ses onglets à la main et oubliait
 * `beforeDocumentLoad` / `onDocumentLoaded` : le cas « fichier ouvert dans
 * l'onglet vide réutilisé » n'était donc jamais testé tel que l'application le
 * fait tourner.
 */
import type { EditorAdapter } from "../editor/types";
import type { DialogApi, DocId, FileApi, LoadedImage, PmdFileApi } from "../ipc";
import { noLog, type Logger } from "../ipc/log";
import { FileController } from "../commands/file";
import { ModeController } from "../commands/mode";
import { DocumentStore, initialDocumentState } from "./document";
import { ImageCache } from "./images";
import { DocumentSession, type SharedRich } from "./session";
import type { Tab, Workspace } from "./workspace";

export interface TabFactoryDeps {
  readonly shared: SharedRich;
  readonly files: FileApi;
  /** E1 (0.4.0) : enregistrement des PMD ; absent (tests) : jamais écrits. */
  readonly pmdFiles?: PmdFileApi;
  readonly dialogs: DialogApi;
  /** Crée l'éditeur brut de l'onglet (CodeMirror). */
  createRaw(): EditorAdapter;
  readonly notify: (message: string, kind: "error" | "info") => void;
  readonly notifyError: (message: string) => void;
  /** Retire les messages d'information (un autre document arrive). */
  readonly clearInfo: () => void;
  readonly onLoading: (loading: boolean) => void;
  readonly log?: Logger;
  /** 5.5 : `read_image` ; absent (tests), toute image locale est en erreur. */
  readonly readImage?: (docId: DocId | null, target: string) => Promise<LoadedImage>;
}

export function createTabFactory(deps: TabFactoryDeps): (id: number) => Tab {
  const log = deps.log ?? noLog;
  return (id) => {
    const raw = deps.createRaw();
    const session = new DocumentSession(raw, deps.shared);
    const store = new DocumentStore(initialDocumentState("raw"));
    // 5.5 : un cache d'images par document. Vidé avant chaque nouveau contenu (les
    // vues du document remplacé sont détruites et révoquent leurs URL), quand le
    // chemin change (une cible relative ne désigne plus le même fichier) et à la
    // fermeture de l'onglet.
    // Document pour lequel les images sont lues : suivi à part, car au chargement
    // d'un fichier l'éditeur (donc les vues d'image) reçoit le contenu AVANT que
    // `store` ne reçoive l'identifiant du fichier.
    let imageDoc = { docId: store.state.docId, path: store.state.path };
    const images = new ImageCache({
      read: deps.readImage ?? (() => Promise.reject(new Error("lecture d'image indisponible"))),
      docId: () => imageDoc.docId,
    });
    store.subscribe((state) => {
      if (state.docId === imageDoc.docId && state.path === imageDoc.path) return;
      // « Enregistrer sous » ailleurs, document libéré... : relire les images.
      imageDoc = { docId: state.docId, path: state.path };
      images.clear();
    });
    const modes = new ModeController({
      session,
      store,
      dialogs: deps.dialogs,
      notify: deps.notify,
      onLoading: deps.onLoading,
      log,
      label: `onglet-${String(id)}`,
      // 0.4.0 (V2) : document PMD : Ctrl+E et le bouton de mode passent de l'aperçu
      // au mode brut (et inversement) ; Milkdown n'est jamais chargé.
      togglePmdView: () => {
        store.update({ pmdView: store.state.pmdView === "preview" ? "raw" : "preview" });
      },
    });
    const files = new FileController({
      api: deps.files,
      editor: session,
      store,
      notifyError: deps.notifyError,
      ...(deps.pmdFiles === undefined ? {} : { pmd: deps.pmdFiles }),
      confirm: (text) => deps.dialogs.confirm(text),
      onDocumentKind: (pmd) => {
        if (!pmd) modes.leavePmd();
      },
      // A2 : le mode est décidé AVANT que le contenu n'entre dans un éditeur.
      beforeDocumentLoad: (content, file) => {
        imageDoc = { docId: file.docId, path: file.path };
        images.clear();
        return modes.prepareForContent(content, { pmd: file.pmd === true });
      },
      onDocumentLoaded: (loaded) => {
        // Le message du document précédent ne vaut plus (G3) ; documentLoaded
        // affiche ensuite celui du nouveau document, s'il y en a un (réuni avec
        // celui du rechargement, 6.15).
        deps.clearInfo();
        void modes.documentLoaded(loaded?.notice);
      },
    });
    return {
      id,
      session,
      store,
      files,
      modes,
      images,
      destroy: () => {
        images.clear();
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
