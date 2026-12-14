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
    const { session, store } = this.#deps;
    if (target === session.mode) return true;
    if (this.#busy) return false;
    this.#busy = true;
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
    } finally {
      this.#busy = false;
    }
  }

  /**
   * À appeler après l'ouverture d'un document ou un nouveau document. Si l'on est
   * en mode formaté et que ce document le déconseille, on repasse en mode brut
   * (sans rien modifier) et on l'explique, plutôt que d'ouvrir une boîte de dialogue.
   */
  async documentLoaded(): Promise<void> {
    this.#acknowledged = false;
    const { session } = this.#deps;
    if (session.mode !== "rich") return;
    const lines = concernLines(session.getMarkdown());
    if (lines.length === 0) return;
    if (await this.switchTo("raw")) {
      this.#deps.notify(`${t.mode.openedInRaw}\n${lines.join("\n")}`, "info");
    }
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
