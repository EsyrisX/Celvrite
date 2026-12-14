/**
 * Session d'un document : coordonne l'éditeur brut (toujours présent) et
 * l'éditeur formaté (créé au premier passage en mode formaté), et porte la
 * référence « version enregistrée » commune aux deux.
 *
 * Règles de sécurité (voir CLAUDE.md) appliquées ici :
 * - bascule sans édition = aucun octet modifié : si l'éditeur qu'on quitte n'a
 *   pas changé depuis la dernière synchronisation (même révision), l'autre
 *   éditeur n'est pas touché du tout ;
 * - changer de mode ne remet jamais « modifié » à zéro : l'état est recalculé en
 *   comparant le contenu de l'éditeur actif à la version enregistrée ;
 * - un document n'est « enregistré » que pour la version réellement écrite
 *   (marqueur `snapshot` / `markSaved`, comme en phase 1).
 *
 * Ce module ne connaît ni CodeMirror ni Milkdown : seulement `EditorAdapter`.
 * L'éditeur formaté est fourni par une fonction de chargement injectée (en
 * pratique un `import()` dynamique, voir `main.ts`).
 */
import {
  Listeners,
  type DocumentContent,
  type EditorAdapter,
  type EditorMode,
  type EditorSnapshot,
} from "../editor/types";

/** Version enregistrée : contenu, éditeur qui l'a produite et sa révision à ce moment. */
interface SavedRef {
  readonly markdown: string;
  readonly editor: EditorAdapter;
  readonly revision: number;
}

/** Marqueur renvoyé par `snapshot()` de la session. */
interface SessionMarker extends SavedRef {
  readonly inner: unknown;
}

function isSessionMarker(value: unknown): value is SessionMarker {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.markdown === "string" && typeof v.revision === "number" && "editor" in v;
}

/** Révisions des deux éditeurs au moment où ils avaient le même contenu. */
interface SyncPoint {
  readonly raw: number;
  readonly rich: number;
}

export type RichLoader = () => Promise<EditorAdapter>;

export class DocumentSession implements DocumentContent {
  readonly #raw: EditorAdapter;
  readonly #loadRich: RichLoader;
  readonly #listeners = new Listeners();
  #rich: EditorAdapter | null = null;
  #richPromise: Promise<EditorAdapter> | null = null;
  #active: EditorAdapter;
  #saved: SavedRef;
  #sync: SyncPoint | null = null;
  /** Vrai pendant une opération composée : une seule notification à la fin. */
  #muted = false;

  constructor(raw: EditorAdapter, loadRich: RichLoader) {
    this.#raw = raw;
    this.#loadRich = loadRich;
    this.#active = raw;
    this.#saved = { markdown: raw.getMarkdown(), editor: raw, revision: raw.revision };
    raw.onChange(() => {
      this.#emit();
    });
  }

  get mode(): EditorMode {
    return this.#active.mode;
  }

  /** L'éditeur formaté est-il déjà chargé ? (pour l'interface : indicateur de chargement) */
  get richLoaded(): boolean {
    return this.#rich !== null;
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
  }

  #loadAll(content: string): void {
    this.#raw.load(content);
    if (this.#rich !== null && this.#active === this.#rich) {
      this.#rich.load(content);
      this.#sync = { raw: this.#raw.revision, rich: this.#rich.revision };
    } else {
      // L'éditeur formaté (masqué) sera mis à jour au prochain passage en mode formaté.
      this.#sync = null;
    }
    const editor = this.#active;
    this.#saved = { markdown: content, editor, revision: editor.revision };
  }

  markSaved(marker: unknown): void {
    if (!isSessionMarker(marker)) return;
    this.#saved = { markdown: marker.markdown, editor: marker.editor, revision: marker.revision };
    marker.editor.markSaved(marker.inner);
    this.#emit();
  }

  isModified(): boolean {
    const editor = this.#active;
    const saved = this.#saved;
    if (saved.editor === editor && saved.revision === editor.revision) return false;
    return !editor.matches(saved.markdown);
  }

  onChange(listener: () => void): () => void {
    return this.#listeners.add(listener);
  }

  focus(): void {
    this.#active.focus();
  }

  // --- Bascule de mode --------------------------------------------------------

  /** Charge l'éditeur formaté (une seule fois) sans changer de mode. */
  ensureRich(): Promise<EditorAdapter> {
    this.#richPromise ??= this.#loadRich().then(
      (rich) => {
        rich.setVisible(false);
        rich.onChange(() => {
          this.#emit();
        });
        this.#rich = rich;
        return rich;
      },
      (err: unknown) => {
        // Échec (ex. import impossible) : on pourra réessayer plus tard.
        this.#richPromise = null;
        throw err;
      },
    );
    return this.#richPromise;
  }

  /** Passe dans le mode demandé. Ne fait rien si on y est déjà. */
  async setMode(target: EditorMode): Promise<void> {
    if (target === this.mode) return;
    const rich = await this.ensureRich();
    // Une autre bascule a pu avoir lieu pendant le chargement.
    if (target === this.mode) return;

    this.#muted = true;
    try {
      this.#switchTo(target === "rich" ? rich : this.#raw, rich);
    } finally {
      this.#muted = false;
    }
    this.#emit();
  }

  #switchTo(to: EditorAdapter, rich: EditorAdapter): void {
    const from = this.#active;
    const hint = from.getCursorHint();

    if (!this.#inSync(rich)) {
      // L'éditeur qu'on quitte a changé : on transmet son contenu.
      // - vers le formaté : historique remis à zéro (les deux modèles diffèrent) ;
      // - vers le brut : remplacement minimal, annulable par Ctrl+Z en mode brut.
      to.setMarkdown(from.getMarkdown(), { resetHistory: to === rich });
      this.#sync = { raw: this.#raw.revision, rich: rich.revision };
    }

    from.setVisible(false);
    to.setVisible(true);
    this.#active = to;
    to.setCursorHint(hint);
  }

  #emit(): void {
    if (!this.#muted) this.#listeners.emit();
  }

  #inSync(rich: EditorAdapter): boolean {
    const sync = this.#sync;
    return sync !== null && sync.raw === this.#raw.revision && sync.rich === rich.revision;
  }
}
