/**
 * Bascule entre mode brut et mode formaté (bouton et Ctrl+E).
 *
 * Avant d'entrer en mode formaté, on vérifie deux choses et on demande
 * confirmation si besoin :
 * - les éléments que le mode formaté ne restitue pas fidèlement après une
 *   édition (`detectRichModeRisks`) ;
 * - la taille : l'analyse du Markdown par Milkdown est lente sur les gros
 *   documents (mesures dans ROADMAP.md, phase 2).
 * La confirmation n'est demandée qu'une fois par document ouvert.
 */
import type { EditorMode } from "../editor/types";
import type { DialogApi } from "../ipc";
import { t } from "../i18n";
import { detectRichModeRisks, type RichModeRisk } from "../markdown/risks";
import type { DocumentStore } from "../state/document";
import { noLog, type LogFields, type Logger } from "../ipc/log";

/**
 * Au-delà de cette taille, le mode formaté est déconseillé : 100 Ko de texte
 * (102 400 caractères, fins de ligne comptées pour un caractère), mesurés sur le
 * texte CHARGÉ (`markdown.length`, après conversion des CRLF par Rust). La taille
 * sur le disque peut être un peu plus grande (CRLF, BOM, caractères accentués en
 * UTF-8) : décision d'EsyrisX du 17/12/2026 (H2), testée. Mesures de la phase 2 dans l'application réelle
 * (WebKitGTK, rendu logiciel, 2 cœurs), premier passage compris (chargement de
 * Milkdown, ~0,5 s une seule fois) : 25 Ko 0,9 s ; 50 Ko 1,3 s ; 100 Ko 1,7 s ;
 * 200 Ko 3,5 s. La croissance est plus que linéaire (analyse du Markdown).
 */
export const RICH_MODE_SIZE_LIMIT = 100 * 1024;

/** Ce dont le contrôleur a besoin de la session (testable avec un faux). */
export interface ModeSession {
  readonly mode: EditorMode;
  readonly richLoaded: boolean;
  getMarkdown(): string;
  /** `stillWanted` : voir `DocumentSession.setMode` (bascule abandonnée si `false`). */
  setMode(mode: EditorMode, stillWanted?: () => boolean): Promise<void>;
  focus(): void;
}

export interface ModeControllerDeps {
  session: ModeSession;
  store: DocumentStore;
  dialogs: DialogApi;
  notify: (message: string, kind: "error" | "info") => void;
  /** Indicateur de chargement (premier passage en mode formaté). */
  onLoading: (loading: boolean) => void;
  /** Journal de diagnostic (G1) : décisions seulement, jamais le texte. */
  log?: Logger;
  /** Nom de l'onglet dans le journal. */
  label?: string;
  /** 0.4.0 (V2) : document PMD : bascule entre l'aperçu et le mode brut. */
  togglePmdView?: () => void;
}

/** Raisons de déconseiller le mode formaté pour ce contenu. */
export function richModeConcerns(markdown: string): { risks: RichModeRisk[]; tooLarge: boolean } {
  return {
    risks: detectRichModeRisks(markdown),
    tooLarge: markdown.length > RICH_MODE_SIZE_LIMIT,
  };
}

function concernLines(markdown: string): string[] {
  const { risks, tooLarge } = richModeConcerns(markdown);
  const lines = risks.map((risk) => `• ${t.mode.risks[risk]}`);
  if (tooLarge) lines.push(`• ${t.mode.tooLarge(Math.round(markdown.length / 1024))}`);
  return lines;
}

/** Champs de journal décrivant un contenu, SANS le contenu (G1). */
function describe(markdown: string): LogFields {
  const { risks, tooLarge } = richModeConcerns(markdown);
  return { size: markdown.length, risks, tooLarge };
}

/**
 * Modes d'un onglet. Règle de G2 : le mode d'un document qu'on ouvre se décide
 * à partir de son contenu et du mode voulu pour l'onglet, AVANT le chargement,
 * et ne dépend jamais d'une bascule encore en cours (bascule de démarrage,
 * chargement de Milkdown) ni de l'état d'affichage de la fenêtre :
 * - charger un document invalide toute bascule vers le formaté commencée avant
 *   (`#documentToken`, vérifié par `setMode` juste avant de basculer) : elle ne
 *   peut plus faire entrer ce document dans Milkdown après coup ;
 * - si le formaté était voulu (mode actif ou bascule en cours) et que le
 *   document le permet, on y passe une fois le document chargé (`#richAfterLoad`) ;
 * - sinon le document reste en brut, avec le message d'information.
 */
export class ModeController {
  readonly #deps: ModeControllerDeps;
  readonly #log: Logger;
  #busy = false;
  /** L'utilisateur a déjà accepté l'avertissement pour le document actuel. */
  #acknowledged = false;
  /**
   * Incrémenté à chaque document chargé. Une bascule vers le mode formaté peut
   * durer (premier chargement de Milkdown) : si le document a changé pendant ce
   * temps, la vérification faite au départ ne vaut plus et doit être refaite.
   */
  #generation = 0;
  /**
   * Incrémenté dès qu'un document VA être chargé (G2). Une bascule vers le
   * formaté commencée avant ne s'applique plus (garde passé à `setMode`).
   */
  #documentToken = 0;
  /** Bascule en cours (pour pouvoir l'attendre), ou `null`. */
  #running: Promise<boolean> | null = null;
  /** Mode visé par la bascule en cours. */
  #runningTarget: EditorMode | null = null;
  /** Raisons à afficher une fois le prochain document chargé (A2). */
  #pendingNotice: string[] | null = null;
  /** Le formaté était voulu et le document le permet : y passer après le chargement (G2). */
  #richAfterLoad = false;
  /** Mode voulu pour le prochain document, imposé par l'appelant (H3), ou `null`. */
  #intended: EditorMode | null = null;
  /**
   * 0.4.0 (V2) : le document de l'onglet est un PMD : jamais de mode formaté ;
   * basculer (Ctrl+E, bouton) passe de l'aperçu au mode brut (`togglePmdView`).
   */
  #pmd = false;

  constructor(deps: ModeControllerDeps) {
    this.#deps = deps;
    this.#log = deps.log ?? noLog;
  }

  get mode(): EditorMode {
    return this.#deps.session.mode;
  }

  #trace(event: string, fields: LogFields = {}): void {
    this.#log(`mode.${event}`, {
      tab: this.#deps.label ?? "?",
      mode: this.#deps.session.mode,
      busy: this.#busy,
      running: this.#runningTarget,
      ...fields,
    });
  }

  toggle(): Promise<boolean> {
    if (this.#pmd) {
      this.#trace("toggle.pmd");
      this.#deps.togglePmdView?.();
      return Promise.resolve(true);
    }
    return this.switchTo(this.mode === "raw" ? "rich" : "raw");
  }

  /** Le document de l'onglet est un PMD (0.4.0) : jamais de mode formaté. */
  /**
   * E2 (0.4.0) : le document n'est plus un PMD (enregistré sous en Markdown) : le
   * mode formaté redevient possible. L'inverse n'arrive qu'au chargement
   * (`prepareForContent`).
   */
  leavePmd(): void {
    this.#pmd = false;
  }

  get pmd(): boolean {
    return this.#pmd;
  }

  /** Renvoie `true` si le mode demandé est actif à la fin. */
  async switchTo(target: EditorMode): Promise<boolean> {
    if (target === "rich" && this.#pmd) {
      this.#trace("switchTo.refusée-pmd");
      return false;
    }
    const generation = this.#generation;
    this.#trace("switchTo", { target });
    const done = await this.#switch(target);
    // Document remplacé pendant la bascule (A1) : on revérifie le nouveau.
    if (done && target === "rich" && this.#generation !== generation) {
      return !(await this.#leaveRichIfDiscouraged());
    }
    this.#trace("switchTo.fin", { target, done });
    return done;
  }

  async #switch(target: EditorMode): Promise<boolean> {
    if (target === this.#deps.session.mode) return true;
    if (this.#busy) {
      this.#trace("switch.refusée", { target });
      return false;
    }
    this.#busy = true;
    this.#runningTarget = target;
    const token = this.#documentToken;
    const running = this.#doSwitch(target, () => token === this.#documentToken);
    this.#running = running;
    try {
      return await running;
    } finally {
      this.#running = null;
      this.#runningTarget = null;
      this.#busy = false;
    }
  }

  async #doSwitch(target: EditorMode, stillWanted: () => boolean): Promise<boolean> {
    const { session, store } = this.#deps;
    try {
      if (target === "rich" && !(await this.#confirmRich())) return false;
      const loading = !session.richLoaded;
      if (loading) this.#deps.onLoading(true);
      try {
        // Le garde ne sert qu'à l'entrée en mode formaté : revenir en brut est
        // toujours sûr.
        await session.setMode(target, target === "rich" ? stillWanted : undefined);
      } finally {
        if (loading) this.#deps.onLoading(false);
      }
      if (session.mode !== target) this.#trace("switch.abandonnée", { target });
      store.update({ mode: session.mode });
      session.focus();
      return session.mode === target;
    } catch {
      this.#deps.notify(t.mode.loadFailed, "error");
      store.update({ mode: session.mode });
      this.#trace("switch.échec", { target });
      return false;
    }
  }

  /** Attend la fin de la bascule en cours, quelle qu'elle soit. */
  async #settle(): Promise<void> {
    while (this.#running !== null) await this.#running;
  }

  /**
   * Mode voulu pour le prochain document chargé dans cet onglet (H3 : onglet vide
   * réutilisé = mode par défaut, comme un nouvel onglet). Remplace, pour ce seul
   * document, la règle « garder le mode de l'onglet ». `null` l'annule.
   */
  intendMode(mode: EditorMode | null): void {
    this.#intended = mode;
  }

  /**
   * À appeler avec le contenu d'un document AVANT de le charger dans l'éditeur
   * (A2, G2). Décide du mode à partir du contenu seul :
   * - le formaté était voulu (mode actif, bascule en cours, ou déjà prévu) ;
   * - le contenu le déconseille (taille, risques) : on est (ou on reste) en brut
   *   AVANT le chargement, et le message sera affiché par `documentLoaded` ;
   * - sinon, le formaté sera rétabli après le chargement si besoin.
   * Milkdown n'analyse donc jamais un contenu déconseillé, même si une bascule de
   * démarrage n'est pas terminée. Si le retour en brut échoue, le chargement est
   * refusé (règle n° 5) plutôt que de risquer l'analyse par Milkdown.
   */
  async prepareForContent(markdown: string, options?: { readonly pmd?: boolean }): Promise<void> {
    const { session } = this.#deps;
    const intended = this.#intended;
    this.#intended = null;
    this.#pmd = options?.pmd === true;
    if (this.#pmd) {
      // 0.4.0 : un PMD reste en brut, sans message (rien n'est « déconseillé »).
      this.#documentToken++;
      this.#richAfterLoad = false;
      this.#pendingNotice = null;
      this.#trace("prepareForContent.pmd");
      while (this.#running !== null && this.#runningTarget !== "rich") await this.#running;
      if (session.mode === "rich") {
        await this.#settle();
        if (!(await this.#switch("raw"))) throw new Error(t.mode.loadFailed);
      }
      return;
    }
    const wantsRich =
      intended !== null
        ? intended === "rich"
        : session.mode === "rich" || this.#runningTarget === "rich" || this.#richAfterLoad;
    // Toute bascule vers le formaté commencée avant ne s'appliquera plus.
    this.#documentToken++;
    this.#richAfterLoad = false;
    this.#pendingNotice = null;
    this.#trace("prepareForContent", { wantsRich, intended, ...describe(markdown) });

    // Une bascule vers le brut en cours est attendue (elle change le mode de
    // départ) ; une bascule vers le formaté, désormais annulée, ne changera plus
    // rien : inutile de l'attendre (pas d'attente liée à Milkdown ou à l'affichage).
    while (this.#running !== null && this.#runningTarget !== "rich") await this.#running;

    const lines = concernLines(markdown);
    if (lines.length === 0 && !wantsRich && session.mode === "rich") {
      // Brut voulu (H3 : mode par défaut « brut ») : on y passe AVANT le chargement,
      // Milkdown n'analyse pas ce contenu. Pas de message : rien n'est déconseillé.
      await this.#settle();
      if (!(await this.#switch("raw"))) throw new Error(t.mode.loadFailed);
    }
    if (lines.length === 0) {
      this.#richAfterLoad = wantsRich && session.mode !== "rich";
      this.#trace("prepareForContent.décision", {
        decision:
          session.mode === "rich" ? "formaté" : this.#richAfterLoad ? "formaté-après" : "brut",
      });
      return;
    }
    if (session.mode === "rich") {
      await this.#settle();
      if (!(await this.#switch("raw"))) {
        this.#trace("prepareForContent.retour-brut-impossible");
        throw new Error(t.mode.loadFailed);
      }
    }
    if (wantsRich) this.#pendingNotice = lines;
    this.#trace("prepareForContent.décision", { decision: "brut", notice: wantsRich });
  }

  /**
   * À appeler après l'ouverture d'un document. Affiche le message préparé par
   * `prepareForContent`, ou rétablit le mode formaté voulu (document sans
   * risque), ou, filet de sécurité, repasse en brut si l'on est en mode formaté
   * avec un document qui le déconseille.
   */
  async documentLoaded(lead?: string): Promise<void> {
    this.#acknowledged = false;
    this.#generation++;
    const pending = this.#pendingNotice;
    this.#pendingNotice = null;
    this.#trace("documentLoaded", { notice: pending !== null, richAfterLoad: this.#richAfterLoad });
    // 6.15 : `lead` (message du rechargement) et l'explication du passage en brut
    // forment UN message ; sans passage en brut, `lead` est affiché seul.
    if (pending) {
      this.#notifyOpenedInRaw(pending, lead);
      return;
    }
    if (this.#richAfterLoad) {
      this.#richAfterLoad = false;
      if (lead !== undefined) this.#deps.notify(lead, "info");
      // La bascule annulée a pu ne pas être terminée (Milkdown en chargement).
      await this.#settle();
      await this.switchTo("rich");
      return;
    }
    if (!(await this.#leaveRichIfDiscouraged(lead)) && lead !== undefined) {
      this.#deps.notify(lead, "info");
    }
  }

  /**
   * Nouvel onglet (« Nouveau », « Ouvrir »), et onglet de départ si le mode par
   * défaut est le formaté : il commence en mode brut ; si le mode par défaut est
   * le formaté, on y passe, sauf si le contenu le déconseille (on reste en brut
   * et on l'explique, sans dialogue : A2). Milkdown n'analyse donc jamais un
   * contenu déconseillé.
   */
  async applyDefaultMode(mode: EditorMode): Promise<void> {
    this.#trace("applyDefaultMode", { requested: mode });
    if (mode !== "rich" || this.#deps.session.mode === "rich" || this.#pmd) return;
    const lines = concernLines(this.#deps.session.getMarkdown());
    if (lines.length > 0) {
      this.#trace("applyDefaultMode.décision", {
        decision: "brut",
        ...describe(this.#deps.session.getMarkdown()),
      });
      this.#notifyOpenedInRaw(lines);
      return;
    }
    await this.switchTo("rich");
  }

  #notifyOpenedInRaw(lines: string[], lead?: string): void {
    this.#trace("message.ouvert-en-brut");
    const reason = `${t.mode.openedInRaw}\n${lines.join("\n")}`;
    this.#deps.notify(lead === undefined ? reason : `${lead}\n${reason}`, "info");
  }

  /**
   * En mode formaté avec un document qui le déconseille : repasse en brut et
   * l'explique. Renvoie `true` si on est repassé en brut.
   */
  async #leaveRichIfDiscouraged(lead?: string): Promise<boolean> {
    const { session } = this.#deps;
    if (session.mode !== "rich") return false;
    const lines = concernLines(session.getMarkdown());
    if (lines.length === 0) return false;
    if (!(await this.#switch("raw"))) return false;
    this.#notifyOpenedInRaw(lines, lead);
    return true;
  }
  async #confirmRich(): Promise<boolean> {
    if (this.#acknowledged) return true;
    const lines = concernLines(this.#deps.session.getMarkdown());
    if (lines.length === 0) return true;
    const ok = await this.#deps.dialogs.confirm({
      title: t.mode.warningTitle,
      message: `${t.mode.warningIntro}\n\n${lines.join("\n")}\n\n${t.mode.warningOutro}`,
      confirm: t.mode.continue,
      cancel: t.mode.stayRaw,
    });
    this.#acknowledged = ok;
    return ok;
  }
}
