/**
 * Onglets (phase 4, conception dans ARCHITECTURE.md « Onglets ») : la liste des
 * documents ouverts et l'onglet actif.
 *
 * Chaque onglet a sa session (son éditeur brut, son mode, sa référence
 * « enregistrée »), son `DocumentStore` et ses contrôleurs fichier et mode.
 * L'éditeur formaté est partagé (`SharedRich`) : changer d'onglet suspend
 * l'onglet quitté (qui rend l'éditeur formaté) puis reprend le nouvel onglet.
 *
 * Aucun accès au DOM ici : les onglets sont fabriqués par `createTab`, injecté
 * (en pratique `main.ts`), ce qui permet de tester avec de faux éditeurs.
 */
import type { ImageCache } from "./images";
import { noLog, type LogFields, type Logger } from "../ipc/log";
import type { FileController } from "../commands/file";
import type { ModeController } from "../commands/mode";
import { Listeners } from "../editor/types";
import type { EditorMode } from "../editor/types";
import type { DocId, FileApi, OpenOutcome, RecentApi, Recovered } from "../ipc";
import { errorMessage } from "../ui/errors";
import { displayName } from "../ui/title";
import type { DocumentStore } from "./document";
import type { DocumentSession } from "./session";

export interface Tab {
  /** Identifiant propre à l'interface (stable pendant la vie de l'onglet). */
  readonly id: number;
  readonly session: DocumentSession;
  readonly store: DocumentStore;
  readonly files: FileController;
  readonly modes: ModeController;
  /**
   * 5.5 : images du document de l'onglet (lues une fois chacune, vidées à chaque
   * nouveau document, changement de chemin et à la fermeture).
   */
  readonly images: ImageCache;
  /** Détruit l'éditeur brut de l'onglet (appelé une fois l'onglet fermé). */
  destroy(): void;
}

export interface WorkspaceDeps {
  createTab(id: number): Tab;
  /** Prévient Rust qu'un document n'est plus affiché (`release_document`). */
  releaseDocument(docId: DocId): void;
  /** Dialogues « Ouvrir » et question unique à la fermeture (sérialisés : `ipc/queue.ts`). */
  api: Pick<FileApi, "openDialog" | "askUnsavedChangesMany">;
  /** Fichiers récents (4.7). */
  recent: Pick<RecentApi, "open">;
  /** 5.6 : fichier Markdown déposé (absent : dépôt de `.md` refusé). */
  drops?: { open(dropId: number): Promise<OpenOutcome> };
  /**
   * 6.3 : gros fichier (`tooLarge`) : question, puis lecture par jeton. Absent :
   * un gros fichier n'est pas ouvert.
   */
  largeFiles?: {
    confirm(name: string, size: number): Promise<boolean>;
    open(token: number): Promise<OpenOutcome>;
  };
  /**
   * 6.1 / 6.2 : fichier reçu du système (arguments, second lancement, macOS).
   * Absent : rien n'est ouvert.
   */
  launches?: { open(id: number): Promise<OpenOutcome> };
  notifyError(message: string): void;
  /** Mode des nouveaux onglets (réglage « mode par défaut »). */
  defaultMode(): EditorMode;
  /** Journal de diagnostic (G1) : décisions seulement. */
  readonly log?: Logger;
}

export class Workspace {
  readonly #deps: WorkspaceDeps;
  readonly #listeners = new Listeners();
  #tabs: Tab[] = [];
  #active: Tab;
  #nextId = 1;
  /** Fermetures en cours, par onglet : deux demandes partagent la même réponse. */
  readonly #closing = new Map<Tab, Promise<boolean>>();
  /** Fermeture de la fenêtre en cours (une seule question pour plusieurs demandes). */
  #closingWindow: Promise<boolean> | null = null;
  /** La fermeture de la fenêtre a été acceptée : elle se ferme, on n'ouvre plus rien. */
  #windowClosed = false;
  readonly #removeListeners = new Set<(tab: Tab) => void>();

  #log(event: string, fields: LogFields): void {
    (this.#deps.log ?? noLog)(`onglets.${event}`, fields);
  }

  constructor(deps: WorkspaceDeps) {
    this.#deps = deps;
    this.#active = this.#create();
    this.#tabs = [this.#active];
  }

  get tabs(): readonly Tab[] {
    return this.#tabs;
  }

  get active(): Tab {
    return this.#active;
  }

  /** Liste des onglets ou onglet actif modifiés (pas l'état « modifié » : voir chaque store). */
  onChange(listener: () => void): () => void {
    return this.#listeners.add(listener);
  }

  /** Nouvel onglet, placé juste après l'onglet actif, non affiché. */
  addTab(): Tab {
    const tab = this.#create();
    tab.session.suspend();
    const at = this.#tabs.indexOf(this.#active) + 1;
    this.#tabs = [...this.#tabs.slice(0, at), tab, ...this.#tabs.slice(at)];
    this.#listeners.emit();
    return tab;
  }

  /**
   * Affiche `tab`. L'onglet quitté est suspendu d'abord (il rend l'éditeur
   * formaté, son contenu recopié seulement s'il a été édité).
   */
  async activate(tab: Tab): Promise<void> {
    if (!this.#tabs.includes(tab)) return;
    const previous = this.#active;
    if (previous !== tab) {
      previous.session.suspend();
      this.#active = tab;
      this.#listeners.emit();
    }
    await tab.session.resume();
  }

  /**
   * « Nouveau » : un nouvel onglet vide, sauf si l'onglet actif est déjà un
   * « Sans titre » vide et non modifié (il est simplement gardé).
   */
  async newDocument(): Promise<Tab> {
    if (this.#isPristine(this.#active)) return this.#active;
    const tab = this.addTab();
    await this.activate(tab);
    await tab.modes.applyDefaultMode(this.#deps.defaultMode());
    return tab;
  }

  /**
   * « Ouvrir » : dialogue natif, puis le fichier dans un nouvel onglet (ou dans
   * l'onglet actif s'il est vide et non modifié). Fichier déjà ouvert (Rust
   * compare les fichiers, le front ne voit jamais de chemin à comparer) : son
   * onglet est activé. Renvoie l'onglet affiché, ou `null` (annulé, erreur).
   */
  open(): Promise<Tab | null> {
    return this.#show(() => this.#deps.api.openDialog());
  }

  /** Fichier récent `id` (4.7) : même suite que « Ouvrir ». */
  openRecent(id: number): Promise<Tab | null> {
    return this.#show(() => this.#deps.recent.open(id));
  }

  /** 5.6 : fichier Markdown déposé : même chemin que « Ouvrir » et « Récents ». */
  openDropped(dropId: number): Promise<Tab | null> {
    const drops = this.#deps.drops;
    if (!drops) return Promise.resolve(null);
    return this.#show(() => drops.open(dropId));
  }

  /**
   * 6.1 / 6.2 : fichier reçu du système : même chemin que « Ouvrir ». Si une
   * fermeture est en cours (question « Enregistrer ? » affichée), le fichier ATTEND
   * qu'elle soit réglée : il ne l'annule pas et ne la contourne pas (aucun onglet
   * ajouté ni activé pendant la question). Fermeture refusée (« Annuler », échec
   * d'enregistrement) : le fichier est ouvert ensuite. Fenêtre fermée : rien.
   */
  async openLaunched(id: number): Promise<Tab | null> {
    const launches = this.#deps.launches;
    if (!launches) return null;
    if (this.#closingWindow !== null || this.#closing.size > 0) {
      this.#log("ouvrir.reçu.attend-fermeture", { id });
      await this.#closingSettled();
    }
    if (this.#windowClosed) {
      this.#log("ouvrir.reçu.abandonné", { id, reason: "fenêtre fermée" });
      return null;
    }
    return this.#show(() => launches.open(id));
  }

  /**
   * 6.8 : copie de récupération dans un onglet (l'onglet vide de départ s'il est
   * libre, sinon un nouvel onglet). `restore(clé)` la demande à Rust pour l'onglet
   * de cette clé (la copie lui est rattachée). Le document est marqué « modifié » :
   * rien de ce qu'il contient n'est enregistré dans son fichier.
   */
  async openRecovered(restore: (key: number) => Promise<Recovered>): Promise<Tab | null> {
    const reuse = this.#isPristine(this.#active);
    const tab = reuse ? this.#active : this.addTab();
    try {
      const doc = await restore(tab.id);
      const mode: EditorMode = doc.mode === "rich" ? "rich" : "raw";
      this.#log("récupérer", { tab: tab.id, reuse, mode, withPath: doc.docId !== null });
      if (reuse) tab.modes.intendMode(mode);
      if (!(await tab.files.adoptRecovered(doc))) {
        tab.modes.intendMode(null);
        if (!reuse) this.#remove(tab);
        if (doc.docId !== null) this.#deps.releaseDocument(doc.docId);
        return null;
      }
      tab.session.setDiverged(true);
      await this.activate(tab);
      if (!reuse) await tab.modes.applyDefaultMode(mode);
      return tab;
    } catch (err) {
      if (!reuse) this.#remove(tab);
      this.#deps.notifyError(errorMessage(err));
      return null;
    }
  }

  /**
   * UF3 (0.5.1) : la fermeture acceptée par `canCloseWindow` pour installer une mise
   * à jour n'a pas eu lieu (installation impossible) : la fenêtre reste ouverte et
   * tout reprend (fichiers reçus, sauvegarde automatique, surveillance). Les
   * documents n'ont pas changé : ceux qui étaient modifiés le sont toujours.
   */
  reopenWindow(): void {
    if (this.#windowClosed) this.#log("fenêtre.rouverte", {});
    this.#windowClosed = false;
  }

  /** Une fermeture (fenêtre ou onglet) est-elle en cours ? */
  get closing(): boolean {
    return this.#closingWindow !== null || this.#closing.size > 0;
  }

  /**
   * 6.7 / 6.9 : attend la fin de toute fermeture en cours. `false` : la fenêtre
   * se ferme (fermeture acceptée), il n'y a plus rien à faire.
   */
  async whenNoClosing(): Promise<boolean> {
    await this.#closingSettled();
    return !this.#windowClosed;
  }

  /** 6.7 / 6.8 : prévenu quand un onglet est retiré (fermé, ou document remplacé par un échec). */
  onRemove(listener: (tab: Tab) => void): () => void {
    this.#removeListeners.add(listener);
    return () => this.#removeListeners.delete(listener);
  }

  /** Attend la fin de toutes les fermetures en cours (fenêtre et onglets). */
  async #closingSettled(): Promise<void> {
    for (;;) {
      const pending = [...this.#closing.values()];
      if (this.#closingWindow !== null) pending.push(this.#closingWindow);
      if (pending.length === 0) return;
      await Promise.allSettled(pending);
    }
  }

  async #show(read: () => Promise<OpenOutcome | null>): Promise<Tab | null> {
    try {
      let outcome = await read();
      if (outcome === null) return null;
      if (outcome.kind === "tooLarge") {
        // 6.3 : Rust n'a pas lu le fichier ; question d'abord, quel que soit le
        // chemin d'ouverture (dialogue, récents, dépôt, arguments, instance unique).
        const large = this.#deps.largeFiles;
        this.#log("ouvrir.volumineux", { size: outcome.size });
        if (!large || !(await large.confirm(outcome.name, outcome.size))) return null;
        outcome = await large.open(outcome.token);
        if (outcome.kind === "tooLarge") return null; // ne peut pas arriver (déjà confirmé)
      }
      if (outcome.kind === "alreadyOpen") {
        const tab = this.findByDocId(outcome.docId);
        // Un onglet déjà ouvert garde son mode (pas de nouvelle décision).
        this.#log("ouvrir.déjà-ouvert", {
          docId: outcome.docId,
          tab: tab?.id ?? null,
          mode: tab?.session.mode ?? null,
        });
        if (tab) await this.activate(tab);
        return tab ?? null;
      }
      const reuse = this.#isPristine(this.#active);
      const tab = reuse ? this.#active : this.addTab();
      this.#log("ouvrir", {
        path: outcome.path,
        docId: outcome.docId,
        tab: tab.id,
        reuse,
        tabMode: tab.session.mode,
        defaultMode: this.#deps.defaultMode(),
      });
      // H3 : l'onglet vide réutilisé prend le mode par défaut, comme un nouvel
      // onglet ; la décision se prend sur le contenu avant le chargement
      // (ModeController.prepareForContent). Un nouvel onglet, lui, est encore
      // inactif : son mode par défaut est appliqué après l'activation.
      if (reuse) tab.modes.intendMode(this.#deps.defaultMode());
      if (!(await tab.files.adopt(outcome))) {
        // Opération concurrente dans cet onglet : le fichier n'y est pas chargé.
        tab.modes.intendMode(null);
        if (!reuse) this.#remove(tab);
        this.#deps.releaseDocument(outcome.docId);
        return null;
      }
      await this.activate(tab);
      if (!reuse) await tab.modes.applyDefaultMode(this.#deps.defaultMode());
      this.#log("ouvrir.fin", { tab: tab.id, mode: tab.session.mode });
      return tab;
    } catch (err) {
      this.#deps.notifyError(errorMessage(err));
      return null;
    }
  }

  /** Onglet « Sans titre », vide et non modifié : peut recevoir un document. */
  #isPristine(tab: Tab): boolean {
    const { path, docId, modified } = tab.store.state;
    return path === null && docId === null && !modified && tab.session.getMarkdown() === "";
  }

  /** Ctrl+Tab / Ctrl+Maj+Tab : onglet suivant (1) ou précédent (-1), en boucle. */
  async cycle(direction: 1 | -1): Promise<Tab> {
    const tabs = this.#tabs;
    const index = tabs.indexOf(this.#active);
    const next = tabs[(index + direction + tabs.length) % tabs.length] ?? this.#active;
    await this.activate(next);
    return next;
  }

  /** Onglet affichant ce document, s'il est ouvert. */
  findByDocId(docId: DocId): Tab | undefined {
    return this.#tabs.find((tab) => tab.store.state.docId === docId);
  }

  /**
   * Ferme un onglet : s'il est modifié, la question habituelle (via son
   * `FileController`, qui attend aussi la fin d'un enregistrement en cours).
   * « Annuler », un échec d'enregistrement ou toute erreur : l'onglet reste.
   * Fermer le dernier onglet laisse un onglet « Sans titre » vide.
   */
  closeTab(tab: Tab): Promise<boolean> {
    let pending = this.#closing.get(tab);
    if (pending === undefined) {
      pending = this.#close(tab).finally(() => {
        this.#closing.delete(tab);
      });
      this.#closing.set(tab, pending);
    }
    return pending;
  }

  /**
   * Fermeture de la fenêtre (4.5). On attend d'abord la fin des opérations en
   * cours dans chaque onglet. Puis :
   * - aucun onglet modifié : on ferme ;
   * - un seul : la question habituelle, onglet activé pour qu'on le voie ;
   * - plusieurs : UNE question qui les nomme (Tout enregistrer / Ne rien
   *   enregistrer / Annuler). « Tout enregistrer » enregistre de gauche à
   *   droite (un « Enregistrer sous » par document sans titre) et s'arrête au
   *   premier échec ou dialogue annulé : la fenêtre reste ouverte, aucun onglet
   *   n'est fermé, ceux déjà enregistrés le restent (règle n° 5).
   * Deux demandes rapprochées partagent la même réponse.
   */
  canCloseWindow(): Promise<boolean> {
    this.#closingWindow ??= this.#closeWindow()
      .then((ok) => {
        // Accepté : la fenêtre va se fermer (main.ts ne l'empêche pas).
        if (ok) this.#windowClosed = true;
        return ok;
      })
      .finally(() => {
        this.#closingWindow = null;
      });
    return this.#closingWindow;
  }

  async #closeWindow(): Promise<boolean> {
    try {
      for (const tab of this.#tabs) await tab.files.whenIdle();
      const modified = this.#tabs.filter((tab) => tab.store.state.modified);
      const [only] = modified;
      if (only === undefined) return true;
      if (modified.length === 1) {
        await this.activate(only);
        return await only.files.canClose();
      }
      const choice = await this.#deps.api.askUnsavedChangesMany(
        modified.map((tab) => displayName(tab.store.state)),
      );
      if (choice === "cancel") return false;
      if (choice === "discard") return true;
      for (const tab of modified) {
        await this.activate(tab);
        if (!(await tab.files.save())) return false;
      }
      return true;
    } catch (err) {
      // En cas de doute, on refuse de fermer plutôt que de perdre du travail.
      this.#deps.notifyError(errorMessage(err));
      return false;
    }
  }

  async #close(tab: Tab): Promise<boolean> {
    if (!this.#tabs.includes(tab)) return true;
    // L'utilisateur doit voir ce qu'il ferme avant qu'on lui pose la question.
    if (tab.store.state.modified) await this.activate(tab);
    if (!(await tab.files.canClose())) return false;
    this.#remove(tab);
    return true;
  }

  /** Retire l'onglet (sans question), active un voisin, libère son document. */
  #remove(tab: Tab): void {
    const index = this.#tabs.indexOf(tab);
    if (index < 0) return;
    let remaining = this.#tabs.filter((t) => t !== tab);
    if (remaining.length === 0) remaining = [this.#create()];
    this.#tabs = remaining;
    if (this.#active === tab) {
      tab.session.suspend();
      const next = remaining[Math.min(index, remaining.length - 1)] ?? remaining[0];
      if (next) {
        this.#active = next;
        void next.session.resume();
      }
    }
    const { docId } = tab.store.state;
    for (const listener of [...this.#removeListeners]) listener(tab);
    tab.destroy();
    if (docId !== null) this.#deps.releaseDocument(docId);
    this.#listeners.emit();
  }

  #create(): Tab {
    return this.#deps.createTab(this.#nextId++);
  }
}
