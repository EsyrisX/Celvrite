/**
 * R1 (P0, perte de données) : empêcher le rechargement de la page.
 *
 * Dans une WebView, F5, Ctrl+F5, Ctrl+R et Ctrl+Maj+R rechargent la page comme
 * dans un navigateur : l'application repart de zéro (« Sans titre ») et tout ce
 * qui n'était pas enregistré est perdu, sans question.
 *
 * Deux protections :
 * 1. Windows : `browserAcceleratorKeys: false` (`tauri.conf.json`) désactive les
 *    raccourcis propres au navigateur dans WebView2 (voir ARCHITECTURE.md).
 * 2. Partout (et pour Linux / macOS, où ce réglage n'existe pas) : ce module
 *    intercepte ces touches au niveau de la fenêtre, en phase de capture, AVANT
 *    toute autre logique de l'application : quel que soit l'onglet, le mode, et
 *    même pendant un dialogue d'insertion.
 * 3. Menu contextuel : hors d'une zone de saisie, le menu par défaut de la
 *    WebView propose « Actualiser » / « Reload » (constaté sous WebKitGTK ; même
 *    menu de page dans WebView2). Il est supprimé hors des zones de saisie ; dans
 *    l'éditeur et les champs, le menu d'édition (copier, coller, orthographe)
 *    reste disponible : il ne propose pas de rechargement.
 */

/** Ce qu'on lit d'un événement clavier (testable sans DOM). */
export interface ReloadKeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * Touche qui recharge la page : F5 (seul ou avec Ctrl, Maj...), Ctrl+R ou
 * Ctrl+Maj+R (Cmd sous macOS), et la touche multimédia « Actualiser ».
 */
export function isReloadKey(e: ReloadKeyLike): boolean {
  if (e.key === "F5" || e.key === "BrowserRefresh") return true;
  return (e.ctrlKey || e.metaKey) && (e.key === "r" || e.key === "R");
}

/**
 * Installe la protection sur `target` (la fenêtre). À appeler en tout premier
 * dans `main.ts` : les écouteurs d'une même cible et d'une même phase
 * s'exécutent dans l'ordre d'inscription, et `stopImmediatePropagation`
 * empêche alors tous les autres de voir la touche.
 */
/** Zone de saisie (le menu contextuel y reste : couper, copier, coller, orthographe). */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return (
    target.closest('input, textarea, [contenteditable]:not([contenteditable="false"])') !== null
  );
}

export function installReloadGuard(target: Pick<Window, "addEventListener">): void {
  target.addEventListener(
    "contextmenu",
    (event) => {
      if (!isEditableTarget(event.target)) event.preventDefault();
    },
    { capture: true },
  );
  target.addEventListener(
    "keydown",
    (event) => {
      if (!isReloadKey(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );
}
