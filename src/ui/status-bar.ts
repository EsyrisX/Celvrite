/**
 * Barre d'état (4.8) de l'onglet actif : mots, caractères, ligne / colonne,
 * encodage, fin de ligne, mode, et signalement des `\r` isolés.
 *
 * Performance : une frappe ne fait QUE programmer un recalcul (aucun parcours
 * du document) ; les compteurs sont recalculés au plus une fois par
 * `COUNT_DELAY` ms, sur le texte de l'éditeur actif (sans sérialiser le mode
 * formaté). Ligne / colonne : immédiates, calcul local au curseur.
 */
import { t } from "../i18n";
import type { CursorPosition } from "../editor/types";
import { countText, type TextStats } from "../markdown/stats";
import type { DocumentState } from "../state/document";
import type { Tab, Workspace } from "../state/workspace";

export const COUNT_DELAY = 300;

export interface StatusBar {
  readonly element: HTMLElement;
  /** Appelé à chaque modification du contenu : programme seulement un recalcul. */
  contentChanged(): void;
  /** Recalcule tout de suite (tests, changement d'onglet). */
  refreshCounts(): void;
}

export interface StatusBarOptions {
  /** Pour les tests : comptage et minuterie injectables. */
  count?: (text: string) => TextStats;
  setTimer?: (fn: () => void, ms: number) => unknown;
}

export function createStatusBar(workspace: Workspace, options: StatusBarOptions = {}): StatusBar {
  const count = options.count ?? countText;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));

  const element = document.createElement("footer");
  element.className = "ml-statusbar";
  element.setAttribute("aria-label", t.status.label);

  const cell = (name: string): HTMLSpanElement => {
    const span = document.createElement("span");
    span.className = `ml-statusbar__item ml-statusbar__${name}`;
    element.append(span);
    return span;
  };
  const warning = cell("warning");
  warning.setAttribute("role", "status");
  const counts = cell("counts");
  const position = cell("position");
  const encoding = cell("encoding");
  const eol = cell("eol");
  const mode = cell("mode");

  let tab: Tab = workspace.active;
  let pending = false;
  let unsubscribe: (() => void)[] = [];

  const showCounts = (stats: TextStats): void => {
    counts.textContent = t.status.counts(stats.words, stats.characters);
  };

  const refreshCounts = (): void => {
    pending = false;
    showCounts(count(tab.session.statsText()));
  };

  const contentChanged = (): void => {
    if (pending) return;
    pending = true;
    setTimer(() => {
      // L'onglet a pu changer entre-temps : on compte celui qui est affiché.
      if (pending) refreshCounts();
    }, COUNT_DELAY);
  };

  const showPosition = (pos: CursorPosition | null): void => {
    position.hidden = pos === null;
    position.textContent = pos ? t.status.position(pos.line, pos.column) : "";
  };

  const showDocument = (state: DocumentState): void => {
    encoding.textContent = state.hasBom ? t.status.utf8Bom : t.status.utf8;
    eol.textContent = state.mixedLineEndings
      ? t.status.eolMixed
      : state.lineEnding === "crlf"
        ? t.status.eolCrlf
        : t.status.eolLf;
    eol.title = state.mixedLineEndings ? t.status.eolMixedTitle : "";
    // 0.4.0 (V2) : document PMD : badge et vue (aperçu ou brut) à la place du mode.
    mode.textContent =
      state.pmd !== null
        ? state.pmdView === "preview"
          ? t.pmd.statusPreview
          : t.pmd.statusRaw
        : state.mode === "rich"
          ? t.status.modeRich
          : t.status.modeRaw;
    mode.classList.toggle("ml-statusbar__mode--pmd", state.pmd !== null);
    mode.title = state.pmd !== null ? t.pmd.badgeTitle : "";
    // E3 (0.4.0) : sauvegarde automatique arrêtée (PMD refusé) : dit ici, sans fenêtre.
    const note = state.autoSaveNote ?? (state.loneCr ? t.status.loneCr : null);
    warning.hidden = note === null;
    warning.textContent = note ?? "";
  };

  const follow = (): void => {
    for (const off of unsubscribe) off();
    tab = workspace.active;
    unsubscribe = [
      tab.session.onChange(contentChanged),
      tab.session.onSelectionChange(() => {
        showPosition(tab.session.cursorPosition());
      }),
      tab.store.subscribe(showDocument),
    ];
    showDocument(tab.store.state);
    showPosition(tab.session.cursorPosition());
    refreshCounts();
  };

  workspace.onChange(() => {
    if (workspace.active !== tab) follow();
  });
  follow();

  return { element, contentChanged, refreshCounts };
}
