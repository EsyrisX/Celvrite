import { t } from "../i18n";

/**
 * Bandeau de message non bloquant (plutôt qu'un `alert()` qui fige la WebView).
 * `role="alert"` le fait annoncer par les lecteurs d'écran.
 */
export type NoticeKind = "error" | "info";

/** Les messages d'information disparaissent seuls après ce délai (les erreurs restent). */
const INFO_TIMEOUT_MS = 10_000;

export interface Notifier {
  (message: string, kind?: NoticeKind): void;
  /**
   * Retire les messages d'information affichés (G3) : un message comme « Document
   * ouvert en mode brut » ne vaut que pour le document qui l'a provoqué. Appelé
   * quand un autre document est chargé ou qu'on change d'onglet. Les erreurs restent.
   */
  clearInfo(): void;
}

export function createNotifier(container: HTMLElement): Notifier {
  const notify = (message: string, kind: NoticeKind = "error"): void => {
    const banner = document.createElement("div");
    banner.className = `ml-notice ml-notice--${kind}`;
    // Erreur : annoncée immédiatement ; information : annoncée sans interrompre.
    banner.setAttribute("role", kind === "error" ? "alert" : "status");
    if (kind === "info") {
      setTimeout(() => {
        banner.remove();
      }, INFO_TIMEOUT_MS);
    }

    const text = document.createElement("span");
    text.textContent = message;

    const close = document.createElement("button");
    close.type = "button";
    close.className = "ml-notice__close";
    close.textContent = "×";
    close.setAttribute("aria-label", t.errors.dismiss);
    close.addEventListener("click", () => {
      banner.remove();
    });

    banner.append(text, close);
    container.append(banner);
  };
  const clearInfo = (): void => {
    for (const banner of container.querySelectorAll(".ml-notice--info")) banner.remove();
  };
  return Object.assign(notify, { clearInfo });
}
