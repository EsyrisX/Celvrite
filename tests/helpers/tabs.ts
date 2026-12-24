/**
 * Onglets réels pour les tests (jsdom) : CodeMirror par onglet, un Milkdown
 * partagé, FileController et ModeController branchés sur une fausse API de
 * fichiers (disque en mémoire, pannes d'écriture programmables).
 */
import { EditorView } from "@codemirror/view";
import { isolateHistory } from "@codemirror/commands";
import { closeHistory } from "@milkdown/kit/prose/history";
import type { EditorView as PmView } from "@milkdown/kit/prose/view";
import { createRawEditor } from "../../src/editor/raw";
import { createRichEditor } from "../../src/editor/rich";
import type {
  DialogApi,
  DocId,
  FileApi,
  LoadedImage,
  OpenOutcome,
  PmdFileApi,
  SaveRequest,
  UnsavedChoice,
} from "../../src/ipc";
import type { EditorAdapter, EditorMode } from "../../src/editor/types";
import { ImageCache } from "../../src/state/images";
import { SharedRich } from "../../src/state/session";
import { Workspace, type Tab } from "../../src/state/workspace";
import { clearInfoOnTabChange, createTabFactory } from "../../src/state/tab-factory";
import { createNotifier, type Notifier } from "../../src/ui/notify";
import { formatLog, type Logger } from "../../src/ipc/log";

/** Disque simulé : contenu écrit par document, pannes programmables. */
export class FakeDisk {
  readonly files = new Map<DocId, string>();
  readonly released: DocId[] = [];
  readonly saves: { docId: DocId; content: string }[] = [];
  nextId = 100;
  /** Prochaines écritures à faire échouer. */
  failures = 0;
  /** Réponses aux questions « Enregistrer les modifications ? » (dans l'ordre). */
  answers: UnsavedChoice[] = [];
  asked: string[] = [];
  /** Écritures en attente (pour tester les opérations concurrentes). */
  hold: Promise<void> | null = null;
  /** 6.2 : question « Enregistrer ? » retenue (affichée) jusqu'à ce que la promesse se résolve. */
  questionGate: Promise<void> | null = null;
  /** Réponses successives du dialogue « Ouvrir » (`null` : annulé). */
  toOpen: (OpenOutcome | null)[] = [];
  /** Fichiers récents : réponse de Rust par identifiant (absent : `recentMissing`). */
  recent = new Map<number, OpenOutcome>();

  api(): FileApi {
    return {
      openDialog: () => Promise.resolve(this.toOpen.shift() ?? null),
      save: async (docId: DocId, req: SaveRequest) => {
        if (this.hold) await this.hold;
        if (this.failures > 0) {
          this.failures--;
          // Tauri rejette avec l'objet AppError sérialisé, pas avec une Error.
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw { kind: "io", path: `/doc${String(docId)}.md`, detail: "panne simulée" };
        }
        this.files.set(docId, req.content);
        this.saves.push({ docId, content: req.content });
      },
      saveAs: (_docId, _name, req) => {
        if (this.failures > 0) {
          this.failures--;
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- objet AppError, comme Tauri
          return Promise.reject({ kind: "io", path: "/nouveau.md", detail: "panne simulée" });
        }
        const docId = this.nextId++;
        this.files.set(docId, req.content);
        this.saves.push({ docId, content: req.content });
        return Promise.resolve({ docId, path: `/doc${String(docId)}.md` });
      },
      release: (docId: DocId) => {
        this.released.push(docId);
        return Promise.resolve();
      },
      askUnsavedChanges: async (name: string) => {
        this.asked.push(name);
        if (this.questionGate) await this.questionGate;
        return this.answers.shift() ?? "cancel";
      },
      askUnsavedChangesMany: async (names: readonly string[]) => {
        this.asked.push(names.join(" + "));
        if (this.questionGate) await this.questionGate;
        return this.answers.shift() ?? "cancel";
      },
    };
  }
}

/** Fichier tel que Rust le renvoie après « Ouvrir ». */
export function opened(docId: DocId, content: string): OpenOutcome {
  return {
    kind: "opened",
    docId,
    path: `/doc${String(docId)}.md`,
    content,
    lineEnding: "lf",
    hasBom: false,
    mixedLineEndings: false,
    loneCr: false,
  };
}

/** V2 (0.4.0) : document PMD ouvert (corps seul dans `content`, état de Rust). */
export function openedPmd(
  docId: DocId,
  content: string,
  pmd: NonNullable<Extract<OpenOutcome, { kind: "opened" }>["pmd"]>,
): Extract<OpenOutcome, { kind: "opened" }> {
  return {
    kind: "opened",
    docId,
    path: `/doc${String(docId)}.pmd`,
    content,
    lineEnding: "lf",
    hasBom: false,
    mixedLineEndings: false,
    loneCr: false,
    pmd,
  };
}

export interface TabsFixture {
  workspace: Workspace;
  disk: FakeDisk;
  errors: string[];
  host: HTMLElement;
  /** Vue ProseMirror de l'éditeur formaté partagé (après son premier chargement). */
  richView(): PmView;
  /** Messages affichés (vrai notificateur, comme dans main.ts). */
  notices: HTMLElement;
  notify: Notifier;
  /** Messages d'information visibles en ce moment. */
  infoMessages(): string[];
  /** Lignes du journal de diagnostic (G1). */
  logs: string[];
  destroy(): void;
}

const yes: DialogApi = { confirm: () => Promise.resolve(true) };

const rawViews = new WeakMap<Tab, EditorView>();

/** Vue CodeMirror de l'éditeur brut de l'onglet. */
export function rawView(tab: Tab): EditorView {
  const view = rawViews.get(tab);
  if (!view) throw new Error("onglet inconnu");
  return view;
}

export interface TabsFixtureOptions {
  /** Valeur fixe, ou lue à chaque nouvel onglet (réglage modifiable, 4.14). */
  defaultMode?: EditorMode | (() => EditorMode);
  /** Espion : chaque contenu confié à Milkdown (`load` ou `setMarkdown`). */
  onRichContent?: (markdown: string) => void;
  /** Retarde le chargement de Milkdown (bascule de démarrage lente, G2). */
  holdRich?: () => Promise<void>;
  /** 5.5 : lecture d'image (double de `read_image`). */
  readImage?: (docId: DocId | null, target: string) => Promise<LoadedImage>;
  /** 5.6 : ouverture d'un `.md` déposé (double de `open_dropped`). */
  openDropped?: (dropId: number) => Promise<OpenOutcome>;
  /** 6.1 : ouverture d'un fichier reçu du système (double de `open_launched`). */
  openLaunched?: (id: number) => Promise<OpenOutcome>;
  /** E1, E2 (0.4.0) : enregistrement des PMD (double de `save_pmd`, `pmd_save_as_*`). */
  pmdFiles?: PmdFileApi;
  /** Questions à deux boutons (défaut : toujours « oui »). */
  confirm?: DialogApi["confirm"];
  /** 6.3 : question et lecture d'un gros fichier (doubles). */
  largeFiles?: {
    confirm(name: string, size: number): Promise<boolean>;
    open(token: number): Promise<OpenOutcome>;
  };
}

/** Enveloppe l'éditeur formaté pour observer ce qu'on lui donne à analyser. */
function spyRich(editor: EditorAdapter, spy: (markdown: string) => void): EditorAdapter {
  return new Proxy(editor, {
    get(target, property) {
      if (property === "load" || property === "setMarkdown") {
        const method = property === "load" ? target.load : target.setMarkdown;
        return (markdown: string, ...rest: unknown[]) => {
          spy(markdown);
          return (method as (md: string, ...a: unknown[]) => unknown).call(
            target,
            markdown,
            ...rest,
          );
        };
      }
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === "function"
        ? (value as (...a: unknown[]) => unknown).bind(target)
        : value;
    },
  });
}

export function createTabsFixture(options: TabsFixtureOptions = {}): TabsFixture {
  const host = document.createElement("div");
  document.body.append(host);
  const disk = new FakeDisk();
  const api = disk.api();
  const errors: string[] = [];
  let pm: PmView | null = null;
  const shared = new SharedRich(async () => {
    if (options.holdRich) await options.holdRich();
    const editor = await createRichEditor(host, {
      onView: (v) => {
        pm = v;
      },
      // Comme main.ts : cache d'images de l'onglet actif.
      images: {
        load: (target) => workspace.active.images.load(target),
        scope: () => workspace.active.images.scope(),
        // Cache vidé (chemin changé), ou autre onglet affiché : l'éditeur partagé
        // peut garder une vue d'image dont la cible s'écrit pareil (même texte dans
        // les deux onglets). Vérifié une tâche plus tard, une fois le contenu de
        // l'onglet affiché en place.
        onScopeChange: (listener) => {
          const offClear = ImageCache.onAnyClear(listener);
          const offTabs = workspace.onChange(() => setTimeout(listener, 0));
          return () => {
            offClear();
            offTabs();
          };
        },
      },
    });
    return options.onRichContent ? spyRich(editor, options.onRichContent) : editor;
  });
  const notices = document.createElement("div");
  document.body.append(notices);
  const notify = createNotifier(notices);
  const logs: string[] = [];
  const log: Logger = (event, fields) => logs.push(formatLog(event, fields));
  // Le MÊME câblage que main.ts (G3) : seuls l'éditeur et les API changent.
  const factory = createTabFactory({
    shared,
    files: api,
    ...(options.pmdFiles ? { pmdFiles: options.pmdFiles } : {}),
    dialogs: options.confirm ? { confirm: options.confirm } : yes,
    createRaw: () => createRawEditor(host),
    notify,
    notifyError: (m) => errors.push(m),
    clearInfo: () => {
      notify.clearInfo();
    },
    onLoading: () => undefined,
    log,
    ...(options.readImage ? { readImage: options.readImage } : {}),
  });
  const workspace = new Workspace({
    createTab: (id): Tab => {
      const tab = factory(id);
      const pane = host.lastElementChild?.querySelector<HTMLElement>(".cm-editor");
      const view = pane ? EditorView.findFromDOM(pane) : null;
      if (!view) throw new Error("vue CodeMirror introuvable");
      rawViews.set(tab, view);
      return tab;
    },
    releaseDocument: (docId) => {
      void api.release(docId);
    },
    ...(options.openDropped ? { drops: { open: options.openDropped } } : {}),
    ...(options.largeFiles ? { largeFiles: options.largeFiles } : {}),
    ...(options.openLaunched ? { launches: { open: options.openLaunched } } : {}),
    api,
    recent: {
      open: (id: number) => {
        const outcome = disk.recent.get(id);
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- objet AppError, comme Tauri
        if (!outcome) return Promise.reject({ kind: "recentMissing", path: `/r${String(id)}.md` });
        return Promise.resolve(outcome);
      },
    },
    notifyError: (m) => errors.push(m),
    defaultMode: () => {
      const mode = options.defaultMode ?? "raw";
      return typeof mode === "function" ? mode() : mode;
    },
    log,
  });
  clearInfoOnTabChange(workspace, () => {
    notify.clearInfo();
  });
  return {
    workspace,
    disk,
    errors,
    host,
    richView: () => {
      if (!pm) throw new Error("Milkdown pas encore chargé");
      return pm;
    },
    notices,
    notify,
    infoMessages: () =>
      [...notices.querySelectorAll(".ml-notice--info")].map(
        (n) => n.querySelector("span")?.textContent ?? "",
      ),
    logs,
    destroy: () => {
      for (const tab of workspace.tabs) tab.destroy();
      host.remove();
      notices.remove();
    },
  };
}

/** Charge un « fichier » dans l'onglet (comme une ouverture réussie). */
export function loadFile(tab: Tab, docId: DocId, content: string): void {
  tab.session.load(content);
  tab.store.update({ docId, path: `/doc${String(docId)}.md`, modified: false });
}

/**
 * Frappe de `text` à la fin du dernier paragraphe, comme au clavier, dans
 * l'éditeur actif de l'onglet ; une étape d'annulation à elle seule.
 */
export function typeAtEnd(fx: TabsFixture, tab: Tab, text: string): void {
  if (tab.session.mode === "rich") {
    const view = fx.richView();
    const at = view.state.doc.content.size - 1;
    const tr = view.state.tr.insertText(text, at);
    view.dispatch(closeHistory(tr));
    return;
  }
  const view = rawView(tab);
  const length = view.state.doc.length;
  const at = view.state.doc.sliceString(length - 1) === "\n" ? length - 1 : length;
  view.dispatch({
    changes: { from: at, insert: text },
    userEvent: "input.type",
    annotations: isolateHistory.of("full"),
  });
}
