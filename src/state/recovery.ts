/**
 * Récupération après plantage (6.8), côté front.
 *
 * `RecoveryWriter` : pour chaque onglet MODIFIÉ (documents sans titre compris),
 * une copie est écrite par Rust dans le dossier de données de MarkLite, 2 s après la
 * dernière frappe et au plus une fois toutes les 30 s par document. Elle ne touche
 * jamais le fichier du document et ne marque rien « enregistré » (règles 1 et 2).
 * Elle est effacée dès que le document n'est plus modifié (enregistrement réussi,
 * rechargement, Ctrl+Z jusqu'à la version enregistrée) et quand l'onglet est fermé
 * (« Ne pas enregistrer » compris). À la fermeture normale de l'application, Rust
 * efface toutes les copies de la session.
 *
 * `restoreAfterCrash` : au démarrage, pour chaque copie laissée par une instance
 * arrêtée, la question « Récupérer » (réponse par défaut) / « Ignorer » (clic
 * explicite : la copie est effacée) / « Plus tard » (aussi la réponse si le dialogue
 * est fermé : la copie est gardée pour le prochain démarrage).
 */
import type { Choice, ChoiceText, RecoveryApi, RecoveryItem } from "../ipc";
import { t } from "../i18n";
import { noLog, type Logger } from "../ipc/log";
import { displayName } from "../ui/title";
import type { Tab, Workspace } from "./workspace";

/** Délai après la dernière frappe. */
export const RECOVERY_IDLE_MS = 2_000;
/** Intervalle minimal entre deux copies d'un même document. */
export const RECOVERY_MIN_INTERVAL_MS = 30_000;

export interface Clock {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export interface RecoveryWriterDeps {
  readonly workspace: Workspace;
  readonly api: Pick<RecoveryApi, "save" | "clear">;
  readonly clock?: Clock;
  readonly log?: Logger;
}

interface TabCopy {
  timer: unknown;
  /** Date de la dernière copie (`null` : aucune). */
  lastWrite: number | null;
  /** Une copie existe peut-être côté Rust. */
  written: boolean;
  unsubscribe: () => void;
}

export class RecoveryWriter {
  readonly #deps: RecoveryWriterDeps;
  readonly #clock: Clock;
  readonly #tabs = new Map<Tab, TabCopy>();

  constructor(deps: RecoveryWriterDeps) {
    this.#deps = deps;
    this.#clock = deps.clock ?? realClock;
    for (const tab of deps.workspace.tabs) this.#attach(tab);
    deps.workspace.onChange(() => {
      for (const tab of deps.workspace.tabs) if (!this.#tabs.has(tab)) this.#attach(tab);
    });
    deps.workspace.onRemove((tab) => {
      this.#detach(tab);
    });
  }

  #log(event: string, fields: Record<string, string | number | boolean | null>): void {
    (this.#deps.log ?? noLog)(`récupération.${event}`, fields);
  }

  #attach(tab: Tab): void {
    const offContent = tab.session.onChange(() => {
      this.#changed(tab);
    });
    const offStore = tab.store.subscribe((state, previous) => {
      // Plus modifié (enregistré, rechargé, annulé jusqu'à la version enregistrée).
      if (previous.modified && !state.modified) this.#forget(tab);
    });
    this.#tabs.set(tab, {
      timer: null,
      lastWrite: null,
      written: false,
      unsubscribe: () => {
        offContent();
        offStore();
      },
    });
    // Onglet déjà modifié quand on le découvre (copie récupérée au démarrage).
    if (tab.session.isModified()) this.#changed(tab);
  }

  #detach(tab: Tab): void {
    const copy = this.#tabs.get(tab);
    if (!copy) return;
    this.#forget(tab);
    copy.unsubscribe();
    this.#tabs.delete(tab);
  }

  /** Annule la copie prévue et efface celle qui existe. */
  #forget(tab: Tab): void {
    const copy = this.#tabs.get(tab);
    if (!copy) return;
    if (copy.timer !== null) this.#clock.clearTimeout(copy.timer);
    copy.timer = null;
    if (copy.written) {
      copy.written = false;
      copy.lastWrite = null;
      this.#log("effacée", { tab: tab.id });
      void this.#deps.api.clear(tab.id).catch(() => undefined);
    }
  }

  #changed(tab: Tab): void {
    const copy = this.#tabs.get(tab);
    if (!copy) return;
    if (!tab.session.isModified()) return;
    if (copy.timer !== null) this.#clock.clearTimeout(copy.timer);
    const now = this.#clock.now();
    let due = now + RECOVERY_IDLE_MS;
    if (copy.lastWrite !== null) due = Math.max(due, copy.lastWrite + RECOVERY_MIN_INTERVAL_MS);
    copy.timer = this.#clock.setTimeout(() => {
      copy.timer = null;
      this.#write(tab);
    }, due - now);
  }

  #write(tab: Tab): void {
    const copy = this.#tabs.get(tab);
    if (!copy || !tab.session.isModified()) return;
    const state = tab.store.state;
    copy.lastWrite = this.#clock.now();
    copy.written = true;
    this.#log("copie", { tab: tab.id, withPath: state.docId !== null });
    this.#deps.api
      .save(tab.id, {
        name: displayName(state),
        docId: state.docId,
        content: tab.session.getMarkdown(),
        lineEnding: state.lineEnding,
        hasBom: state.hasBom,
        mode: tab.session.mode,
      })
      .catch(() => {
        // Pas de message (rien n'est perdu tant que l'application tourne) ; on
        // réessaiera à la prochaine frappe.
        this.#log("copie.échec", { tab: tab.id });
      });
  }
}

export interface RestoreDeps {
  readonly workspace: Workspace;
  readonly api: Pick<RecoveryApi, "pending" | "restore" | "discard">;
  readonly choose: (text: ChoiceText) => Promise<Choice>;
  readonly notify: (message: string, kind: "error" | "info") => void;
  readonly log?: Logger;
}

/** Au démarrage : propose chaque copie laissée par une instance arrêtée. */
export async function restoreAfterCrash(deps: RestoreDeps): Promise<void> {
  const log = deps.log ?? noLog;
  let items: RecoveryItem[];
  try {
    items = await deps.api.pending();
  } catch {
    return;
  }
  if (items.length > 0) log("récupération.proposée", { count: items.length });
  for (const item of items) {
    const choice = await deps.choose({
      title: t.recovery.title,
      message: t.recovery.message(item.name, item.savedAt, item),
      safe: t.recovery.restore,
      risky: t.recovery.ignore,
      later: t.recovery.later,
    });
    if (choice === "later") {
      // Copie gardée : proposée de nouveau au prochain démarrage.
      log("récupération.reportée", { id: item.id });
      deps.notify(t.recovery.postponed(item.name), "info");
      continue;
    }
    if (choice === "risky") {
      log("récupération.ignorée", { id: item.id });
      await deps.api.discard(item.id).catch(() => undefined);
      continue;
    }
    const tab = await deps.workspace.openRecovered((key) => deps.api.restore(item.id, key));
    if (!tab) continue;
    log("récupération.récupérée", { id: item.id, tab: tab.id });
    const name = item.name;
    // E3 (0.4.0) : le corps d'un PMD dont le fichier a changé ou disparu devient un
    // document Markdown sans titre (le fichier n'est pas touché).
    const pmdAsMarkdown = /\.pmd$/iu.test(name) && tab.store.state.pmd === null;
    deps.notify(
      pmdAsMarkdown
        ? t.recovery.restoredPmdAsMarkdown(name)
        : item.fileChanged
          ? t.recovery.restoredChanged(name)
          : t.recovery.restored(name),
      "info",
    );
  }
}
