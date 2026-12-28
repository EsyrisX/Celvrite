/**
 * Menu « Exporter » (6.11) : un bouton qui ouvre la liste des formats
 * (`export/formats.ts`). Même modèle d'accessibilité que « Récents » (ARIA APG
 * « menu button ») : `aria-haspopup`, `aria-expanded`, `role="menu"` / `menuitem` ;
 * flèches, Origine, Fin, Entrée, Espace, Échap (focus rendu au bouton), Tab ferme.
 */
import { t } from "../i18n";
import type { ExportFormatEntry } from "../export/formats";
import type { ExportFormatId } from "../export/types";

export interface ExportMenu {
  readonly element: HTMLElement;
  close(): void;
  /**
   * R2 (0.3.0) : export en cours. Le bouton est désactivé (aucun second lancement) et
   * annonce l'attente (`aria-busy`) ; le menu se ferme.
   */
  setBusy(busy: boolean): void;
  /**
   * 0.4.0 (V2) : formats indisponibles pour le document actif (export PMD d'un
   * document PMD) : l'entrée reste visible, désactivée (`aria-disabled`), avec la
   * raison en infobulle ; un clic ne fait rien.
   */
  setUnavailable(unavailable: ReadonlyMap<ExportFormatId, string>): void;
  /** X1 (0.4.0) : libellés propres au document actif (PDF fidèle d'un PMD). */
  setLabels(labels: ReadonlyMap<ExportFormatId, string>): void;
}

export interface ExportMenuOptions {
  readonly formats: readonly ExportFormatEntry[];
  onChoose(id: ExportFormatId): void;
}

export function createExportMenu(options: ExportMenuOptions): ExportMenu {
  const element = document.createElement("div");
  element.className = "ml-menu ml-export-menu";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "ml-btn";
  button.textContent = t.export.button;
  button.title = t.export.buttonTitle;
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  button.id = "ml-export-button";

  const menu = document.createElement("div");
  menu.className = "ml-menu__list";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", t.export.menuLabel);
  menu.hidden = true;

  const items: HTMLElement[] = options.formats.map((format) => {
    const item = document.createElement("div");
    item.className = "ml-menu__item";
    item.setAttribute("role", "menuitem");
    item.tabIndex = -1;
    item.textContent = format.menuLabel;
    item.dataset.format = format.id;
    item.addEventListener("click", () => {
      if (item.getAttribute("aria-disabled") === "true") return;
      close(false);
      options.onChoose(format.id);
    });
    return item;
  });
  menu.append(...items);
  element.append(button, menu);

  const close = (focusButton: boolean): void => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (focusButton) button.focus();
  };
  const open = (focus: "first" | "last"): void => {
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    (focus === "first" ? items[0] : items[items.length - 1])?.focus();
  };

  button.addEventListener("click", () => {
    if (menu.hidden) open("first");
    else close(true);
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      open(event.key === "ArrowDown" ? "first" : "last");
    }
  });
  menu.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  menu.addEventListener("keydown", (event) => {
    const index = items.indexOf(document.activeElement as HTMLElement);
    const move = (to: number) => {
      event.preventDefault();
      items[(to + items.length) % items.length]?.focus();
    };
    switch (event.key) {
      case "ArrowDown":
        move(index + 1);
        break;
      case "ArrowUp":
        move(index - 1);
        break;
      case "Home":
        move(0);
        break;
      case "End":
        move(items.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        items[index]?.click();
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
      default:
        break;
    }
  });
  const onDocumentDown = (event: MouseEvent): void => {
    if (!element.contains(event.target as Node)) close(false);
  };
  document.addEventListener("mousedown", onDocumentDown);

  return {
    element,
    close: () => {
      close(false);
    },
    setBusy: (busy) => {
      if (busy) close(false);
      button.disabled = busy;
      button.setAttribute("aria-busy", String(busy));
    },
    setLabels: (labels) => {
      options.formats.forEach((format, index) => {
        const item = items[index];
        if (item) item.textContent = labels.get(format.id) ?? format.menuLabel;
      });
    },
    setUnavailable: (unavailable) => {
      options.formats.forEach((format, index) => {
        const item = items[index];
        if (!item) return;
        const reason = unavailable.get(format.id);
        if (reason === undefined) {
          item.removeAttribute("aria-disabled");
          item.removeAttribute("title");
        } else {
          item.setAttribute("aria-disabled", "true");
          item.title = reason;
        }
      });
    },
  };
}
