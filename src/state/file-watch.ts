/**
 * Fichier modifié, supprimé ou renommé par un autre programme (6.7), côté front.
 *
 * Rust surveille les dossiers et compare le contenu du disque à ce que MarkLite y a
 * lu ou écrit (empreinte, jamais la date). Ici, on décide quoi faire, onglet par
 * onglet, quand Rust signale un document, quand un onglet est activé et quand la
 * fenêtre reprend le focus (filet pour les lecteurs réseau et les systèmes de
 * fichiers sans notifications) :
 *
 * - fichier identique : rien (et si l'onglet était marqué « disparu », il redevient
 *   normal : « enregistré » si son texte n'a pas changé) ;
 * - modifié ailleurs, onglet NON modifié : rechargement automatique (mêmes règles
 *   que « Ouvrir » : UTF-8, 20 Mo, décision de mode avant le chargement) et message ;
 * - modifié ailleurs, onglet modifié : question « Garder ma version » (réponse par
 *   défaut) / « Recharger (perdre mes modifications) » (clic explicite seulement) /
 *   « Décider plus tard » (aussi la réponse si on ferme le dialogue : rien ne
 *   change, la question revient à la prochaine activation de l'onglet). Jamais de
 *   rechargement sans réponse. Onglet inactif ou fenêtre sans le focus : la question
 *   attend l'activation de l'onglet ou le retour du focus (rien ne vole le focus) ;
 * - fichier disparu : texte gardé, onglet marqué « modifié » (`setDiverged`) et
 *   message ; « Enregistrer » le recrée au même chemin.
 *
 * Croisements : une seule vérification à la fois par onglet (une demande pendant
 * une vérification en relance une après) ; on attend la fin de toute fermeture
 * (fenêtre ou onglet) et de toute opération de l'onglet (enregistrement, dialogue)
 * avant de regarder le disque ; un rechargement passe par le verrou de l'onglet
 * (`FileController.reload`), qui refuse de charger si le texte a été modifié
 * entre-temps. Rust, lui, ne signale rien pendant nos propres écritures.
 */
import type { Choice, ChoiceText, DocId, ReloadOutcome, WatchApi } from "../ipc";
import { t } from "../i18n";
import { noLog, type Logger } from "../ipc/log";
import { errorMessage } from "../ui/errors";
import { displayName } from "../ui/title";
import type { Tab, Workspace } from "./workspace";

export interface FileWatchDeps {
  readonly workspace: Workspace;
  readonly api: Pick<WatchApi, "status" | "reload" | "confirmReload">;
  /** Question à réponse sûre par défaut (file des dialogues). */
  readonly choose: (text: ChoiceText) => Promise<Choice>;
  /** Confirmation avant de relire plus de 20 Mo (file des dialogues). */
  readonly confirmLarge: (name: string, size: number) => Promise<boolean>;
  readonly notify: (message: string, kind: "error" | "info") => void;
  /** La fenêtre a-t-elle le focus ? (une question n'est jamais posée sans) */
  readonly hasFocus: () => boolean;
  readonly log?: Logger;
}

/** Ce que l'on sait du fichier d'un onglet. */
interface TabWatch {
  /** Fichier absent du disque (onglet marqué « modifié »). */
  missing: boolean;
  /** Version du disque déjà traitée (« Garder ma version », pas pu recharger). */
  handled: string | null;
  /** Version du disque pour laquelle la question attend l'activation ou le focus. */
  pending: string | null;
  /** Le disque diffère du texte et on n'a pas pu recharger : pas de sauvegarde auto. */
  unreadable: boolean;
  /** « Décider plus tard » : question reposée à la prochaine activation de l'onglet. */
  deferred: boolean;
  running: Promise<void> | null;
  again: boolean;
}

/** Lu par une fonction : la valeur change pendant les `await` (TypeScript l'ignore). */
function again(st: TabWatch): boolean {
  return st.again;
}

export class FileWatcher {
  readonly #deps: FileWatchDeps;
  readonly #state = new WeakMap<Tab, TabWatch>();

  constructor(deps: FileWatchDeps) {
    this.#deps = deps;
    let active = deps.workspace.active;
    deps.workspace.onChange(() => {
      if (deps.workspace.active === active) return;
      active = deps.workspace.active;
      // « Décider plus tard » : la question revient quand on revient à l'onglet.
      const st = this.#state.get(active);
      if (st?.deferred) {
        st.deferred = false;
        st.handled = null;
      }
      void this.check(active);
    });
    deps.workspace.onRemove((tab) => this.#state.delete(tab));
  }

  #log(event: string, fields: Record<string, string | number | boolean | null>): void {
    (this.#deps.log ?? noLog)(`surveillance.${event}`, fields);
  }

  #st(tab: Tab): TabWatch {
    let st = this.#state.get(tab);
    if (!st) {
      st = {
        missing: false,
        handled: null,
        pending: null,
        unreadable: false,
        deferred: false,
        running: null,
        again: false,
      };
      this.#state.set(tab, st);
      // Un enregistrement réussi règle tout : le disque contient notre version.
      tab.files.onSaved(() => {
        const s = this.#state.get(tab);
        if (!s) return;
        s.missing = false;
        s.handled = null;
        s.pending = null;
        s.unreadable = false;
        s.deferred = false;
      });
    }
    return st;
  }

  /** Rust signale des documents (identifiants seulement). */
  onChanged(docIds: readonly DocId[]): void {
    for (const docId of docIds) {
      const tab = this.#deps.workspace.findByDocId(docId);
      if (tab) void this.check(tab);
    }
  }

  /** La fenêtre reprend le focus : l'onglet actif est revérifié. */
  onFocus(): void {
    void this.check(this.#deps.workspace.active);
  }

  /**
   * 6.9 : la sauvegarde automatique est-elle interdite pour cet onglet ? (question
   * en attente, fichier disparu, fichier modifié ailleurs qu'on n'a pas pu relire)
   */
  blocksAutoSave(tab: Tab): boolean {
    const st = this.#state.get(tab);
    return (
      st !== undefined &&
      (st.missing || st.pending !== null || st.unreadable || st.deferred || st.running !== null)
    );
  }

  /** Vérifie l'onglet ; une seule vérification à la fois par onglet. */
  check(tab: Tab): Promise<void> {
    const st = this.#st(tab);
    if (st.running) {
      st.again = true;
      return st.running;
    }
    const run = async (): Promise<void> => {
      do {
        st.again = false;
        try {
          await this.#check(tab, st);
        } catch (err) {
          this.#deps.notify(errorMessage(err), "error");
        }
        // `again` a pu passer à vrai pendant l'attente (autre signalement).
      } while (again(st) && this.#deps.workspace.tabs.includes(tab));
    };
    st.running = run().finally(() => {
      st.running = null;
    });
    return st.running;
  }

  async #check(tab: Tab, st: TabWatch): Promise<void> {
    const ws = this.#deps.workspace;
    // Une fermeture en cours (question « Enregistrer ? » affichée) : on attend
    // qu'elle soit réglée ; fenêtre fermée : plus rien à faire.
    if (!(await ws.whenNoClosing())) return;
    // Enregistrement, dialogue ou chargement en cours dans l'onglet : après.
    await tab.files.whenIdle();
    if (!ws.tabs.includes(tab)) return;
    const docId = tab.store.state.docId;
    if (docId === null) return;
    const status = await this.#deps.api.status(docId);
    if (status === null || !this.#same(tab, docId)) return;
    const name = displayName(tab.store.state);

    if (status.state === "same") {
      if (st.missing || st.unreadable) {
        const wasMissing = st.missing;
        st.missing = false;
        st.unreadable = false;
        tab.session.setDiverged(false);
        if (wasMissing) this.#deps.notify(t.watch.reappeared(name), "info");
        this.#log("identique", { tab: tab.id, docId });
      }
      st.handled = null;
      st.pending = null;
      st.deferred = false;
      return;
    }

    if (status.state === "missing") {
      st.pending = null;
      if (!st.missing) {
        st.missing = true;
        tab.session.setDiverged(true);
        this.#deps.notify(t.watch.missing(name), "info");
        this.#log("disparu", { tab: tab.id, docId });
      }
      return;
    }

    // Modifié ailleurs.
    if (st.missing) {
      // Réapparu avec un autre contenu : on le traite comme une modification.
      st.missing = false;
      tab.session.setDiverged(false);
    }
    const stamp = status.stamp;
    if (stamp === null || stamp === st.handled) return;
    if (!tab.store.state.modified) {
      this.#log("modifié.rechargement", { tab: tab.id, docId });
      await this.#reload(tab, st, docId, stamp, false);
      return;
    }
    if (tab !== ws.active || !this.#deps.hasFocus()) {
      // Rien ne vole le focus : la question attend l'activation ou le focus.
      st.pending = stamp;
      this.#log("modifié.question-en-attente", { tab: tab.id, docId });
      return;
    }
    this.#log("modifié.question", { tab: tab.id, docId });
    const choice = await this.#deps.choose({
      title: t.watch.conflictTitle,
      message: t.watch.conflictMessage(name),
      safe: t.watch.keep,
      risky: t.watch.reload,
      later: t.watch.later,
    });
    if (!ws.tabs.includes(tab) || !this.#same(tab, docId)) return;
    st.pending = null;
    this.#log("modifié.réponse", { tab: tab.id, choice });
    if (choice === "risky") {
      st.deferred = false;
      await this.#reload(tab, st, docId, stamp, true);
    } else if (choice === "safe") {
      st.deferred = false;
      st.handled = stamp;
      this.#deps.notify(t.watch.kept(name), "info");
    } else {
      // Plus tard (ou dialogue fermé) : rien ne change ; pas de nouvelle question
      // au retour du focus (elle reviendrait aussitôt), mais à la prochaine
      // activation de l'onglet ou à une nouvelle modification extérieure.
      st.deferred = true;
      st.handled = stamp;
      this.#deps.notify(t.watch.deferred(name), "info");
    }
  }

  /** L'onglet affiche-t-il toujours ce document ? */
  #same(tab: Tab, docId: DocId): boolean {
    return this.#deps.workspace.tabs.includes(tab) && tab.store.state.docId === docId;
  }

  async #reload(
    tab: Tab,
    st: TabWatch,
    docId: DocId,
    stamp: string,
    force: boolean,
  ): Promise<void> {
    const name = displayName(tab.store.state);
    const notReloaded = (reason: string): void => {
      st.handled = stamp;
      st.unreadable = true;
      // Le disque ne contient plus ce qui est affiché : « modifié », pour qu'une
      // fermeture pose la question et qu'aucune sauvegarde automatique n'écrase.
      tab.session.setDiverged(true);
      this.#deps.notify(reason, "error");
    };
    let outcome: ReloadOutcome;
    try {
      outcome = await this.#deps.api.reload(docId, false);
      if (outcome.kind === "tooLarge") {
        if (!(await this.#deps.confirmLarge(name, outcome.size))) {
          this.#log("rechargement.volumineux-refusé", { tab: tab.id });
          st.handled = stamp;
          st.unreadable = true;
          tab.session.setDiverged(true);
          this.#deps.notify(t.watch.largeDeclined(name), "info");
          return;
        }
        outcome = await this.#deps.api.reload(docId, true);
      }
    } catch (err) {
      this.#log("rechargement.échec", { tab: tab.id });
      notReloaded(t.watch.notReloaded(name, errorMessage(err)));
      return;
    }
    if (outcome.kind !== "reloaded" || !this.#same(tab, docId)) return;
    // 6.15 : le message du rechargement est affiché par le chargement lui-même,
    // réuni avec l'explication d'un éventuel passage en brut (un seul message).
    const notice = force ? t.watch.reloadedOnRequest(name) : t.watch.reloaded(name);
    const result = await tab.files.reload(outcome, { force, notice });
    if (result !== "reloaded") {
      // Modifié entre-temps (ou opération en cours) : on recommence la
      // vérification, qui posera la question. Rust n'a pas changé sa référence.
      this.#log("rechargement.reporté", { tab: tab.id, reason: result });
      st.again = true;
      return;
    }
    await this.#deps.api.confirmReload(docId, outcome.stamp);
    st.handled = null;
    st.unreadable = false;
    st.deferred = false;
    this.#log("rechargé", { tab: tab.id, docId });
  }
}
