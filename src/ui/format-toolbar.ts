/**
 * Barre d'outils de mise en forme (phase 3, tâche 3.4).
 *
 * Elle ne connaît que `CommandTarget` (en pratique la `DocumentSession`) : aucun
 * import de CodeMirror ni de Milkdown, donc rien qui empêche le chargement
 * différé du mode formaté.
 *
 * - 6.14 : chaque bouton garde TOUJOURS la même place. Tous les boutons sont
 *   présents dans les deux modes, rangés par groupes dans un ordre fixe ; une
 *   commande que l'éditeur actif n'offre pas est désactivée (`aria-disabled`,
 *   jamais `disabled` : elle reste atteignable au clavier), avec son explication
 *   (infobulle et `aria-describedby`), jamais masquée. Seuls les boutons qui ont
 *   besoin d'un dialogue absent de la configuration sont masqués (indépendant du
 *   mode).
 * - L'état des boutons (enfoncé, indisponible, titre courant) est relu dans
 *   `getActiveState()` après chaque changement de sélection, de contenu ou de
 *   mode, au plus une fois par image affichée. Ce calcul ne modifie jamais le
 *   document (règle de sécurité n° 3).
 * - Clavier : chaque bouton est atteignable avec Tab ; le menu des titres suit le
 *   modèle « menu » (flèches haut / bas, Début / Fin, Entrée ou Espace, Échap).
 * - Souris : un clic ne prend pas le focus à l'éditeur, qui garde sa sélection.
 * - Lien, image, tableau, langage d'un bloc de code (3.5, 3.6) : un dialogue
 *   (`InsertDialogs`, injecté) fournit la commande ; sans dialogues fournis, ces
 *   boutons ne sont pas affichés.
 * - Les raccourcis Ctrl+B, Ctrl+I, Ctrl+K appellent `trigger` : exactement le même
 *   chemin qu'un clic sur le bouton (3.8).
 */
import { t } from "../i18n";
import {
  isCommandActive,
  type ActiveState,
  type CommandTarget,
  type EditCommand,
  type HeadingLevel,
} from "../editor/types";
import type { InsertDialogs } from "./insert-dialogs";

/** Commandes de la barre déclenchables par un raccourci clavier. */
export type ShortcutCommand = "bold" | "italic" | "link";

export interface FormatToolbar {
  readonly element: HTMLElement;
  /** Relit l'état de l'éditeur actif et met les boutons à jour. */
  update(): void;
  /** Même effet qu'un clic sur le bouton (rien si le mode actif ne l'offre pas). */
  trigger(command: ShortcutCommand): void;
  destroy(): void;
}

export interface FormatToolbarOptions {
  /**
   * Regroupe les mises à jour (par défaut : une par image affichée, via
   * `requestAnimationFrame`). Les tests passent une exécution immédiate.
   */
  schedule?: (update: () => void) => void;
  /** Dialogues d'insertion ; absents : boutons lien, image, tableau masqués. */
  dialogs?: InsertDialogs;
}

interface ToggleButton {
  readonly button: HTMLButtonElement;
  /** Infobulle sans explication (libellé et raccourci). */
  readonly title: string;
  readonly command: EditCommand;
  /** Bouton d'état (aria-pressed) ou d'action (Annuler, ligne horizontale...). */
  readonly toggle: boolean;
  /** Action du clic (par défaut : exécuter `command`). */
  readonly activate: () => void;
  /** Bouton qui a besoin d'un dialogue fourni en option. */
  readonly needsDialog: boolean;
}

const LEVELS: readonly HeadingLevel[] = [1, 2, 3, 4, 5, 6];

const TABLE_EDITS: ReadonlySet<string> = new Set([
  "tableAddRow",
  "tableAddColumn",
  "tableDeleteRow",
  "tableDeleteColumn",
  "tableAlign",
]);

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

/** Raisons d'indisponibilité (6.14), une description partagée par raison. */
type Reason = keyof typeof t.format.unavailable;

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
  const dialogs = options.dialogs;

  // 6.14 : descriptions des raisons (masquées à l'écran, lues par aria-describedby).
  const uid = Math.random().toString(36).slice(2, 8);
  const reasonId = (reason: Reason): string => `ml-format-why-${reason}-${uid}`;
  const reasons = document.createElement("div");
  reasons.hidden = true;
  for (const reason of Object.keys(f.unavailable) as Reason[]) {
    const span = document.createElement("span");
    span.id = reasonId(reason);
    span.textContent = f.unavailable[reason];
    reasons.append(span);
  }
  root.append(reasons);

  // 6.14 : groupes dans un ordre fixe ; chacun passe à la ligne d'un bloc.
  const group = (label: string): HTMLElement => {
    const el = document.createElement("div");
    el.className = "ml-group";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", label);
    root.append(el);
    return el;
  };
  let currentGroup = group(f.groups.history);

  const add = (
    command: EditCommand,
    label: string,
    glyph: string,
    toggle: boolean,
    shortcut?: string,
    action?: { activate: () => void; needsDialog: boolean },
  ) => {
    const button = makeButton(label, glyph, shortcut);
    const activate =
      action?.activate ??
      (() => {
        target.execute(command);
        refresh();
      });
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-disabled") === "true") return;
      activate();
    });
    buttons.push({
      button,
      title: button.title,
      command,
      toggle,
      activate,
      needsDialog: action?.needsDialog ?? false,
    });
    currentGroup.append(button);
  };

  /** Désactive (ou réactive) un bouton, avec son explication (6.14). */
  const setUnavailable = (button: HTMLElement, title: string, reason: Reason | null): void => {
    button.setAttribute("aria-disabled", String(reason !== null));
    if (reason === null) {
      button.title = title;
      button.removeAttribute("aria-describedby");
    } else {
      button.title = `${title} : ${f.unavailable[reason]}`;
      button.setAttribute("aria-describedby", reasonId(reason));
    }
  };
  // X3 (0.4.0) : un PMD n'a pas de mode formaté (0.5.0) : la raison le dit.
  const otherMode = (): Reason =>
    target.pmd === true ? "richOnlyPmd" : target.mode === "raw" ? "onlyRich" : "onlyRaw";

  /** Ouvre un dialogue puis exécute la commande obtenue (rien si annulé). */
  const withDialog = (open: (d: InsertDialogs) => Promise<EditCommand | null>) => ({
    needsDialog: true,
    activate: () => {
      if (!dialogs) return;
      void open(dialogs).then((command) => {
        if (command) target.execute(command);
        target.focus();
        refresh();
      });
    },
  });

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

  const menuDisabled = () => menuButton.getAttribute("aria-disabled") === "true";
  menuButton.addEventListener("click", () => {
    if (menuDisabled()) return;
    if (menu.hidden) openMenu();
    else closeMenu(true);
  });
  menuButton.addEventListener("keydown", (event) => {
    if (menuDisabled()) return;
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

  const menuTitle = menuButton.title;
  menuWrap.append(menuButton, menu);
  group(f.groups.headings).append(menuWrap);

  // --- Mises en forme, listes, blocs -----------------------------------------
  currentGroup = group(f.groups.text);
  add({ id: "bold" }, f.bold, f.glyphs.bold, true, f.shortcuts.bold);
  add({ id: "italic" }, f.italic, f.glyphs.italic, true, f.shortcuts.italic);
  add({ id: "strikethrough" }, f.strikethrough, f.glyphs.strikethrough, true);
  add({ id: "inlineCode" }, f.inlineCode, f.glyphs.inlineCode, true);
  currentGroup = group(f.groups.blocks);
  add({ id: "bulletList" }, f.bulletList, f.glyphs.bulletList, true);
  add({ id: "orderedList" }, f.orderedList, f.glyphs.orderedList, true);
  add({ id: "taskList" }, f.taskList, f.glyphs.taskList, true);
  add({ id: "blockquote" }, f.blockquote, f.glyphs.blockquote, true);
  // Dans un bloc de code, le bouton le retire (sans dialogue) ; ailleurs, il
  // demande le langage. Sans dialogues : bloc sans langage.
  const codeBlockDialog = withDialog((d) => d.codeBlock());
  add({ id: "codeBlock", language: "" }, f.codeBlock, f.glyphs.codeBlock, true, undefined, {
    needsDialog: false,
    activate: () => {
      if (dialogs && !target.getActiveState().active.has("codeBlock")) {
        codeBlockDialog.activate();
        return;
      }
      target.execute({ id: "codeBlock", language: "" });
      refresh();
    },
  });
  add({ id: "horizontalRule" }, f.horizontalRule, f.glyphs.horizontalRule, false);

  // --- Insertions (3.5 à 3.7) ------------------------------------------------
  currentGroup = group(f.groups.insert);
  const link = { id: "link", href: "", text: "" } as const;
  add(
    link,
    f.link,
    f.glyphs.link,
    true,
    f.shortcuts.link,
    withDialog((d) => d.link()),
  );
  add(
    { id: "image", src: "", alt: "" },
    f.image,
    f.glyphs.image,
    false,
    undefined,
    withDialog((d) => d.image()),
  );
  currentGroup = group(f.groups.table);
  add(
    { id: "table", rows: 1, columns: 1 },
    f.table,
    f.glyphs.table,
    false,
    undefined,
    withDialog((d) => d.table()),
  );
  // Lignes et colonnes : mode formaté seulement, actifs dans un tableau.
  add({ id: "tableAddRow" }, f.tableAddRow, f.glyphs.tableAddRow, false, f.shortcuts.tableAddRow);
  add(
    { id: "tableAddColumn" },
    f.tableAddColumn,
    f.glyphs.tableAddColumn,
    false,
    f.shortcuts.tableAddColumn,
  );
  add(
    { id: "tableDeleteRow" },
    f.tableDeleteRow,
    f.glyphs.tableDeleteRow,
    false,
    f.shortcuts.tableDeleteRow,
  );
  add(
    { id: "tableDeleteColumn" },
    f.tableDeleteColumn,
    f.glyphs.tableDeleteColumn,
    false,
    f.shortcuts.tableDeleteColumn,
  );
  // 5.4 : alignement de la colonne (bouton enfoncé : alignement actuel ; un second
  // clic le retire).
  add({ id: "tableAlign", align: "left" }, f.tableAlignLeft, f.glyphs.tableAlignLeft, true);
  add({ id: "tableAlign", align: "center" }, f.tableAlignCenter, f.glyphs.tableAlignCenter, true);
  add({ id: "tableAlign", align: "right" }, f.tableAlignRight, f.glyphs.tableAlignRight, true);
  // Formules (les deux modes depuis 5.2) et diagramme.
  currentGroup = group(f.groups.math);
  add({ id: "math", display: "inline" }, f.mathInline, f.glyphs.mathInline, false);
  add({ id: "math", display: "block" }, f.mathBlock, f.glyphs.mathBlock, false);
  add({ id: "mermaid" }, f.mermaid, f.glyphs.mermaid, false);

  // --- Mise à jour de l'état ------------------------------------------------
  /** Raison pour laquelle `command` est indisponible maintenant (`null` : disponible). */
  const reasonFor = (command: EditCommand, state: ActiveState): Reason | null => {
    if (target.readOnly === true) return "readOnlyPmd";
    if (target.pmdPreview === true) return "pmdPreview";
    if (command.id === "image" && target.pmd === true) return "imageInPmd";
    if (!target.supports(command.id)) return otherMode();
    if (command.id === "undo" && !state.canUndo) return "nothingToUndo";
    if (command.id === "redo" && !state.canRedo) return "nothingToRedo";
    if (TABLE_EDITS.has(command.id) && !state.inTable) return "notInTable";
    return null;
  };

  const apply = (state: ActiveState) => {
    for (const { button, title, command, toggle, needsDialog } of buttons) {
      // Masqué seulement si la configuration n'a pas le dialogue (jamais selon le mode).
      button.hidden = needsDialog && !dialogs;
      const reason = reasonFor(command, state);
      // Commande absente du mode actif : jamais affichée comme enfoncée.
      const modeless = reason === "onlyRich" || reason === "onlyRaw";
      if (toggle) {
        button.setAttribute("aria-pressed", String(!modeless && isCommandActive(state, command)));
      }
      setUnavailable(button, title, reason);
    }
    const headings = target.supports("heading") || target.supports("paragraph");
    setUnavailable(
      menuButton,
      menuTitle,
      target.readOnly === true
        ? "readOnlyPmd"
        : target.pmdPreview === true
          ? "pmdPreview"
          : headings
            ? null
            : otherMode(),
    );
    if (!headings && !menu.hidden) closeMenu(false);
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
    trigger(id) {
      const entry = buttons.find((b) => b.command.id === id);
      if (!entry || entry.button.hidden) return;
      // 6.14 : état relu maintenant ; une commande désactivée ne s'exécute pas.
      refresh();
      if (entry.button.getAttribute("aria-disabled") === "true") return;
      entry.activate();
    },
    destroy() {
      unsubscribe();
      document.removeEventListener("mousedown", onDocumentClick);
      root.remove();
    },
  };
}
