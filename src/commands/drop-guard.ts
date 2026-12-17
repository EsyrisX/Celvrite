/**
 * Garde-fou du glisser-déposer (5.6, même famille que R1) : déposer quoi que ce soit
 * (fichier, dossier, lien, texte, image venant d'un navigateur) ne doit JAMAIS
 * remplacer ni recharger la page, sinon tout le travail non enregistré est perdu.
 *
 * Trois niveaux :
 * 1. Tauri (`dragDropEnabled: true`) reçoit les fichiers déposés : ils arrivent à
 *    Rust (`WindowEvent::DragDrop`), pas à la page.
 * 2. Rust refuse toute navigation qui quitte l'application (`drop.rs`,
 *    `navigation_allowed`) : même si la WebView voulait ouvrir un fichier ou un lien
 *    déposé, elle ne le pourrait pas.
 * 3. Ici : tout `dragover` / `drop` que personne n'a traité (un éditeur qui insère du
 *    texte déposé l'a déjà annulé) est annulé, ce qui empêche l'action par défaut du
 *    navigateur (ouvrir le fichier ou le lien à la place de la page).
 */
export function installDropGuard(target: Window): void {
  const cancel = (event: Event): void => {
    if (!event.defaultPrevented) event.preventDefault();
  };
  // Phase de propagation, sur la fenêtre : après les éditeurs, qui gèrent eux-mêmes
  // le texte déposé chez eux.
  target.addEventListener("dragover", cancel);
  target.addEventListener("drop", cancel);
}
