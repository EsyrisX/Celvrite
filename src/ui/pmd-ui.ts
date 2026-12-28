/**
 * 0.4.0 : interface qui suit la sorte du document actif (PMD ou Markdown) : volet de
 * l'aperçu, bandeau, bouton de mode, `data-pmd-view` de l'éditeur, boutons
 * Enregistrer / Enregistrer sous, export PMD. Extrait de `main.ts` (F1) pour être
 * testé sans Tauri : toutes les dépendances sont injectées.
 *
 * F1 (recette 41.11) : quand le document actif n'est pas un PMD (autre onglet,
 * « Enregistrer sous » en `.md`, session restaurée), le volet de l'aperçu doit être
 * MASQUÉ, pas seulement vidé : sinon il occupe toute la hauteur et repousse l'éditeur
 * Markdown sous la barre d'état.
 */
import { t } from "../i18n";
import type { DocId, PmdApi } from "../ipc";
import type { DocumentState } from "../state/document";
import type { PmdView } from "../pmd/view";

/** Ce que `main.ts` charge à la demande (`src/pmd/view.ts`). */
export interface PmdViewModule {
  createPmdView(deps: { api: PmdApi }): PmdView;
  renderPmdBanner(
    banner: HTMLElement,
    state: {
      readonly pmd: NonNullable<DocumentState["pmd"]>;
      readonly pmdView: DocumentState["pmdView"];
    },
  ): void;
}

export interface PmdUiDeps {
  readonly editorHost: HTMLElement;
  readonly banner: HTMLElement;
  readonly modeButton: HTMLElement;
  /** Bouton désactivé (`reason`) ou rétabli (`null`), avec son infobulle. */
  readonly setSaveDisabled: (reason: string | null) => void;
  readonly setSaveAsDisabled: (reason: string | null) => void;
  /** Export PMD indisponible pour un PMD. */
  readonly setExportUnavailable: (reason: string | null) => void;
  /** Module de l'aperçu, chargé une fois (`null` : échec, déjà signalé). */
  readonly loadModule: () => Promise<PmdViewModule | null>;
  readonly api: PmdApi;
  /** État du document actif au moment de l'appel (il a pu changer entre-temps). */
  readonly current: () => DocumentState;
  /** Corps du document actif (aperçu d'un corps modifié). */
  readonly body: () => string;
  /** Focus dans l'éditeur actif. */
  readonly focusEditor: () => void;
}

/**
 * X3 (0.4.0) : la recherche porte sur le corps ; un PMD en aperçu passe d'abord en mode
 * brut, pour que les correspondances (et les remplacements) soient visibles.
 */
export async function showBodyForFind(tab: {
  readonly store: { readonly state: DocumentState };
  readonly modes: { toggle(): Promise<unknown> };
}): Promise<void> {
  const state = tab.store.state;
  if (state.pmd !== null && state.pmdView === "preview") await tab.modes.toggle();
}

export interface PmdUi {
  apply(state: DocumentState): void;
  /** Volet de l'aperçu, s'il a déjà été créé (tests). */
  readonly view: PmdView | null;
}

export function createPmdUi(deps: PmdUiDeps): PmdUi {
  let view: PmdView | null = null;
  let shownView: DocumentState["pmdView"] | null = null;
  const { editorHost, banner, modeButton } = deps;

  const apply = (state: DocumentState): void => {
    const pmd = state.pmd;
    // E1 (0.4.0) : un PMD s'enregistre, sauf en lecture seule (commentaires ou
    // signature) ; « Enregistrer sous » reste toujours possible (PMD ou Markdown).
    const readOnly = pmd !== null && pmd.readOnly.length > 0;
    deps.setSaveDisabled(readOnly ? t.pmd.saveReadOnly : null);
    deps.setSaveAsDisabled(null);
    deps.setExportUnavailable(pmd === null ? null : t.pmd.exportDisabled);
    if (pmd === null) {
      delete editorHost.dataset.pmdView;
      banner.hidden = true;
      if (view !== null) {
        // F1 : masqué, pas seulement vidé ; et le focus ne reste pas dans un volet
        // masqué.
        const hadFocus = view.element.contains(document.activeElement);
        view.clear();
        view.element.hidden = true;
        if (hadFocus) deps.focusEditor();
      }
      shownView = null;
      modeButton.textContent = t.toolbar.richMode;
      modeButton.setAttribute("aria-label", t.toolbar.richMode);
      modeButton.title = t.toolbar.richModeTitle;
      modeButton.setAttribute("aria-pressed", String(state.mode === "rich"));
      return;
    }
    editorHost.dataset.pmdView = state.pmdView;
    modeButton.textContent = t.pmd.previewButton;
    modeButton.setAttribute("aria-label", t.pmd.previewButton);
    modeButton.title =
      state.pmdView === "preview" ? t.pmd.rawButtonTitle : t.pmd.previewButtonTitle;
    modeButton.setAttribute("aria-pressed", String(state.pmdView === "preview"));
    const viewChanged = shownView !== null && shownView !== state.pmdView;
    shownView = state.pmdView;
    const docId: DocId | null = state.docId;
    void deps.loadModule().then((module) => {
      if (!module) return;
      // L'onglet ou sa vue ont pu changer pendant le chargement : état actuel.
      const current = deps.current();
      if (current.pmd === null || current.docId !== docId) return;
      if (view === null) {
        view = module.createPmdView({ api: deps.api });
        editorHost.append(view.element);
      }
      module.renderPmdBanner(banner, { pmd: current.pmd, pmdView: current.pmdView });
      view.element.hidden = current.pmdView !== "preview";
      if (current.pmdView === "preview" && docId !== null) {
        // E1 : corps modifié, pas encore enregistré : l'aperçu le montre (ou ses
        // erreurs). Il ne change pas tant que l'aperçu est affiché.
        const body = current.modified ? deps.body() : null;
        view.show(docId, current.pmd, body);
      }
      if (viewChanged) {
        if (current.pmdView === "preview") view.element.focus();
        else deps.focusEditor();
      }
    });
  };

  return {
    apply,
    get view() {
      return view;
    },
  };
}
