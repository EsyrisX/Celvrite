import { t } from "../i18n";

/**
 * Bandeau d'erreur non bloquant (plutôt qu'un `alert()` qui fige la WebView).
 * `role="alert"` le fait annoncer par les lecteurs d'écran.
 */
export function createNotifier(container: HTMLElement): (message: string) => void {
  return (message) => {
    const banner = document.createElement("div");
    banner.className = "ml-notice";
    banner.setAttribute("role", "alert");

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
}
