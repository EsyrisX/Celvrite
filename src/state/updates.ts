/**
 * UF3 (0.5.1) : mises à jour au lancement, côté interface (U1 à U5, décisions 1 à 13
 * de `docs/MISES-A-JOUR-ETUDE.md`). Toutes les dépendances sont injectées : testé sans
 * Tauri ni DOM (`tests/updates.test.ts`).
 *
 * - **Accord d'abord** (U1) : sans choix enregistré, la question est posée une fois la
 *   fenêtre affichée et les questions de récupération finies. Sans réponse, rien n'est
 *   vérifié et la question revient au lancement suivant. « Ne jamais vérifier » :
 *   aucun appel. Aucun appel à `update_check` avant un choix.
 * - **Une vérification par lancement** (U2, décision 8) : 5 s après l'affichage de la
 *   fenêtre (ou dès la réponse, si elle vient plus tard). Un changement dans les
 *   Paramètres ne déclenche pas de second appel. Statut `failed` : journal seulement.
 * - **Bandeaux** : « disponible » (U3 ; avec la raison si ce format ne se met pas à
 *   jour lui-même, U5 et décision 5) et « prête » (U4). « Ignorer cette version »
 *   (décision 12) : cette version n'est plus annoncée ; une autre l'est.
 * - **« Mettre à jour et redémarrer »** (décision 13, règle 5) : questions de fermeture
 *   habituelles d'abord ; refus ou annulation : rien n'est installé. Échec : message,
 *   page de la release, Celvrite continue (décision 11).
 */
import type { UpdateApi, UpdateNotifyReason, UpdateStatus } from "../ipc";
import { noLog, type Logger } from "../ipc/log";
import { t } from "../i18n";
import type { UpdateChoice } from "../settings";
import { errorMessage } from "../ui/errors";

/** Décision 8 : vérification 5 s après l'affichage de la fenêtre. */
export const UPDATE_CHECK_DELAY_MS = 5_000;

/** Ce que montre le bandeau des mises à jour. */
export type UpdateNotice =
  | {
      readonly kind: "available";
      readonly version: string;
      readonly page: string;
      readonly reason: UpdateNotifyReason | null;
    }
  | { readonly kind: "ready"; readonly version: string; readonly page: string }
  /** Installation impossible et plus rien de prêt : la page de la release seulement. */
  | { readonly kind: "installFailed"; readonly version: string; readonly page: string };

export interface UpdateView {
  show(notice: UpdateNotice): void;
  hide(): void;
  /** Installation en cours : bouton désactivé (un seul clic compte). */
  setBusy(busy: boolean): void;
}

export interface UpdateControllerDeps {
  readonly api: UpdateApi;
  /** Choix enregistré au lancement (`null` : jamais répondu). */
  readonly choice: UpdateChoice | null;
  /** Question U1 ; `null` sans réponse. */
  ask(): Promise<UpdateChoice | null>;
  /** Enregistre la réponse à la question (Paramètres). */
  saveChoice(choice: UpdateChoice): void;
  /** Décision 12 : version ignorée, `null` si aucune. */
  ignored(): string | null;
  saveIgnored(version: string): void;
  readonly view: UpdateView;
  /** Questions de fermeture habituelles (`Workspace.canCloseWindow`). */
  confirmQuit(): Promise<boolean>;
  /** Fermeture acceptée mais installation impossible : la fenêtre reprend. */
  cancelQuit(): void;
  notifyError(message: string): void;
  wait(ms: number): Promise<void>;
  readonly log?: Logger;
}

export class UpdateController {
  readonly #deps: UpdateControllerDeps;
  readonly #log: Logger;
  #choice: UpdateChoice | null;
  /** Délai de la décision 8, commencé à l'affichage de la fenêtre (`start`). */
  #delay: Promise<void> | null = null;
  /** Un seul appel à `update_check` par lancement (U2). */
  #checked = false;
  #notice: UpdateNotice | null = null;
  #installing = false;

  constructor(deps: UpdateControllerDeps) {
    this.#deps = deps;
    this.#log = deps.log ?? noLog;
    this.#choice = deps.choice;
  }

  /**
   * À appeler une fois la fenêtre affichée. `questionsDone` : fin des questions déjà
   * en cours (copies de récupération), pour ne pas poser deux questions à la fois.
   */
  async start(questionsDone: Promise<unknown>): Promise<void> {
    if (this.#delay !== null) return;
    this.#delay = this.#deps.wait(UPDATE_CHECK_DELAY_MS);
    await questionsDone.catch(() => undefined);
    if (this.#choice === null) {
      const answer = await this.#deps.ask();
      if (answer === null) {
        this.#log("maj.question.sans-réponse");
        return;
      }
      this.#log("maj.question.réponse", { choix: answer });
      this.#choice = answer;
      this.#deps.saveChoice(answer);
    }
    await this.#checkOnce();
  }

  /** Choix enregistré dans les Paramètres. */
  choiceChanged(choice: UpdateChoice | null): void {
    if (choice === this.#choice) return;
    this.#log("maj.choix.changé", { choix: choice });
    this.#choice = choice;
    if (choice === null || choice === "never") {
      this.#notice = null;
      this.#deps.view.hide();
      return;
    }
    // Accord donné après le lancement : la vérification de ce lancement, si elle n'a
    // pas déjà eu lieu (jamais de second appel).
    if (this.#delay !== null) void this.#checkOnce();
  }

  async #checkOnce(): Promise<void> {
    if (this.#checked || this.#delay === null) return;
    if (this.#choice === null || this.#choice === "never") {
      this.#log("maj.vérification.aucune", { choix: this.#choice });
      return;
    }
    this.#checked = true;
    await this.#delay;
    // Le choix a pu changer pendant le délai (Paramètres) : relu après l'attente.
    const mode = this.#currentChoice();
    if (mode === null || mode === "never") {
      this.#checked = false;
      this.#log("maj.vérification.aucune", { choix: mode });
      return;
    }
    let status: UpdateStatus;
    try {
      status = await this.#deps.api.check(mode);
    } catch (err) {
      this.#log("maj.vérification.échec", { détail: errorMessage(err) });
      return;
    }
    this.#received(status);
  }

  /** Choix en cours, relu après une attente (un `await` ne le fige pas). */
  #currentChoice(): UpdateChoice | null {
    return this.#choice;
  }

  #received(status: UpdateStatus): void {
    this.#log("maj.statut", { statut: status.kind });
    // U2 : à jour, ou échec (hors ligne, signature fausse...) : rien d'affiché.
    if (status.kind === "upToDate" || status.kind === "failed") return;
    if (this.#choice === null || this.#choice === "never") return;
    if (this.#deps.ignored() === status.version) {
      this.#log("maj.version.ignorée", { version: status.version });
      return;
    }
    this.#show(
      status.kind === "available"
        ? {
            kind: "available",
            version: status.version,
            page: status.page,
            reason: status.notifyReason,
          }
        : { kind: "ready", version: status.version, page: status.page },
    );
  }

  #show(notice: UpdateNotice): void {
    this.#notice = notice;
    this.#deps.view.show(notice);
  }

  /** « Voir la version » : page ouverte par Rust ; sinon l'adresse est donnée. */
  async openPage(): Promise<void> {
    const notice = this.#notice;
    if (notice === null) return;
    const opened = await this.#deps.api.openPage().catch(() => false);
    if (!opened) this.#deps.notifyError(t.updates.openFailed(notice.page));
  }

  /** « Ignorer cette version » (décision 12). */
  ignore(): void {
    const notice = this.#notice;
    if (notice === null) return;
    this.#deps.saveIgnored(notice.version);
    this.#log("maj.version.ignorer", { version: notice.version });
    this.dismiss();
  }

  /** Ferme le bandeau pour ce lancement. */
  dismiss(): void {
    this.#notice = null;
    this.#deps.view.hide();
  }

  /** « Mettre à jour et redémarrer » (décision 13, règle 5). */
  async install(): Promise<void> {
    const notice = this.#notice;
    if (notice?.kind !== "ready" || this.#installing) return;
    this.#installing = true;
    this.#deps.view.setBusy(true);
    try {
      if (!(await this.#deps.confirmQuit())) {
        this.#log("maj.installation.annulée");
        return;
      }
      this.#log("maj.installation", { version: notice.version });
      let message: string;
      try {
        const outcome = await this.#deps.api.install();
        // Réussie, l'installation redémarre Celvrite : arrivé ici, rien n'a changé.
        if (outcome.kind === "failed") {
          message = t.updates.installFailed(notice.version, outcome.detail);
        } else {
          message = t.updates.installNotReady(notice.version);
          // Rust n'a plus rien de prêt : la page de la release seulement.
          this.#show({ kind: "installFailed", version: notice.version, page: notice.page });
        }
      } catch (err) {
        message = t.updates.installFailed(notice.version, errorMessage(err));
      }
      this.#deps.cancelQuit();
      this.#log("maj.installation.échec");
      this.#deps.notifyError(message);
    } finally {
      this.#installing = false;
      this.#deps.view.setBusy(false);
    }
  }
}
