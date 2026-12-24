/**
 * Sauvegarde automatique dans le fichier (6.9), désactivée par défaut.
 *
 * Quand le réglage est activé, un document modifié est enregistré
 * `AUTO_SAVE_IDLE_MS` après la dernière frappe, par le MÊME chemin que Ctrl+S
 * (`FileController.saveQuietly` : écriture atomique côté Rust, `snapshot` /
 * `markSaved`, donc règles 1 et 2). Délai proposé : 5 s, assez long pour ne pas
 * écrire au milieu d'une phrase (et ne pas réveiller sans cesse les programmes qui
 * surveillent le dossier : synchronisation, gestion de versions), assez court pour
 * qu'un plantage coûte peu (la récupération de 6.8 couvre le reste).
 *
 * Jamais :
 * - pour un document sans titre (il faudrait un dialogue « Enregistrer sous ») ;
 * - pendant un conflit non réglé, si le fichier a disparu, ou s'il a changé et n'a
 *   pas pu être relu (6.7, `FileWatcher.blocksAutoSave`) ;
 * - pendant une fermeture (la question « Enregistrer ? » décide) ;
 * - après une erreur d'écriture (lecture seule, disque plein...) : UN message, puis
 *   la sauvegarde automatique est suspendue pour ce document jusqu'à un
 *   enregistrement manuel réussi.
 *
 * E3 (0.4.0) : un document PMD passe par la même vérification que Ctrl+S. Un refus
 * (le fichier ne serait pas valide) n'écrit rien et n'ouvre aucune fenêtre : la
 * sauvegarde automatique s'arrête pour ce document jusqu'à sa prochaine modification,
 * et la barre d'état le dit (`DocumentState.autoSaveNote`). Les copies de
 * récupération continuent (6.8).
 */
import { t } from "../i18n";
import { noLog, type Logger } from "../ipc/log";
import { errorMessage } from "../ui/errors";
import { pmdRefusalShort } from "../ui/pmd-refusal";
import { displayName } from "../ui/title";
import type { Clock } from "./recovery";
import type { Tab, Workspace } from "./workspace";

/** Délai sans frappe avant l'enregistrement automatique. */
export const AUTO_SAVE_IDLE_MS = 5_000;

export interface AutoSaverDeps {
  readonly workspace: Workspace;
  /** Réglage courant (lu à chaque fois : un changement s'applique aussitôt). */
  readonly enabled: () => boolean;
  /** 6.7 : conflit en attente, fichier disparu ou illisible. */
  readonly blocked: (tab: Tab) => boolean;
  readonly notify: (message: string, kind: "error" | "info") => void;
  readonly clock?: Clock;
  readonly log?: Logger;
}

interface TabAuto {
  timer: unknown;
  /** Après une erreur : plus rien jusqu'à un enregistrement manuel réussi. */
  suspended: boolean;
  /** Enregistrement automatique en cours (pour distinguer un enregistrement manuel). */
  saving: boolean;
  /** E3 : PMD refusé : plus rien jusqu'à la prochaine modification du document. */
  refused: boolean;
  unsubscribe: () => void;
}

const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export class AutoSaver {
  readonly #deps: AutoSaverDeps;
  readonly #clock: Clock;
  readonly #tabs = new Map<Tab, TabAuto>();

  constructor(deps: AutoSaverDeps) {
    this.#deps = deps;
    this.#clock = deps.clock ?? realClock;
    for (const tab of deps.workspace.tabs) this.#attach(tab);
    deps.workspace.onChange(() => {
      for (const tab of deps.workspace.tabs) if (!this.#tabs.has(tab)) this.#attach(tab);
    });
    deps.workspace.onRemove((tab) => {
      const auto = this.#tabs.get(tab);
      if (!auto) return;
      this.#cancel(auto);
      auto.unsubscribe();
      this.#tabs.delete(tab);
    });
  }

  #log(event: string, fields: Record<string, string | number | boolean | null>): void {
    (this.#deps.log ?? noLog)(`sauvegarde-auto.${event}`, fields);
  }

  /** Le réglage vient de changer : activé, les documents modifiés sont programmés. */
  settingChanged(): void {
    for (const [tab, auto] of this.#tabs) {
      if (this.#deps.enabled()) this.#schedule(tab);
      else this.#cancel(auto);
    }
  }

  /** Sauvegarde automatique suspendue pour cet onglet (après une erreur) ? */
  isSuspended(tab: Tab): boolean {
    return this.#tabs.get(tab)?.suspended ?? false;
  }

  #attach(tab: Tab): void {
    const auto: TabAuto = {
      timer: null,
      suspended: false,
      saving: false,
      refused: false,
      unsubscribe: () => undefined,
    };
    const offContent = tab.session.onChange(() => {
      // E3 : une modification (ou un enregistrement) lève l'arrêt dû à un refus.
      if (auto.refused && !auto.saving) {
        auto.refused = false;
        tab.store.update({ autoSaveNote: null });
      }
      this.#schedule(tab);
    });
    const offSaved = tab.files.onSaved(() => {
      // Enregistrement manuel réussi : la sauvegarde automatique reprend.
      if (!auto.saving && auto.suspended) {
        auto.suspended = false;
        this.#log("reprise", { tab: tab.id });
      }
    });
    auto.unsubscribe = () => {
      offContent();
      offSaved();
    };
    this.#tabs.set(tab, auto);
  }

  #cancel(auto: TabAuto): void {
    if (auto.timer !== null) this.#clock.clearTimeout(auto.timer);
    auto.timer = null;
  }

  #schedule(tab: Tab): void {
    const auto = this.#tabs.get(tab);
    if (!auto) return;
    this.#cancel(auto);
    if (!this.#deps.enabled() || auto.suspended || auto.refused) return;
    if (tab.store.state.docId === null || !tab.session.isModified()) return;
    auto.timer = this.#clock.setTimeout(() => {
      auto.timer = null;
      void this.#run(tab, auto);
    }, AUTO_SAVE_IDLE_MS);
  }

  async #run(tab: Tab, auto: TabAuto): Promise<void> {
    const ws = this.#deps.workspace;
    if (!this.#deps.enabled() || auto.suspended || auto.refused || !ws.tabs.includes(tab)) return;
    if (tab.store.state.docId === null || !tab.session.isModified()) return;
    if (ws.closing || this.#deps.blocked(tab) || tab.files.busy) {
      // Fermeture, conflit, fichier disparu, autre opération : on réessaiera à la
      // prochaine frappe (ou après l'opération, voir ci-dessous).
      this.#log("reportée", { tab: tab.id });
      if (tab.files.busy && !ws.closing && !this.#deps.blocked(tab)) {
        await tab.files.whenIdle();
        this.#schedule(tab);
      }
      return;
    }
    auto.saving = true;
    let result: Awaited<ReturnType<Tab["files"]["saveQuietly"]>>;
    try {
      result = await tab.files.saveQuietly();
    } finally {
      auto.saving = false;
    }
    if (result === "saved") {
      this.#log("enregistré", { tab: tab.id });
      return;
    }
    if (result === "skipped") return;
    if ("refused" in result) {
      auto.refused = true;
      this.#log("refusée-pmd", { tab: tab.id, reason: result.refused.reason });
      tab.store.update({ autoSaveNote: t.pmd.autoSaveRefused(pmdRefusalShort(result.refused)) });
      return;
    }
    auto.suspended = true;
    this.#log("suspendue", { tab: tab.id });
    this.#deps.notify(
      t.autoSave.suspended(displayName(tab.store.state), errorMessage(result.error)),
      "error",
    );
  }
}
