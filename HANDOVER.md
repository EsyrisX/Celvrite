# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : correction R1 (phase 4, étape 2), le
15/12/2026.

## État actuel

- ## État actuel

- Base : `origin/main` = `9b38203` (étape 1b relue, plus deux commits de recette de la
  supervision). Dernière étiquette : `phase-3-validated` (`f0ef7fb`).
- Phase en cours : **phase 4, étape 2**. **R1 (P0) livré seul** : F5 / Ctrl+R
  rechargeaient la page et perdaient les documents non enregistrés. Bundle
  `marklite-phase4-etape-2-R1-<hash>.bundle` (`origin/main..main`), à vérifier par
  Jonathan sur l'installateur de la CI (F5, Ctrl+R, Ctrl+Maj+R, Ctrl+F5, clic droit sur
  la barre d'outils).
- Suite : 4.8 à 4.11 sur la même branche locale ; le bundle final de l'étape 2 partira
  de `origin/revue`.
- Le développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi après R1 : 565 tests TS + 1 mesure ignorée, 56 tests Rust, clippy, fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1b : voir run 49552957816 (supervision) ; R1 : non exécuté (en attente d'envoi)         |
| Compilation (CI, 3 systèmes)                 | R1 : non exécuté (en attente d'envoi) ; compilation Linux locale réussie                      |
| Recette manuelle Windows                     | étape 1 de la phase 4 : en cours (F5 constaté par Jonathan) ; R1 : non faite                  |

Vérification locale de R1 (pas une recette) : application compilée sous Xvfb (Linux,
WebKitGTK) : texte tapé, puis F5, Ctrl+R, Ctrl+Maj+R, Ctrl+F5 : rien ne se recharge, le
texte reste ; clic droit sur la barre d'outils : plus de menu « Reload » ; clic droit
dans l'éditeur : menu d'édition présent. Le réglage WebView2 ne s'applique que sous
Windows : non vérifiable ici.

1b a ajouté

- 4.1 `validateUrl` : schéma lu après décodage (entités, échappements).
- 4.2 `paths.rs` : lecteurs et partages comparés par genre (`Prefix`).
- 4.3 `SharedRich`, `DocumentSession.suspend/resume`, `Workspace` ; test par séquences
  aléatoires (`tests/workspace-random-dom.test.ts`, `RANDOM_SEED`, `RANDOM_OPS`).
- 4.4 `FileController.adopt`, `Workspace.newDocument/open`, `DialogQueue` ; Rust
  `OpenOutcome` (`opened` / `alreadyOpen`), `find_same_file` (crate `same-file`),
  erreur `openInAnotherTab`.
- 4.5 `Workspace.closeTab`, `canCloseWindow` (question unique `askUnsavedChangesMany`).
- 4.6 `ui/tab-bar.ts`, `state/active-tab.ts`.
- 4.7 `recent.rs`, `list_recent`, `open_recent(id)`, erreur `recentMissing`,
  `ui/recent-menu.ts`.

## Points à vérifier en recette (suggestions pour la supervision)

- Ouvrir deux fois le même fichier (aussi par un autre chemin : casse différente) :
  l'onglet existant est activé. L'enregistrer, puis le rouvrir : toujours reconnu.
- « Enregistrer sous » vers un fichier ouvert dans un autre onglet : refusé avec message.
- Fermer la fenêtre avec 0, 1, puis 3 onglets modifiés (dont un « Sans titre ») ; tester
  « Annuler » dans le dialogue « Enregistrer sous » au milieu de « Tout enregistrer ».
- Onglet en mode formaté non édité, changer d'onglet et revenir, enregistrer : fichier
  identique à l'octet près.
- Fichiers récents après redémarrage ; fichier supprimé puis choisi dans la liste.
- Mémoire du processus WebView2 avec 10 onglets (à comparer aux 15,4 Mo de la recette 2.14).

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée.
- Édition d'un lien existant : non demandée, notée en limite.
- Curseur placé avant un « . » final au retour en mode formaté (ancre D1 / E1) :
  correction ou limite documentée.

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo check --target x86_64-pc-windows-msvc --tests   # compile les tests #[cfg(windows)]
RANDOM_SEED=7 RANDOM_OPS=2000 pnpm vitest run tests/workspace-random-dom.test.ts   # autre graine
git fetch origin +refs/heads/revue:refs/remotes/origin/revue   # branche revue
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
(`target/debug/deps/marklite_lib-*`) avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : section « Onglets (phase 4) » et « Pièges connus » (identité de
  fichier jamais mémorisée, prêt de Milkdown, dialogues un à la fois).
- `ROADMAP.md` : phase 4, tâches 4.8 à 4.14 et limites de l'étape 1.
