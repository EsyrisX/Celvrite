/**
 * Vues « onglet actif » (phase 4) : la barre de mise en forme, le titre de la
 * fenêtre et le bouton de mode suivent l'onglet actif sans connaître les onglets.
 */
import {
  Listeners,
  type ActiveState,
  type CommandId,
  type CommandTarget,
  type EditCommand,
  type EditorMode,
} from "../editor/types";
import type { DocumentState } from "./document";
import type { Workspace } from "./workspace";

/** `CommandTarget` qui délègue à la session de l'onglet actif. */
export class ActiveTabTarget implements CommandTarget {
  readonly #workspace: Workspace;
  readonly #listeners = new Listeners();
  #unsubscribe: () => void = () => undefined;

  constructor(workspace: Workspace) {
    this.#workspace = workspace;
    this.#follow();
    workspace.onChange(() => {
      this.#follow();
      this.#listeners.emit();
    });
  }

  get mode(): EditorMode {
    return this.#workspace.active.session.mode;
  }

  execute(command: EditCommand): boolean {
    return this.#workspace.active.session.execute(command);
  }

  supports(id: CommandId): boolean {
    return this.#workspace.active.session.supports(id);
  }

  get readOnly(): boolean {
    return this.#workspace.active.session.restrictions.readOnly;
  }

  /** E1 (0.4.0) : l'onglet actif affiche un document PMD (pas d'images). */
  get pmd(): boolean {
    return this.#workspace.active.store.state.pmd !== null;
  }

  /** X3 (0.4.0) : l'onglet actif montre l'aperçu d'un PMD (corps masqué). */
  get pmdPreview(): boolean {
    const state = this.#workspace.active.store.state;
    return state.pmd !== null && state.pmdView === "preview";
  }

  getActiveState(): ActiveState {
    return this.#workspace.active.session.getActiveState();
  }

  onSelectionChange(listener: () => void): () => void {
    return this.#listeners.add(listener);
  }

  focus(): void {
    this.#workspace.active.session.focus();
  }

  #follow(): void {
    this.#unsubscribe();
    this.#unsubscribe = this.#workspace.active.session.onSelectionChange(() => {
      this.#listeners.emit();
    });
  }
}

/**
 * Appelle `listener` avec l'état du document de l'onglet actif : à chaque
 * changement de cet état, et à chaque changement d'onglet actif.
 */
export function followActiveDocument(
  workspace: Workspace,
  listener: (state: DocumentState) => void,
): void {
  let unsubscribe: () => void = () => undefined;
  let current = workspace.active;
  const follow = () => {
    unsubscribe();
    current = workspace.active;
    unsubscribe = current.store.subscribe((state) => {
      listener(state);
    });
    listener(current.store.state);
  };
  workspace.onChange(() => {
    if (workspace.active !== current) follow();
  });
  follow();
}
