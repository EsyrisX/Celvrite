/** Identifiants des commandes déclenchables au clavier. */
export type CommandId = "file.new" | "file.open" | "file.save" | "file.saveAs" | "view.toggleMode";

/** Sous-ensemble de `KeyboardEvent` utilisé : facilite les tests. */
export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * Associe une combinaison de touches à une commande.
 * Ctrl sous Windows/Linux, Cmd (meta) sous macOS.
 */
export function matchShortcut(e: KeyLike): CommandId | null {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod || e.altKey) return null;
  // Avec Maj enfoncée, `key` vaut "S" (majuscule) : on normalise.
  switch (e.key.toLowerCase()) {
    case "n":
      return e.shiftKey ? null : "file.new";
    case "o":
      return e.shiftKey ? null : "file.open";
    case "s":
      return e.shiftKey ? "file.saveAs" : "file.save";
    case "e":
      return e.shiftKey ? null : "view.toggleMode";
    default:
      return null;
  }
}
