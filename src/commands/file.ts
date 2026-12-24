/**
 * Commandes Fichier d'un onglet : charger un fichier ouvert, enregistrer,
 * enregistrer sous, et la confirmation avant de perdre des modifications.
 * « Nouveau » et « Ouvrir » créent des onglets : voir `Workspace` (phase 4).
 *
 * Toutes les dépendances sont injectées (API Rust, éditeur, store, affichage des
 * erreurs) : la logique se teste sans Tauri ni DOM.
 */
import type { DocumentContent } from "../editor/types";
import type {
  ConfirmText,
  DocId,
  FileApi,
  OpenedFile,
  PmdFileApi,
  PmdInfo,
  PmdRefusal,
  SaveRequest,
} from "../ipc";
import { Listeners } from "../editor/types";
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
   * (fichier ouvert). Sert à quitter le mode formaté si ce contenu le
   * déconseille, avant que Milkdown ne doive l'analyser (A2). `file` : le document
   * qui arrive (5.5 : ses images doivent être lues pour lui dès le chargement,
   * avant que `store` ne reçoive son identifiant).
   */
  beforeDocumentLoad?: (
    content: string,
    file: {
      readonly docId: DocId | null;
      readonly path: string | null;
      /** 0.4.0 : le document qui arrive est un PMD (jamais en mode formaté). */
      readonly pmd?: boolean;
    },
  ) => Promise<void>;
  /**
   * Appelé après le chargement d'un document (ex. vérifier le mode formaté). `notice` (6.15) : message de l'appelant à
   * afficher pour ce chargement (rechargement), réuni avec celui du mode s'il y en
   * a un, pour qu'un seul message dise tout.
   */
  onDocumentLoaded?: (loaded?: { readonly notice: string }) => void;
  /**
   * E1, E2 (0.4.0) : enregistrement des documents PMD (vérifié par Rust). Absent
   * (tests sans PMD) : un PMD n'est jamais écrit.
   */
  pmd?: PmdFileApi;
  /** E1, E2 (0.4.0) : question à deux boutons (refus, pertes en Markdown). */
  confirm?: (text: ConfirmText) => Promise<boolean>;
  /**
   * E2 (0.4.0) : le document change de sorte (PMD enregistré sous en Markdown) : le
   * mode formaté redevient possible.
   */
  onDocumentKind?: (pmd: boolean) => void;
}

/** 6.9, E3 : issue d'un enregistrement automatique. */
export type QuietSaveResult =
  | "saved"
  | "skipped"
  | { readonly error: unknown }
  /** E3 (0.4.0) : PMD refusé par la vérification (rien d'écrit, aucune fenêtre). */
  | { readonly refused: PmdRefusal };

/** 6.7 : issue d'un rechargement. */
export type ReloadResult =
  /** Contenu relu chargé, marqué « enregistré ». */
  | "reloaded"
  /** Rien chargé : le document a été modifié entre-temps (il faut demander). */
  | "modified"
  /** Rien chargé : une autre opération de l'onglet est en cours. */
  | "busy";

export class FileController {
  readonly #deps: FileControllerDeps;
  /** 6.7 / 6.9 : abonnés prévenus après chaque enregistrement réussi. */
  readonly #saved = new Listeners();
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

  /**
   * Charge dans cet onglet un fichier que Rust vient de lire (« Ouvrir », fichier
   * récent). L'onglet est neuf ou vide et non modifié : pas de question. Le
   * document précédent de l'onglet, s'il y en avait un, est libéré côté Rust.
   * Renvoie `false` si une autre opération de l'onglet est en cours.
   */
  async adopt(file: OpenedFile): Promise<boolean> {
    const done = await this.#exclusive(async () => {
      const previous = this.#deps.store.state.docId;
      await this.#deps.beforeDocumentLoad?.(file.content, {
        docId: file.docId,
        path: file.path,
        pmd: file.pmd !== undefined,
      });
      this.#deps.editor.load(file.content);
      this.#restrict(file);
      this.#deps.store.update({
        docId: file.docId,
        path: file.path,
        lineEnding: file.lineEnding,
        hasBom: file.hasBom,
        mixedLineEndings: file.mixedLineEndings,
        loneCr: file.loneCr,
        modified: false,
        // 0.4.0 : un PMD s'ouvre en aperçu (décision 12).
        pmd: file.pmd ?? null,
        pmdView: "preview",
      });
      if (previous !== file.docId) this.#release(previous);
      this.#deps.onDocumentLoaded?.();
      return true;
    });
    return done ?? false;
  }

  /**
   * 6.7 : recharge le document depuis le disque (même identifiant, fichier relu
   * par Rust). Mêmes étapes que `adopt` : décision de mode avant le chargement
   * (G2), puis le contenu relu devient la version « enregistrée ».
   *
   * Sans `force`, rien n'est chargé si le document est modifié (vérifié juste
   * avant ET juste après la décision de mode, qui peut attendre) : un rechargement
   * ne perd jamais une modification sans que l'utilisateur l'ait accepté.
   */
  async reload(
    file: OpenedFile,
    options: { readonly force: boolean; readonly notice?: string },
  ): Promise<ReloadResult> {
    const result = await this.#exclusive(async (): Promise<ReloadResult> => {
      const editor = this.#deps.editor;
      if (!options.force && editor.isModified()) return "modified";
      await this.#deps.beforeDocumentLoad?.(file.content, {
        docId: file.docId,
        path: file.path,
        pmd: file.pmd !== undefined,
      });
      if (!options.force && editor.isModified()) return "modified";
      editor.load(file.content);
      this.#restrict(file);
      // La vue d'un PMD (aperçu ou brut) est gardée : le rechargement ne la change pas.
      this.#deps.store.update({
        docId: file.docId,
        path: file.path,
        lineEnding: file.lineEnding,
        hasBom: file.hasBom,
        mixedLineEndings: file.mixedLineEndings,
        loneCr: file.loneCr,
        modified: false,
        pmd: file.pmd ?? null,
      });
      this.#deps.onDocumentLoaded?.(
        options.notice === undefined ? undefined : { notice: options.notice },
      );
      return "reloaded";
    });
    return result ?? "busy";
  }

  /** Une opération (dialogue, lecture, écriture) est-elle en cours dans cet onglet ? */
  get busy(): boolean {
    return this.#current !== null;
  }

  /** 6.7 / 6.9 : appelé après chaque enregistrement réussi (Ctrl+S, « Enregistrer sous »...). */
  onSaved(listener: () => void): () => void {
    return this.#saved.add(listener);
  }

  /**
   * 6.8 : charge une copie de récupération (onglet neuf ou vide). Le contenu n'est
   * PAS considéré comme enregistré : l'appelant marque le document « modifié »
   * (`DocumentSession.setDiverged`). `docId` : chemin d'origine inscrit par Rust,
   * ou `null` (document sans titre, fichier disparu ou déjà ouvert).
   */
  async adoptRecovered(doc: {
    readonly content: string;
    readonly docId: DocId | null;
    readonly path: string | null;
    readonly lineEnding: OpenedFile["lineEnding"];
    readonly hasBom: boolean;
    /** E3 (0.4.0) : copie d'un PMD rouverte en PMD (corps récupéré). */
    readonly pmd?: PmdInfo;
  }): Promise<boolean> {
    const done = await this.#exclusive(async () => {
      const docId = doc.docId;
      // Un PMD n'est rouvert en PMD qu'avec son chemin (Rust l'a inscrit).
      const pmd = docId === null ? undefined : doc.pmd;
      await this.#deps.beforeDocumentLoad?.(doc.content, {
        docId,
        path: docId === null ? null : doc.path,
        pmd: pmd !== undefined,
      });
      this.#deps.editor.load(doc.content);
      this.#restrict(pmd === undefined ? {} : { pmd });
      this.#deps.store.update({
        docId: doc.docId,
        path: doc.docId === null ? null : doc.path,
        lineEnding: doc.lineEnding,
        hasBom: doc.hasBom,
        mixedLineEndings: false,
        loneCr: false,
        modified: false,
        pmd: pmd ?? null,
        // Le corps récupéré est ce que l'utilisateur tapait : il le retrouve en brut.
        pmdView: "raw",
      });
      this.#deps.onDocumentLoaded?.();
      return true;
    });
    return done ?? false;
  }

  /**
   * 6.9 : enregistrement automatique : même chemin que Ctrl+S (écriture atomique,
   * `snapshot` / `markSaved`), mais sans « Enregistrer sous » (document sans titre :
   * rien) et sans message : l'erreur est rendue à l'appelant, qui affiche un seul
   * message et suspend la sauvegarde automatique.
   */
  async saveQuietly(): Promise<QuietSaveResult> {
    if (this.#current !== null || this.#deps.store.state.docId === null) return "skipped";
    const running = (async (): Promise<QuietSaveResult> => {
      try {
        if (this.#deps.store.state.pmd !== null) {
          // E3 : même vérification que Ctrl+S, mais sans fenêtre : le refus est rendu.
          const result = await this.#savePmd();
          return result === true ? "saved" : { refused: result };
        }
        return (await this.#save()) ? "saved" : "skipped";
      } catch (error) {
        return { error };
      }
    })();
    this.#current = running;
    try {
      return await running;
    } finally {
      this.#current = null;
    }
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

  /** Attend la fin de l'opération en cours dans cet onglet (enregistrement, dialogue). */
  async whenIdle(): Promise<void> {
    // Boucle : une autre commande a pu démarrer pendant qu'on attendait.
    while (this.#current !== null) await this.#current;
  }

  // --- Implémentation -------------------------------------------------------

  async #closeWhenIdle(): Promise<boolean> {
    await this.whenIdle();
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
  /**
   * 0.4.0 : un document PMD ne passe jamais en mode formaté ; son corps se modifie
   * (E1), sauf avec des commentaires ou une signature (décision 4). Un document
   * Markdown n'a aucune restriction.
   */
  #restrict(file: { readonly pmd?: PmdInfo | null | undefined }): void {
    const pmd = file.pmd ?? null;
    this.#deps.editor.setRestrictions?.({
      rawOnly: pmd !== null,
      readOnly: pmd !== null && pmd.readOnly.length > 0,
    });
  }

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
    if (this.#deps.store.state.pmd !== null) {
      const result = await this.#savePmd();
      return result === true ? true : this.#offerMarkdown(result);
    }
    const { docId } = this.#deps.store.state;
    if (docId === null) return this.#saveAs();
    const { req, marker } = this.#request();
    await this.#deps.api.save(docId, req);
    this.#deps.editor.markSaved(marker);
    this.#writtenUniform();
    this.#saved.emit();
    return true;
  }

  async #saveAs(): Promise<boolean> {
    if (this.#deps.store.state.pmd !== null) return this.#saveAsPmd(false);
    const state = this.#deps.store.state;
    const suggested = state.path === null ? `${t.untitled}.md` : displayName(state);
    const { req, marker } = this.#request();
    const saved = await this.#deps.api.saveAs(state.docId, suggested, req);
    if (saved === null) return false;
    this.#deps.store.update({ docId: saved.docId, path: saved.path });
    this.#deps.editor.markSaved(marker);
    this.#writtenUniform();
    this.#saved.emit();
    return true;
  }

  /**
   * E1 (0.4.0) : enregistre un PMD. Rust assemble tête, corps et queue, vérifie tout
   * (`prepare_save`) puis écrit atomiquement ; « enregistré » seulement après la
   * réussite, pour la version envoyée (`snapshot` / `markSaved`, règle 1). Un refus
   * n'écrit rien : le document reste « modifié ».
   */
  async #savePmd(): Promise<true | PmdRefusal> {
    const { docId } = this.#deps.store.state;
    const api = this.#deps.pmd;
    if (docId === null || api === undefined) {
      throw new Error(t.errors.pmdNotSavable(this.#deps.store.state.path ?? ""));
    }
    const { content, marker } = this.#deps.editor.snapshot();
    const outcome = await api.save(docId, content);
    if (outcome.kind === "refused") return outcome.refusal;
    this.#deps.editor.markSaved(marker);
    this.#deps.store.update({ pmd: outcome.info });
    this.#restrict({ pmd: outcome.info });
    this.#saved.emit();
    return true;
  }

  /**
   * E1, E2 (0.4.0) : refus (message, sortie en `.md`) et « Enregistrer sous » d'un
   * PMD : `src/pmd/save-as.ts`, chargé au premier besoin (paquet initial).
   */
  async #pmdSaveAs(): Promise<{
    module: typeof import("../pmd/save-as");
    context: import("../pmd/save-as").PmdSaveContext;
  }> {
    const api = this.#deps.pmd;
    if (api === undefined) {
      throw new Error(t.errors.pmdNotSavable(this.#deps.store.state.path ?? ""));
    }
    const module = await import("../pmd/save-as");
    return {
      module,
      context: {
        api,
        editor: this.#deps.editor,
        store: this.#deps.store,
        confirm: this.#deps.confirm,
        notifyError: this.#deps.notifyError,
        restrict: (pmd) => {
          this.#restrict({ pmd });
        },
        becameMarkdown: () => this.#deps.onDocumentKind?.(false),
        saved: () => {
          this.#saved.emit();
        },
      },
    };
  }

  async #offerMarkdown(refusal: PmdRefusal): Promise<boolean> {
    const { module, context } = await this.#pmdSaveAs();
    return module.offerMarkdown(context, refusal);
  }

  async #saveAsPmd(markdown: boolean): Promise<boolean> {
    const { module, context } = await this.#pmdSaveAs();
    return module.saveAsPmd(context, markdown);
  }

  /**
   * Après une écriture réussie, le fichier n'a plus qu'un style de fin de ligne
   * (le majoritaire) et plus de `\r` isolé : les signalements de la barre d'état
   * disparaissent.
   */
  #writtenUniform(): void {
    this.#deps.store.update({ mixedLineEndings: false, loneCr: false });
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
