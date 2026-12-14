/**
 * Contrat commun aux deux éditeurs (brut aujourd'hui, formaté en phase 2).
 * Le reste de l'application ne connaît que cette interface.
 */

/** Photographie du contenu à un instant donné. */
export interface EditorSnapshot {
  readonly content: string;
  /**
   * Repère opaque identifiant cette version du document. On le rend à
   * `markSaved` après un enregistrement réussi : si l'utilisateur a tapé pendant
   * l'écriture sur disque, le document reste bien marqué comme modifié.
   */
  readonly marker: unknown;
}

export interface EditorAdapter {
  snapshot(): EditorSnapshot;
  /** Remplace tout le contenu (nouvel historique d'annulation) et le considère comme enregistré. */
  load(content: string): void;
  markSaved(marker: unknown): void;
  /** Appelé après chaque modification, avec l'état « modifié » recalculé. */
  onModifiedChange(callback: (modified: boolean) => void): void;
  focus(): void;
  destroy(): void;
}
