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

/**
 * Au-delà de cette taille (en caractères, environ des octets), le mode formaté
 * est déconseillé. Mesures de la phase 2 dans l'application réelle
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
  setMode(mode: EditorMode): Promise<void>;
  focus(): void;
}

export interface ModeControllerDeps {
  session: ModeSession;
  store: DocumentStore;
  dialogs: DialogApi;
  notify: (message: string, kind: "error" | "info") => void;
  /** Indicateur de chargement (premier passage en mode formaté). */
  onLoading: (loading: boolean) => void;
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

export class ModeController {
  readonly #deps: ModeControllerDeps;
  #busy = false;
  /** L'utilisateur a déjà accepté l'avertissement pour le document actuel. */
  #acknowledged = false;
  /**
   * Incrémenté à chaque document chargé. Une bascule vers le mode formaté peut
   * durer (premier chargement de Milkdown) : si le document a changé pendant ce
   * temps, la vérification faite au départ ne vaut plus et doit être refaite.
   */
  #generation = 0;
  /** Bascule en cours (pour pouvoir l'attendre), ou `null`. */
  #running: Promise<boolean> | null = null;
  /** Raisons à afficher une fois le prochain document chargé (A2). */
  #pendingNotice: string[] | null = null;

  constructor(deps: ModeControllerDeps) {
    this.#deps = deps;
  }

  get mode(): EditorMode {
    return this.#deps.session.mode;
  }

  toggle(): Promise<boolean> {
    return this.switchTo(this.mode === "raw" ? "rich" : "raw");
  }

  /** Renvoie `true` si le mode demandé est actif à la fin. */
  async switchTo(target: EditorMode): Promise<boolean> {
    const generation = this.#generation;
    const done = await this.#switch(target);
    // Document remplacé pendant la bascule (A1) : on revérifie le nouveau.
    if (done && target === "rich" && this.#generation !== generation) {
      return !(await this.#leaveRichIfDiscouraged());
    }
    return done;
  }

  async #switch(target: EditorMode): Promise<boolean> {
    if (target === this.#deps.session.mode) return true;
    if (this.#busy) return false;
    this.#busy = true;
    const running = this.#doSwitch(target);
    this.#running = running;
    try {
      return await running;
    } finally {
      this.#running = null;
      this.#busy = false;
    }
  }

  async #doSwitch(target: EditorMode): Promise<boolean> {
    const { session, store } = this.#deps;
    try {
      if (target === "rich" && !(await this.#confirmRich())) return false;
      const loading = !session.richLoaded;
      if (loading) this.#deps.onLoading(true);
      try {
        await session.setMode(target);
      } finally {
        if (loading) this.#deps.onLoading(false);
      }
      store.update({ mode: session.mode });
      session.focus();
      return session.mode === target;
    } catch {
      this.#deps.notify(t.mode.loadFailed, "error");
      store.update({ mode: session.mode });
      return false;
    }
  }

  /**
   * À appeler avec le contenu d'un document AVANT de le charger dans l'éditeur
   * (A2). En mode formaté, si ce contenu le déconseille (taille, risques), on
   * repasse d'abord en brut : seul l'éditeur brut recevra alors le contenu, et
   * Milkdown n'aura jamais à analyser un fichier de plusieurs Mo. Le message
   * d'information est affiché par `documentLoaded`, une fois le document chargé.
   */
  async prepareForContent(markdown: string): Promise<void> {
    // Une bascule en cours (ex. premier chargement de Milkdown) décide du mode
    // de départ : on l'attend avant de décider.
    while (this.#running !== null) await this.#running;
    if (this.#deps.session.mode !== "rich") return;
    const lines = concernLines(markdown);
    if (lines.length === 0) return;
    if (await this.#switch("raw")) this.#pendingNotice = lines;
  }

  /**
   * À appeler après l'ouverture d'un document ou un nouveau document. Si l'on est
   * en mode formaté et que ce document le déconseille, on repasse en mode brut
   * (sans rien modifier) et on l'explique, plutôt que d'ouvrir une boîte de dialogue.
   */
  async documentLoaded(): Promise<void> {
    this.#acknowledged = false;
    this.#generation++;
    const pending = this.#pendingNotice;
    this.#pendingNotice = null;
    if (pending) {
      this.#notifyOpenedInRaw(pending);
      return;
    }
    await this.#leaveRichIfDiscouraged();
  }

  /**
   * Nouvel onglet (« Nouveau », « Ouvrir ») : il commence en mode brut ; si le
   * mode par défaut est le formaté, on y passe, sauf si le contenu le déconseille
   * (on reste en brut et on l'explique, sans dialogue : A2). Milkdown n'analyse
   * donc jamais un contenu déconseillé.
   */
  async applyDefaultMode(mode: EditorMode): Promise<void> {
    if (mode !== "rich" || this.#deps.session.mode === "rich") return;
    const lines = concernLines(this.#deps.session.getMarkdown());
    if (lines.length > 0) {
      this.#notifyOpenedInRaw(lines);
      return;
    }
    await this.switchTo("rich");
  }

  #notifyOpenedInRaw(lines: string[]): void {
    this.#deps.notify(`${t.mode.openedInRaw}\n${lines.join("\n")}`, "info");
  }

  /**
   * En mode formaté avec un document qui le déconseille : repasse en brut et
   * l'explique. Renvoie `true` si on est repassé en brut.
   */
  async #leaveRichIfDiscouraged(): Promise<boolean> {
    const { session } = this.#deps;
    if (session.mode !== "rich") return false;
    const lines = concernLines(session.getMarkdown());
    if (lines.length === 0) return false;
    if (!(await this.#switch("raw"))) return false;
    this.#notifyOpenedInRaw(lines);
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
