/**
 * Session d'un document (un onglet) : coordonne l'éditeur brut de l'onglet
 * (toujours présent) et l'éditeur formaté, et porte la référence « version
 * enregistrée » commune aux deux.
 *
 * Phase 4 : l'éditeur formaté (Milkdown, lourd) est **partagé** entre tous les
 * onglets (`SharedRich`) et prêté à l'onglet actif. Quand l'onglet le rend
 * (`suspend`), son contenu est recopié dans son éditeur brut **seulement s'il a
 * été édité** ; sa référence « enregistrée », si elle désignait Milkdown, est
 * ramenée à son seul texte (la révision de l'instance partagée continue
 * d'avancer pour les autres onglets et ne doit jamais faire croire que cet
 * onglet est enregistré).
 *
 * Règles de sécurité (voir CLAUDE.md) appliquées ici :
 * - bascule ou changement d'onglet sans édition = aucun octet modifié : si
 *   l'éditeur qu'on quitte n'a pas changé depuis la dernière synchronisation
 *   (même révision), l'autre éditeur n'est pas touché ;
 * - changer de mode ou d'onglet ne remet jamais « modifié » à zéro : l'état est
 *   recalculé en comparant le contenu de l'éditeur actif à la version enregistrée ;
 * - un document n'est « enregistré » que pour la version réellement écrite
 *   (marqueur `snapshot` / `markSaved`), même si l'onglet a changé entre-temps.
 *
 * Ce module ne connaît ni CodeMirror ni Milkdown : seulement `EditorAdapter`.
 */
import {
  Listeners,
  type ActiveState,
  type CommandId,
  type CommandTarget,
  type CursorHint,
  type CursorPosition,
  type DocumentContent,
  type EditCommand,
  type EditorAdapter,
  type EditorMode,
  type EditorSearch,
  type EditorSnapshot,
  type Restrictions,
} from "../editor/types";

export type RichLoader = () => Promise<EditorAdapter>;

/** Ce que `SharedRich` attend de l'emprunteur actuel. */
interface RichBorrower {
  /** Appelé (de façon synchrone) quand l'instance est prêtée à un autre emprunteur. */
  surrender(): void;
  onRichChange(): void;
  onRichSelection(): void;
}

/**
 * Éditeur formaté unique, créé au premier besoin et prêté à un emprunteur à la
 * fois. Prêter à un nouvel emprunteur fait d'abord rendre l'instance au
 * précédent (`surrender`, synchrone) : impossible que deux onglets l'utilisent.
 */
export class SharedRich {
  readonly #loader: RichLoader;
  #adapter: EditorAdapter | null = null;
  #promise: Promise<EditorAdapter> | null = null;
  #borrower: RichBorrower | null = null;
  /** Numéro du prêt en cours : un marqueur d'un prêt précédent ne vaut plus. */
  #lease = 0;

  constructor(loader: RichLoader) {
    this.#loader = loader;
  }

  get loaded(): boolean {
    return this.#adapter !== null;
  }

  get adapter(): EditorAdapter | null {
    return this.#adapter;
  }

  /** Charge l'éditeur (une seule fois). */
  load(): Promise<EditorAdapter> {
    this.#promise ??= this.#loader().then(
      (rich) => {
        rich.setVisible(false);
        rich.onChange(() => {
          this.#borrower?.onRichChange();
        });
        rich.onSelectionChange(() => {
          this.#borrower?.onRichSelection();
        });
        this.#adapter = rich;
        return rich;
      },
      (err: unknown) => {
        // Échec (ex. import impossible) : on pourra réessayer plus tard.
        this.#promise = null;
        throw err;
      },
    );
    return this.#promise;
  }

  /** Prête l'instance (chargée) à `borrower` ; renvoie le numéro du prêt. */
  lend(borrower: RichBorrower): number {
    const previous = this.#borrower;
    if (previous !== borrower) {
      // Le précédent rend l'instance AVANT que le nouveau n'y touche.
      previous?.surrender();
      this.#borrower = borrower;
      this.#lease++;
    }
    return this.#lease;
  }

  /** Rendu volontaire (`suspend`). */
  release(borrower: RichBorrower): void {
    if (this.#borrower === borrower) this.#borrower = null;
  }

  isLentTo(borrower: RichBorrower, lease: number): boolean {
    return this.#borrower === borrower && this.#lease === lease;
  }
}

/**
 * Version enregistrée : contenu, éditeur qui l'a produite et sa révision à ce
 * moment. `editor: null` : seul le texte compte (référence ramenée au texte).
 * `lease` : prêt de l'éditeur formaté pendant lequel elle a été prise.
 */
interface SavedRef {
  readonly markdown: string;
  readonly editor: EditorAdapter | null;
  readonly revision: number;
  readonly lease: number | null;
}

/** Marqueur renvoyé par `snapshot()` de la session. */
interface SessionMarker extends SavedRef {
  readonly session: DocumentSession;
  readonly inner: unknown;
}

/** Révisions des deux éditeurs au moment où ils avaient le même contenu. */
interface SyncPoint {
  readonly raw: number;
  readonly rich: number;
}

export class DocumentSession implements DocumentContent, CommandTarget {
  readonly #raw: EditorAdapter;
  readonly #shared: SharedRich;
  readonly #listeners = new Listeners();
  /** Changements de sélection (ou de contenu, ou de mode) : pour la barre d'outils. */
  readonly #selectionListeners = new Listeners();
  readonly #borrower: RichBorrower;
  /** Mode de l'onglet (il le garde quand il est inactif). */
  #mode: EditorMode = "raw";
  /** Numéro du prêt de l'éditeur formaté, ou `null` si on ne l'a pas. */
  #lease: number | null = null;
  /** Onglet affiché ? */
  #attached = true;
  #saved: SavedRef;
  #sync: SyncPoint | null = null;
  /** Position du curseur en mode formaté, gardée quand l'onglet rend l'éditeur. */
  #richHint: CursorHint | null = null;
  /** Vrai pendant une opération composée : une seule notification à la fin. */
  #muted = false;
  /** 6.7 : fichier disparu du disque : « modifié » quel que soit le contenu. */
  #diverged = false;
  /** 0.4.0 (V2) : restrictions d'un document PMD (`setRestrictions`). */
  #restrictions: Restrictions = { rawOnly: false, readOnly: false };

  /**
   * `rich` : l'éditeur formaté partagé, ou une fonction de chargement (une
   * instance réservée à cette session : cas d'un seul document et des tests).
   */
  constructor(raw: EditorAdapter, rich: SharedRich | RichLoader) {
    this.#raw = raw;
    this.#shared = rich instanceof SharedRich ? rich : new SharedRich(rich);
    this.#saved = { markdown: raw.getMarkdown(), editor: raw, revision: raw.revision, lease: null };
    this.#borrower = {
      surrender: () => {
        this.#surrender();
      },
      onRichChange: () => {
        this.#emit();
      },
      onRichSelection: () => {
        const rich = this.#rich;
        if (rich) this.#emitSelection(rich);
      },
    };
    raw.onChange(() => {
      this.#emit();
    });
    raw.onSelectionChange(() => {
      this.#emitSelection(raw);
    });
  }

  get mode(): EditorMode {
    return this.#mode;
  }

  /** L'éditeur formaté est-il déjà chargé ? (pour l'interface : indicateur de chargement) */
  get richLoaded(): boolean {
    return this.#shared.loaded;
  }

  /** Onglet affiché (voir `suspend` / `resume`). */
  get attached(): boolean {
    return this.#attached;
  }

  /** L'éditeur formaté, si cette session l'a en prêt. */
  get #rich(): EditorAdapter | null {
    return this.#lease !== null ? this.#shared.adapter : null;
  }

  /** Éditeur qui fait foi : le formaté si on est en mode formaté ET qu'on l'a en prêt. */
  get #active(): EditorAdapter {
    const rich = this.#rich;
    return this.#mode === "rich" && rich !== null ? rich : this.#raw;
  }

  /** Markdown de l'éditeur actif (sérialisé seulement si le mode formaté a été édité). */
  getMarkdown(): string {
    return this.#active.getMarkdown();
  }

  // --- DocumentContent --------------------------------------------------------

  snapshot(): EditorSnapshot {
    const editor = this.#active;
    const inner = editor.snapshot();
    const marker: SessionMarker = {
      markdown: inner.content,
      editor,
      revision: editor.revision,
      lease: editor === this.#raw ? null : this.#lease,
      session: this,
      inner: inner.marker,
    };
    return { content: inner.content, marker };
  }

  load(content: string): void {
    this.#muted = true;
    try {
      this.#loadAll(content);
    } finally {
      this.#muted = false;
    }
    this.#emit();
    this.#selectionListeners.emit();
  }

  #loadAll(content: string): void {
    this.#diverged = false;
    this.#raw.load(content);
    const rich = this.#rich;
    if (rich !== null && this.#mode === "rich") {
      rich.load(content);
      this.#sync = { raw: this.#raw.revision, rich: rich.revision };
    } else {
      // L'éditeur formaté sera mis à jour au prochain passage en mode formaté.
      this.#sync = null;
    }
    const editor = this.#active;
    this.#saved = {
      markdown: content,
      editor,
      revision: editor.revision,
      lease: editor === this.#raw ? null : this.#lease,
    };
  }

  markSaved(marker: unknown): void {
    if (!this.#isOwnMarker(marker)) return;
    this.#diverged = false;
    if (this.#stillValid(marker)) {
      const { markdown, editor, revision, lease } = marker;
      this.#saved = { markdown, editor, revision, lease };
      marker.editor?.markSaved(marker.inner);
    } else {
      // Marqueur pris sur l'éditeur formaté, depuis rendu (changement d'onglet
      // pendant l'écriture) : seul le texte réellement écrit compte.
      this.#saved = { markdown: marker.markdown, editor: null, revision: 0, lease: null };
    }
    this.#emit();
  }

  /**
   * 6.7 : le fichier a disparu du disque, ou il a changé et n'a pas pu être relu :
   * le document est « modifié » quel que soit son contenu (une fermeture pose la
   * question ; « Enregistrer » réécrit le fichier). `false` : retour à la
   * comparaison normale (fichier de nouveau identique). Remis à `false` par `load`
   * et `markSaved`.
   */
  setDiverged(diverged: boolean): void {
    if (this.#diverged === diverged) return;
    this.#diverged = diverged;
    this.#emit();
  }

  isModified(): boolean {
    if (this.#diverged) return true;
    const editor = this.#active;
    const saved = this.#saved;
    if (
      saved.editor === editor &&
      saved.revision === editor.revision &&
      (editor === this.#raw || saved.lease === this.#lease)
    ) {
      return false;
    }
    return !editor.matches(saved.markdown);
  }

  onChange(listener: () => void): () => void {
    return this.#listeners.add(listener);
  }

  focus(): void {
    this.#active.focus();
  }

  /** 5.6 : curseur au point de dépôt, dans l'éditeur actif. */
  placeCursorAt(x: number, y: number): boolean {
    return this.#active.placeCursorAt(x, y);
  }

  /** Rechercher / remplacer de l'éditeur actif (4.9, 4.10). */
  get search(): EditorSearch | null {
    return this.#active.search ?? null;
  }

  /** Texte compté par la barre d'état (éditeur actif, sans sérialisation). */
  statsText(): string {
    return this.#active.statsText();
  }

  cursorPosition(): CursorPosition | null {
    return this.#active.cursorPosition();
  }

  #isOwnMarker(value: unknown): value is SessionMarker {
    if (typeof value !== "object" || value === null) return false;
    const v = value as Partial<SessionMarker>;
    return v.session === this && typeof v.markdown === "string" && typeof v.revision === "number";
  }

  #stillValid(marker: SessionMarker): boolean {
    if (marker.editor === this.#raw) return true;
    return (
      marker.lease !== null &&
      marker.lease === this.#lease &&
      this.#shared.isLentTo(this.#borrower, marker.lease)
    );
  }

  // --- Commandes d'édition (barre d'outils) ---------------------------------

  /**
   * 0.4.0 (V2) : document PMD : `rawOnly`, le mode formaté n'est jamais chargé
   * (`setMode` et `ensureRich` refusent) ; `readOnly`, l'éditeur brut est en lecture
   * seule et aucune commande ne s'exécute. Appelé à chaque document chargé.
   */
  setRestrictions(restrictions: Restrictions): void {
    this.#restrictions = restrictions;
    this.#raw.setReadOnly?.(restrictions.readOnly);
    this.#selectionListeners.emit();
  }

  get restrictions(): Restrictions {
    return this.#restrictions;
  }

  /** `CommandTarget` : lecture seule (aucune commande ne s'exécute). */
  get readOnly(): boolean {
    return this.#restrictions.readOnly;
  }

  /** Exécute la commande dans l'éditeur actif. */
  execute(command: EditCommand): boolean {
    if (this.#restrictions.readOnly) return false;
    if (!this.#active.commands.has(command.id)) return false;
    return this.#active.execute(command);
  }

  supports(id: CommandId): boolean {
    return this.#active.commands.has(id);
  }

  getActiveState(): ActiveState {
    return this.#active.getActiveState();
  }

  /**
   * 0.6.0 (étape 2) : « Copier le bloc de code » dans l'éditeur actif (mode formaté
   * seulement). Permis en lecture seule : copier ne modifie rien.
   */
  copyCodeBlock(): boolean {
    return this.#active.copyCodeBlock?.() ?? false;
  }

  onSelectionChange(listener: () => void): () => void {
    return this.#selectionListeners.add(listener);
  }

  /** Seuls les changements de l'éditeur actif intéressent la barre d'outils. */
  #emitSelection(source: EditorAdapter): void {
    if (source === this.#active && !this.#muted) this.#selectionListeners.emit();
  }

  // --- Bascule de mode --------------------------------------------------------

  /** Charge l'éditeur formaté (une seule fois) sans changer de mode. */
  ensureRich(): Promise<EditorAdapter> {
    if (this.#restrictions.rawOnly) {
      return Promise.reject(new Error("document PMD : pas de mode formaté"));
    }
    return this.#shared.load();
  }

  /**
   * Passe dans le mode demandé. Ne fait rien si on y est déjà.
   *
   * `stillWanted` (G2) est consulté juste après le chargement de Milkdown, qui
   * peut être long, et AVANT toute modification : s'il renvoie `false` (un autre
   * document a été chargé entre-temps), la bascule est abandonnée sans rien
   * toucher. Le test et la bascule sont synchrones l'un de l'autre.
   */
  async setMode(target: EditorMode, stillWanted?: () => boolean): Promise<void> {
    if (target === this.mode) return;
    // 0.4.0 : un document PMD ne passe jamais par Milkdown (pas même son chargement).
    if (target === "rich" && this.#restrictions.rawOnly) return;
    const rich = await this.ensureRich();
    // Une autre bascule a pu avoir lieu pendant le chargement.
    if (target === this.mode) return;
    if (stillWanted && !stillWanted()) return;

    this.#muted = true;
    try {
      if (this.#lease === null) this.#borrow(rich);
      this.#switchTo(target, rich);
    } finally {
      this.#muted = false;
    }
    this.#emit();
    // Nouvel éditeur actif : la barre d'outils doit relire son état et ses commandes.
    this.#selectionListeners.emit();
  }

  #switchTo(target: EditorMode, rich: EditorAdapter): void {
    const from = this.#active;
    const to = target === "rich" ? rich : this.#raw;
    const hint = from.getCursorHint();

    if (!this.#inSync(rich)) {
      // L'éditeur qu'on quitte a changé : on transmet son contenu.
      // - vers le formaté : historique remis à zéro (les deux modèles diffèrent) ;
      // - vers le brut : remplacement minimal, annulable par Ctrl+Z en mode brut.
      to.setMarkdown(from.getMarkdown(), { resetHistory: to === rich });
      this.#sync = { raw: this.#raw.revision, rich: rich.revision };
    }

    this.#mode = target;
    if (this.#attached) {
      from.setVisible(false);
      to.setVisible(true);
    }
    to.setCursorHint(hint);
  }

  /** Emprunte l'éditeur formaté et lui donne le contenu de l'éditeur brut. */
  #borrow(rich: EditorAdapter): void {
    this.#lease = this.#shared.lend(this.#borrower);
    // Nouvel historique : celui d'un autre onglet ne doit pas s'appliquer ici.
    // `setMarkdown` ne sérialise rien : sans édition, Milkdown rendra cette source.
    rich.setMarkdown(this.#raw.getMarkdown(), { resetHistory: true });
    this.#sync = { raw: this.#raw.revision, rich: rich.revision };
  }

  // --- Onglets : prêt de l'éditeur formaté ------------------------------------

  /**
   * L'onglet n'est plus affiché : éditeurs masqués, éditeur formaté rendu (son
   * contenu recopié dans l'éditeur brut seulement s'il a été édité).
   */
  suspend(): void {
    if (!this.#attached) return;
    this.#attached = false;
    if (this.#lease !== null) {
      this.#surrender();
      this.#shared.release(this.#borrower);
    }
    this.#raw.setVisible(false);
  }

  /** L'onglet est affiché à nouveau ; en mode formaté, il reprend l'éditeur partagé. */
  async resume(): Promise<void> {
    if (this.#attached) return;
    this.#attached = true;
    if (this.#mode === "rich") {
      const rich = await this.#shared.load();
      // `suspend` a pu être appelé pendant le chargement (changement d'onglet rapide).
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- modifié pendant l'attente
      if (!this.#attached) return;
      this.#muted = true;
      try {
        this.#borrow(rich);
        this.#raw.setVisible(false);
        rich.setVisible(true);
        rich.setCursorHint(this.#richHint ?? this.#raw.getCursorHint());
      } finally {
        this.#muted = false;
      }
    } else {
      this.#raw.setVisible(true);
    }
    this.#emit();
    this.#selectionListeners.emit();
  }

  /** Rend l'éditeur formaté (appelé par `suspend` ou par `SharedRich.lend`). */
  #surrender(): void {
    const rich = this.#rich;
    if (rich === null) return;
    this.#muted = true;
    try {
      if (this.#mode === "rich") {
        this.#richHint = rich.getCursorHint();
        if (!this.#inSync(rich)) {
          // Édité en mode formaté : l'éditeur brut reçoit le Markdown sérialisé.
          this.#raw.setMarkdown(rich.getMarkdown(), { resetHistory: false });
        }
        this.#raw.setCursorHint(this.#richHint);
      }
      if (this.#saved.editor === rich) {
        this.#saved = { markdown: this.#saved.markdown, editor: null, revision: 0, lease: null };
      }
      rich.setVisible(false);
    } finally {
      this.#muted = false;
    }
    this.#sync = null;
    this.#lease = null;
    this.#emit();
  }

  #emit(): void {
    if (!this.#muted) this.#listeners.emit();
  }

  #inSync(rich: EditorAdapter): boolean {
    const sync = this.#sync;
    return sync !== null && sync.raw === this.#raw.revision && sync.rich === rich.revision;
  }
}
