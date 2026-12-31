/** Identifiants des commandes déclenchables au clavier. */
export type CommandId =
  | "file.new"
  | "file.open"
  | "file.save"
  | "file.saveAs"
  | "view.toggleMode"
  | "format.bold"
  | "format.italic"
  | "format.link"
  | "view.zoomIn"
  | "view.zoomOut"
  | "view.zoomReset"
  | "tab.close"
  | "tab.next"
  | "tab.previous"
  | "find.open"
  | "find.replace"
  | "view.focus"
  | "code.copy";

/** Sous-ensemble de `KeyboardEvent` utilisé : facilite les tests. */
export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  /** Touche physique (`KeyboardEvent.code`) : rend le zoom indépendant de la disposition. */
  code?: string;
}

/**
 * Associe une combinaison de touches à une commande.
 * Ctrl sous Windows/Linux, Cmd (meta) sous macOS.
 */
export function matchShortcut(e: KeyLike): CommandId | null {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod || e.altKey) return null;
  const zoom = matchZoom(e);
  if (zoom) return zoom;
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
    // Mêmes commandes que les boutons de la barre (voir `FormatToolbar.trigger`).
    case "b":
      return e.shiftKey ? null : "format.bold";
    case "i":
      return e.shiftKey ? null : "format.italic";
    case "k":
      return e.shiftKey ? null : "format.link";
    // Onglets et recherche (4.11).
    case "w":
      return e.shiftKey ? null : "tab.close";
    case "tab":
      return e.shiftKey ? "tab.previous" : "tab.next";
    case "f":
      // 4.13 : Ctrl+Maj+F, libre dans CodeMirror, Milkdown et WebView2 (voir
      // le tableau des raccourcis d'ARCHITECTURE.md).
      return e.shiftKey ? "view.focus" : "find.open";
    case "h":
      return e.shiftKey ? null : "find.replace";
    case "c":
      // 0.6.0 (étape 2) : Ctrl+Maj+C, « Copier le bloc de code » (mode formaté).
      // Libre dans CodeMirror, Milkdown et ProseMirror (vérifié dans les paquets
      // installés) ; WebView2 : inspecteur désactivé (`browserAcceleratorKeys`).
      // Ctrl+C seul reste la copie ordinaire.
      return e.shiftKey ? "code.copy" : null;
    default:
      return null;
  }
}

/**
 * Zoom : Ctrl et « + », « - » ou « 0 », sur la rangée du haut ou le pavé
 * numérique, avec ou sans Maj (sur un clavier AZERTY, « + » et « 0 » demandent
 * Maj ; Ctrl+à, touche physique Digit0, vaut aussi Ctrl+0).
 */
function matchZoom(e: KeyLike): CommandId | null {
  switch (e.key) {
    case "+":
    case "=":
      return "view.zoomIn";
    case "-":
    case "_":
      return "view.zoomOut";
    case "0":
      return "view.zoomReset";
    default:
      break;
  }
  switch (e.code) {
    case "NumpadAdd":
      return "view.zoomIn";
    case "NumpadSubtract":
      return "view.zoomOut";
    case "Digit0":
    case "Numpad0":
      return "view.zoomReset";
    default:
      return null;
  }
}
