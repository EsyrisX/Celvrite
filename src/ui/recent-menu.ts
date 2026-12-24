/**
 * Menu « Récents » (4.7) : bouton qui ouvre la liste des fichiers récents,
 * relue auprès de Rust à chaque ouverture du menu.
 *
 * Accessibilité (modèle « menu button » de l'ARIA APG) : `aria-haspopup`,
 * `aria-expanded`, `role="menu"` / `menuitem` ; flèches, Origine, Fin, Entrée,
 * Espace, Échap (focus rendu au bouton), Tab ferme le menu. Le dossier de chaque
 * fichier est en infobulle. Liste vide : une ligne « Aucun fichier récent »
 * désactivée.
 *
 * Seul l'identifiant de l'entrée choisie est transmis (`onOpen(id)`) : jamais de
 * chemin (voir `recent.rs`).
 */
import { t } from "../i18n";
import type { RecentApi, RecentEntry } from "../ipc";

export interface RecentMenu {
  readonly element: HTMLElement;
  close(): void;
}

export interface RecentMenuOptions {
  api: Pick<RecentApi, "list">;
  onOpen(id: number): void;
}

export function createRecentMenu(options: RecentMenuOptions): RecentMenu {
  const element = document.createElement("div");
  element.className = "ml-menu ml-recent";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "ml-btn";
  button.textContent = t.recent.button;
  button.title = t.recent.title;
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  button.id = "ml-recent-button";

  const menu = document.createElement("div");
  menu.className = "ml-menu__list ml-recent__menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-labelledby", button.id);
  menu.hidden = true;

  element.append(button, menu);

  const items = (): HTMLElement[] =>
    [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')].filter(
      (el) => el.getAttribute("aria-disabled") !== "true",
    );

  const close = (focusButton: boolean): void => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (focusButton) button.focus();
  };

  const render = (entries: readonly RecentEntry[]): void => {
    menu.replaceChildren();
    if (entries.length === 0) {
      const empty = document.createElement("div");
      empty.className = "ml-menu__item";
      empty.setAttribute("role", "menuitem");
      empty.setAttribute("aria-disabled", "true");
      empty.textContent = t.recent.empty;
      menu.append(empty);
      return;
    }
    for (const entry of entries) {
      const item = document.createElement("div");
      item.className = "ml-menu__item";
      item.setAttribute("role", "menuitem");
      item.tabIndex = -1;
      item.textContent = entry.name;
      item.title = entry.dir;
      // 0.4.0 (V2) : badge « PMD » (sorte mémorisée par Rust, d'après l'extension).
      if (entry.kind === "pmd") {
        const badge = document.createElement("span");
        badge.className = "ml-badge ml-badge--pmd";
        badge.textContent = t.pmd.badge;
        badge.setAttribute("aria-hidden", "true");
        item.append(" ", badge);
        item.setAttribute("aria-label", `${entry.name}, ${t.pmd.badgeTitle}`);
      }
      item.addEventListener("click", () => {
        close(false);
        options.onOpen(entry.id);
      });
      menu.append(item);
    }
  };

  const open = async (focus: "first" | "last"): Promise<void> => {
    let entries: RecentEntry[];
    try {
      entries = await options.api.list();
    } catch {
      // Liste illisible : menu vide plutôt qu'une erreur (simple commodité).
      entries = [];
    }
    render(entries);
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    const list = items();
    (focus === "first" ? list[0] : list[list.length - 1])?.focus();
  };

  button.addEventListener("click", () => {
    if (menu.hidden) void open("first");
    else close(true);
  });
  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      void open(event.key === "ArrowDown" ? "first" : "last");
    }
  });
  // Un clic n'emporte pas le focus de l'éditeur avant le choix.
  menu.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });

  menu.addEventListener("keydown", (event) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (to: number) => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus();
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
        move(list.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        list[index]?.click();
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

  document.addEventListener("mousedown", (event) => {
    if (!element.contains(event.target as Node)) close(false);
  });

  return {
    element,
    close: () => {
      close(false);
    },
  };
}
