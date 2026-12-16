/**
 * Panneau Rechercher / remplacer (4.9, 4.10), commun aux deux modes : il parle
 * à l'éditeur actif par `EditorSearch` (aucun import d'éditeur ici).
 *
 * - Recherche littérale : surlignage à chaque frappe dans le champ.
 * - Expression régulière : recherche seulement sur Entrée ou « Suivant » (une
 *   regex catastrophique ne peut pas être interrompue ; voir `editor/find.ts`).
 * - Entrée : suivant ; Maj+Entrée : précédent ; Entrée dans « Remplacer par » :
 *   remplacer ; Échap : fermer et rendre le focus à l'éditeur.
 * - Changer d'onglet ou de mode : les surlignages de l'éditeur quitté sont
 *   effacés, la recherche (littérale) est relancée dans le nouveau.
 * - Mode formaté : pas d'expression régulière (bouton désactivé).
 */
import { t } from "../i18n";
import type { EditorSearch, SearchQuery, SearchStatus } from "../editor/types";

export interface FindPanelDeps {
  /** Recherche de l'éditeur actif (change avec l'onglet ou le mode). */
  target(): EditorSearch | null;
  /**
   * Document courant (l'onglet actif) : l'éditeur formaté étant partagé, deux
   * onglets en mode formaté ont la même `EditorSearch` ; changer d'onglet doit
   * quand même relancer la recherche.
   */
  scope?(): unknown;
  /** Prévient quand l'éditeur actif a pu changer ; le panneau compare lui-même. */
  onTargetChange(listener: () => void): void;
  /** Rend le focus à l'éditeur. */
  focusEditor(): void;
}

export interface FindPanel {
  readonly element: HTMLElement;
  /** Ouvre (ou montre) le panneau ; `replace` : avec la ligne « Remplacer par ». */
  open(replace: boolean): void;
  close(): void;
  readonly isOpen: boolean;
}

export function createFindPanel(deps: FindPanelDeps): FindPanel {
  const f = t.find;
  const element = document.createElement("div");
  element.className = "ml-find";
  element.setAttribute("role", "search");
  element.setAttribute("aria-label", f.label);
  element.hidden = true;

  const row = (): HTMLDivElement => {
    const div = document.createElement("div");
    div.className = "ml-find__row";
    element.append(div);
    return div;
  };
  const input = (label: string, placeholder: string): HTMLInputElement => {
    const el = document.createElement("input");
    el.type = "text";
    el.className = "ml-find__input";
    el.spellcheck = false;
    el.autocomplete = "off";
    el.setAttribute("aria-label", label);
    el.placeholder = placeholder;
    return el;
  };
  const button = (text: string, label: string, onClick: () => void): HTMLButtonElement => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "ml-btn ml-find__btn";
    el.textContent = text;
    el.title = label;
    el.setAttribute("aria-label", label);
    el.addEventListener("click", onClick);
    return el;
  };
  const toggle = (text: string, label: string): HTMLButtonElement => {
    const el = button(text, label, () => {
      if (el.disabled) return;
      el.setAttribute("aria-pressed", String(el.getAttribute("aria-pressed") !== "true"));
      optionsChanged();
    });
    el.classList.add("ml-find__toggle");
    el.setAttribute("aria-pressed", "false");
    return el;
  };

  const findRow = row();
  const findInput = input(f.find, f.findPlaceholder);
  const caseToggle = toggle("Aa", f.caseSensitive);
  const wordToggle = toggle(f.wholeWordGlyph, f.wholeWord);
  const regexToggle = toggle(".*", f.regex);
  const prev = button("↑", f.previous, () => {
    go(-1);
  });
  const next = button("↓", f.next, () => {
    go(1);
  });
  const status = document.createElement("span");
  status.className = "ml-find__status";
  status.setAttribute("aria-live", "polite");
  const close = button("×", f.close, () => {
    closePanel();
  });
  findRow.append(findInput, caseToggle, wordToggle, regexToggle, prev, next, status, close);

  const replaceRow = row();
  const replaceInput = input(f.replace, f.replacePlaceholder);
  const replaceOne = button(f.replaceOne, f.replaceOne, () => {
    replace();
  });
  const replaceAll = button(f.replaceAll, f.replaceAllTitle, () => {
    replaceEverything();
  });
  replaceRow.append(replaceInput, replaceOne, replaceAll);

  let current: EditorSearch | null = null;
  let currentScope: unknown = undefined;
  let open = false;

  const pressed = (el: HTMLButtonElement) => el.getAttribute("aria-pressed") === "true";

  const query = (): SearchQuery => ({
    text: findInput.value,
    caseSensitive: pressed(caseToggle),
    wholeWord: pressed(wordToggle),
    regex: pressed(regexToggle) && (current?.regexSupported ?? false),
  });

  const show = (result: SearchStatus | null, message?: string): void => {
    status.removeAttribute("role");
    status.classList.remove("is-error");
    findInput.removeAttribute("aria-invalid");
    if (message !== undefined) {
      status.textContent = message;
    } else if (result === null) {
      status.textContent = "";
    } else if (result.error !== null) {
      status.textContent = f.invalidRegex(result.error);
      status.setAttribute("role", "alert");
      status.classList.add("is-error");
      findInput.setAttribute("aria-invalid", "true");
    } else if (findInput.value === "") {
      status.textContent = "";
    } else if (result.total === 0) {
      status.textContent = f.noResult;
    } else {
      status.textContent = f.count(result.current, result.total, result.capped);
    }
  };

  /** Recherche « vivante » : littérale seulement. */
  const live = (): void => {
    if (!current) {
      show(null, f.unavailable);
      return;
    }
    const q = query();
    if (q.regex) {
      current.highlight(null);
      show(null, q.text === "" ? "" : f.pressEnter);
      return;
    }
    show(current.highlight(q.text === "" ? null : q));
  };

  const go = (direction: 1 | -1): void => {
    if (!current) {
      show(null, f.unavailable);
      return;
    }
    const q = query();
    if (q.text === "") return;
    show(current.find(q, direction));
  };

  const replace = (): void => {
    if (!current) return;
    const q = query();
    if (q.text === "") return;
    show(current.replace(q, replaceInput.value));
  };

  const replaceEverything = (): void => {
    if (!current) return;
    const q = query();
    if (q.text === "") return;
    const count = current.replaceAll(q, replaceInput.value);
    show(null, f.replaced(count));
  };

  const optionsChanged = (): void => {
    live();
  };

  const syncTarget = (): void => {
    const target = deps.target();
    const scope = deps.scope?.();
    if (target === current && scope === currentScope) return;
    current?.highlight(null);
    current = target;
    currentScope = scope;
    regexToggle.disabled = !(current?.regexSupported ?? false);
    regexToggle.title = regexToggle.disabled ? f.regexUnavailable : f.regex;
    if (open) live();
  };

  findInput.addEventListener("input", live);
  findInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      go(event.shiftKey ? -1 : 1);
    }
  });
  replaceInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      replace();
    }
  });
  element.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePanel();
    }
  });

  function closePanel(): void {
    if (!open) return;
    open = false;
    element.hidden = true;
    current?.highlight(null);
    show(null);
    deps.focusEditor();
  }

  deps.onTargetChange(syncTarget);
  syncTarget();

  return {
    element,
    get isOpen() {
      return open;
    },
    open(withReplace) {
      syncTarget();
      replaceRow.hidden = !withReplace;
      element.hidden = false;
      const wasOpen = open;
      open = true;
      if (!wasOpen) live();
      findInput.focus();
      findInput.select();
    },
    close: closePanel,
  };
}
