/**
 * Faux éditeur respectant `EditorAdapter`, pour tester `DocumentSession` sans DOM.
 * - mode "raw" : getMarkdown renvoie le texte tel quel ;
 * - mode "rich" : imite Milkdown : renvoie la source reçue tant qu'il n'y a pas eu
 *   d'édition, sinon une version « normalisée » (ici : `---` devient `***`).
 */
import {
  Listeners,
  isModifiedAgainst,
  isRevisionMarker,
  type CursorHint,
  type EditorAdapter,
  type EditorMode,
  type RevisionMarker,
} from "../../src/editor/types";

export const fakeNormalize = (md: string): string => md.replaceAll("---", "***");

export class FakeAdapter implements EditorAdapter {
  readonly mode: EditorMode;
  revision = 0;
  visible = true;
  hint: CursorHint = { block: 0, fraction: 0 };
  readonly setMarkdownCalls: { markdown: string; resetHistory: boolean }[] = [];
  #content = "";
  #source: string | null = null;
  #saved: RevisionMarker = { markdown: "", revision: 0 };
  readonly #listeners = new Listeners();

  constructor(mode: EditorMode) {
    this.mode = mode;
  }

  /** Simule une frappe de l'utilisateur. */
  type(text: string): void {
    this.#content += text;
    this.#source = null;
    this.revision++;
    this.#listeners.emit();
  }

  getMarkdown(): string {
    if (this.#source !== null) return this.#source;
    return this.mode === "rich" ? fakeNormalize(this.#content) : this.#content;
  }
  setMarkdown(markdown: string, options: { resetHistory: boolean }): void {
    this.setMarkdownCalls.push({ markdown, resetHistory: options.resetHistory });
    this.#content = markdown;
    this.#source = this.mode === "rich" ? markdown : null;
    this.revision++;
    this.#listeners.emit();
  }
  matches(markdown: string): boolean {
    return this.getMarkdown() === markdown;
  }
  snapshot() {
    const markdown = this.getMarkdown();
    return { content: markdown, marker: { markdown, revision: this.revision } };
  }
  load(content: string): void {
    this.setMarkdown(content, { resetHistory: true });
    this.#saved = { markdown: content, revision: this.revision };
  }
  markSaved(marker: unknown): void {
    if (isRevisionMarker(marker)) this.#saved = marker;
  }
  isModified(): boolean {
    return isModifiedAgainst(this, this.#saved);
  }
  onChange(listener: () => void): () => void {
    return this.#listeners.add(listener);
  }
  getCursorHint(): CursorHint {
    return this.hint;
  }
  setCursorHint(hint: CursorHint): void {
    this.hint = hint;
  }
  setVisible(visible: boolean): void {
    this.visible = visible;
  }
  focus(): void {
    /* rien */
  }
  destroy(): void {
    /* rien */
  }
}
