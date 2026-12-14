/**
 * Barre d'outils de mise en forme (phase 3, tâche 3.4).
 *
 * Elle ne connaît que `CommandTarget` (en pratique la `DocumentSession`) : aucun
 * import de CodeMirror ni de Milkdown, donc rien qui empêche le chargement
 * différé du mode formaté.
 *
 * - Un bouton n'est affiché que si l'éditeur actif implémente sa commande.
 * - L'état des boutons (enfoncé, indisponible, titre courant) est relu dans
 *   `getActiveState()` après chaque changement de sélection, de contenu ou de
 *   mode, au plus une fois par image affichée. Ce calcul ne modifie jamais le
 *   document (règle de sécurité n° 3).
 * - Clavier : chaque bouton est atteignable avec Tab ; le menu des titres suit le
 *   modèle « menu » (flèches haut / bas, Début / Fin, Entrée ou Espace, Échap).
 * - Souris : un clic ne prend pas le focus à l'éditeur, qui garde sa sélection.
 */
import { t } from "../i18n";
import {
  isCommandActive,
  type ActiveState,
  type CommandTarget,
  type EditCommand,
  type HeadingLevel,
} from "../editor/types";

export interface FormatToolbar {
  readonly element: HTMLElement;
  /** Relit l'état de l'éditeur actif et met les boutons à jour. */
  update(): void;
  destroy(): void;
}

export interface FormatToolbarOptions {
  /**
   * Regroupe les mises à jour (par défaut : une par image affichée, via
   * `requestAnimationFrame`). Les tests passent une exécution immédiate.
   */
  schedule?: (update: () => void) => void;
}

interface ToggleButton {
  readonly button: HTMLButtonElement;
  readonly command: EditCommand;
  /** Bouton d'état (aria-pressed) ou d'action (Annuler, ligne horizontale...). */
  readonly toggle: boolean;
}

const LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4, 5, 6];

function defaultSchedule(update: () => void): () => void {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      update();
    });
  };
}

function makeButton(label: string, glyph: string, shortcut?: string): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ml-btn ml-btn--icon";
  button.textContent = glyph;
  button.setAttribute("aria-label", label);
  button.title = shortcut ? `${label} (${shortcut})` : label;
  // Un clic souris ne doit pas retirer le focus (ni la sélection) à l'éditeur.
  button.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  return button;
}

export function createFormatToolbar(
  target: CommandTarget,
  options: FormatToolbarOptions = {},
): FormatToolbar {
  const f = t.format;
  const root = document.createElement("div");
  root.className = "ml-format";
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", f.label);

  const buttons: ToggleButton[] = [];
  const add = (
    command: EditCommand,
    label: string,
    glyph: string,
    toggle: boolean,
    shortcut?: string,
  ) => {
    const button = makeButton(label, glyph, shortcut);
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-disabled") === "true") return;
      target.execute(command);
      refresh();
    });
    buttons.push({ button, command, toggle });
    root.append(button);
  };

  add({ id: "undo" }, f.undo, f.glyphs.undo, false, f.shortcuts.undo);
  add({ id: "redo" }, f.redo, f.glyphs.redo, false, f.shortcuts.redo);

  // --- Menu des titres ------------------------------------------------------
  const menuWrap = document.createElement("div");
  menuWrap.className = "ml-menu";
  const menuButton = makeButton(f.headingMenu, f.paragraph);
  menuButton.classList.add("ml-menu__button");
  menuButton.setAttribute("aria-haspopup", "menu");
  menuButton.setAttribute("aria-expanded", "false");
  const menuId = `ml-heading-menu-${Math.random().toString(36).slice(2, 8)}`;
  menuButton.setAttribute("aria-controls", menuId);

  const menu = document.createElement("div");
  menu.className = "ml-menu__list";
  menu.id = menuId;
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", f.headingMenu);
  menu.hidden = true;

  const items: { element: HTMLElement; command: EditCommand }[] = [];
  const addItem = (command: EditCommand, label: string) => {
    const item = document.createElement("div");
    item.className = "ml-menu__item";
    item.setAttribute("role", "menuitemradio");
    item.setAttribute("aria-checked", "false");
    item.tabIndex = -1;
    item.textContent = label;
    item.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    item.addEventListener("click", () => {
      choose(command);
    });
    items.push({ element: item, command });
    menu.append(item);
  };
  addItem({ id: "paragraph" }, f.paragraph);
  for (const level of LEVELS) addItem({ id: "heading", level }, f.heading(level));

  const openMenu = (focusIndex?: number) => {
    menu.hidden = false;
    menuButton.setAttribute("aria-expanded", "true");
    const checked = items.findIndex((i) => i.element.getAttribute("aria-checked") === "true");
    focusItem(focusIndex ?? Math.max(checked, 0));
  };
  const closeMenu = (returnFocus: boolean) => {
    menu.hidden = true;
    menuButton.setAttribute("aria-expanded", "false");
    if (returnFocus) menuButton.focus();
  };
  const focusItem = (index: number) => {
    const count = items.length;
    items[((index % count) + count) % count]?.element.focus();
  };
  const choose = (command: EditCommand) => {
    closeMenu(false);
    target.execute(command);
    target.focus();
    refresh();
  };

  menuButton.addEventListener("click", () => {
    if (menu.hidden) openMenu();
    else closeMenu(true);
  });
  menuButton.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openMenu(event.key === "ArrowUp" ? items.length - 1 : undefined);
    }
  });
  menu.addEventListener("keydown", (event) => {
    const index = items.findIndex((i) => i.element === document.activeElement);
    switch (event.key) {
      case "ArrowDown":
        focusItem(index + 1);
        break;
      case "ArrowUp":
        focusItem(index - 1);
        break;
      case "Home":
        focusItem(0);
        break;
      case "End":
        focusItem(items.length - 1);
        break;
      case "Enter":
      case " ": {
        const item = items[index];
        if (item) choose(item.command);
        break;
      }
      case "Escape":
        closeMenu(true);
        break;
      case "Tab":
        closeMenu(false);
        return; // laisser Tab passer à l'élément suivant
      default:
        return;
    }
    event.preventDefault();
  });
  // Clic ailleurs : le menu se ferme.
  const onDocumentClick = (event: MouseEvent) => {
    if (!menu.hidden && event.target instanceof Node && !menuWrap.contains(event.target)) {
      closeMenu(false);
    }
  };
  document.addEventListener("mousedown", onDocumentClick);

  menuWrap.append(menuButton, menu);
  root.append(menuWrap);

  // --- Mises en forme, listes, blocs -----------------------------------------
  add({ id: "bold" }, f.bold, f.glyphs.bold, true);
  add({ id: "italic" }, f.italic, f.glyphs.italic, true);
  add({ id: "strikethrough" }, f.strikethrough, f.glyphs.strikethrough, true);
  add({ id: "inlineCode" }, f.inlineCode, f.glyphs.inlineCode, true);
  add({ id: "bulletList" }, f.bulletList, f.glyphs.bulletList, true);
  add({ id: "orderedList" }, f.orderedList, f.glyphs.orderedList, true);
  add({ id: "taskList" }, f.taskList, f.glyphs.taskList, true);
  add({ id: "blockquote" }, f.blockquote, f.glyphs.blockquote, true);
  // Choix du langage : tâche 3.5. D'ici là, bloc de code sans langage.
  add({ id: "codeBlock", language: "" }, f.codeBlock, f.glyphs.codeBlock, true);
  add({ id: "horizontalRule" }, f.horizontalRule, f.glyphs.horizontalRule, false);

  // --- Mise à jour de l'état ------------------------------------------------
  const apply = (state: ActiveState) => {
    for (const { button, command, toggle } of buttons) {
      button.hidden = !target.supports(command.id);
      if (toggle) button.setAttribute("aria-pressed", String(isCommandActive(state, command)));
      const unavailable =
        (command.id === "undo" && !state.canUndo) || (command.id === "redo" && !state.canRedo);
      button.setAttribute("aria-disabled", String(unavailable));
    }
    menuWrap.hidden = !target.supports("heading") && !target.supports("paragraph");
    let current: string = f.paragraph;
    for (const { element, command } of items) {
      const checked = isCommandActive(state, command);
      element.setAttribute("aria-checked", String(checked));
      if (checked && command.id === "heading") current = f.heading(command.level);
    }
    menuButton.textContent = current;
  };

  const refresh = () => {
    apply(target.getActiveState());
  };
  const scheduled = options.schedule
    ? () => {
        options.schedule?.(refresh);
      }
    : defaultSchedule(refresh);
  const unsubscribe = target.onSelectionChange(scheduled);
  refresh();

  return {
    element: root,
    update: refresh,
    destroy() {
      unsubscribe();
      document.removeEventListener("mousedown", onDocumentClick);
      root.remove();
    },
  };
}
