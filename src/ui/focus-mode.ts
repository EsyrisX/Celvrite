/**
 * Mode concentration (4.13) : seule la zone de texte reste visible (barres
 * d'outils, d'onglets et d'état masquées par la classe `is-focus` de la racine).
 *
 * Rien n'est détruit ni recréé : onglets, curseur, historique et documents sont
 * intacts. Tous les raccourcis restent actifs (ils passent par l'écouteur global
 * de `main.ts`, qui ne dépend pas de la visibilité des barres), et l'indicateur
 * « modifié » reste dans le titre de la fenêtre.
 *
 * Entrée et sortie : Ctrl+Maj+F (bascule) ; sortie aussi par Échap, mais en
 * DERNIER : un dialogue ouvert se ferme d'abord, puis le panneau de recherche
 * (voir `escapeAction`).
 */

export interface FocusMode {
  readonly active: boolean;
  enter(): void;
  exit(): void;
  toggle(): void;
}

export const FOCUS_CLASS = "is-focus";

export function createFocusMode(
  root: HTMLElement,
  onChange?: (active: boolean) => void,
): FocusMode {
  let active = false;
  const set = (next: boolean): void => {
    if (next === active) return;
    active = next;
    root.classList.toggle(FOCUS_CLASS, active);
    onChange?.(active);
  };
  return {
    get active() {
      return active;
    },
    enter: () => {
      set(true);
    },
    exit: () => {
      set(false);
    },
    toggle: () => {
      set(!active);
    },
  };
}

export type EscapeAction = "none" | "closeFind" | "exitFocus";

/**
 * Ce que fait Échap quand l'événement arrive à la fenêtre (phase de propagation,
 * donc APRÈS les gestionnaires des éléments) :
 * 1. un dialogue d'insertion ou de paramètres gère Échap lui-même et arrête
 *    l'événement ; s'il est encore ouvert ici, on ne fait rien ;
 * 2. sinon, le panneau de recherche ouvert se ferme ;
 * 3. sinon seulement, on quitte le mode concentration.
 */
export function escapeAction(state: {
  readonly dialogOpen: boolean;
  readonly findOpen: boolean;
  readonly focusActive: boolean;
}): EscapeAction {
  if (state.dialogOpen) return "none";
  if (state.findOpen) return "closeFind";
  if (state.focusActive) return "exitFocus";
  return "none";
}

export interface EscapeDeps {
  readonly dialogOpen: () => boolean;
  readonly find: { readonly isOpen: boolean; close(): void };
  readonly focus: FocusMode;
  /** Rendre le focus à l'éditeur après une fermeture. */
  readonly focusEditor: () => void;
}

/**
 * Écouteur d'Échap, posé sur la fenêtre en phase de propagation (pas de capture) :
 * les menus, dialogues et le champ de recherche traitent Échap avant lui et
 * l'arrêtent (`stopPropagation`) ; un événement déjà traité (`defaultPrevented`,
 * par exemple CodeMirror qui réduit une sélection multiple) est ignoré.
 * Renvoie la fonction qui retire l'écouteur.
 */
export function installEscapeHandler(target: EventTarget, deps: EscapeDeps): () => void {
  const listener = (event: Event): void => {
    if (!(event instanceof KeyboardEvent)) return;
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const action = escapeAction({
      dialogOpen: deps.dialogOpen(),
      findOpen: deps.find.isOpen,
      focusActive: deps.focus.active,
    });
    if (action === "none") return;
    event.preventDefault();
    if (action === "closeFind") deps.find.close();
    else deps.focus.exit();
    deps.focusEditor();
  };
  target.addEventListener("keydown", listener);
  return () => {
    target.removeEventListener("keydown", listener);
  };
}
