# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1b de la phase 4
(tâches 4.1 à 4.7), le 15/12/2026.

## État actuel

- Base : `origin/revue` = `33086b2` (conception 4.0 validée). `origin/main` = `f0ef7fb`
  (`phase-3-validated`).
- Phase en cours : **phase 4, étape 1b livrée** (onglets, fichiers récents, deux
  corrections de sécurité), en attente de revue, de CI et de recette. **Ne pas
  commencer l'étape 2** (barre d'état, rechercher / remplacer, raccourcis) avant
  validation.
- Commits de l'étape : `fix(4.1)`, `fix(4.2)`, `feat(4.3)` à `feat(4.7)`,
  `docs(phase 4, étape 1b)`.
- Livraison : `marklite-phase4-etape-1b-<hash>.bundle` (`origin/revue..main`). Le
  développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 542 tests TS + 1 mesure ignorée (dont 2 000 opérations aléatoires sur onglets), 56 tests Rust (dont lecture seule, exécutés hors root), clippy, fmt, `check-bundle` ; tests `#[cfg(windows)]` compilés et passés à clippy pour Windows, non exécutés |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (en attente d'envoi)                                                                                                                                                                                                                              |
| Compilation (CI, 3 systèmes)                 | non exécuté (en attente d'envoi) ; compilation Linux locale réussie                                                                                                                                                                                           |
| Recette manuelle Windows                     | phase 3 : faite (3.1 à 3.31 OK) ; phase 4 : non faite                                                                                                                                                                                                         |

Vérifications locales en plus des tests (pas une recette) : application compilée sous
Xvfb (Linux) : trois onglets dont un en mode formaté, ● par onglet, 20 onglets dans une
fenêtre de 480 × 320 (barre défilante, onglet actif visible), menu « Récents » vide.
Non vérifiés dans l'application : le dialogue natif « Ouvrir » (non pilotable sous Xvfb),
donc « déjà ouvert » et l'ouverture d'un fichier récent (couverts par les tests Rust et TS).

## Ce que l'étape 1b a ajouté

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
