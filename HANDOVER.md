# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : début de la phase 3, étape 2 (tâches 3.5 à 3.8), le 14/12/2026.

## État actuel

- Base : `origin/main` = `c07dd15` (étape 1 de la phase 3 validée, plus deux commits de
  la supervision sur la recette). Dernière étiquette : `phase-2-validated` (`5792510`).
- Phase en cours : **phase 3, étape 2** (tâches 3.5 à 3.8 : lien, image, bloc de code
  avec langage ; tableau ; formule et diagramme ; raccourcis et zoom), plus trois points
  mineurs de la revue de l'étape 1.
- Livraison : commits locaux, `git bundle create marklite-phase3-etape-2-<hash>.bundle
origin/main..main`. Le développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi sur `c07dd15` : 334 tests TS + 1 mesure ignorée, 34 tests Rust, clippy, fmt           |
| Tests automatisés (CI Linux, Windows, macOS) | réussi jusqu'à l'étape 1 de la phase 3 (run 49407654854) ; étape 2 : non exécuté             |
| Compilation (CI, 3 systèmes)                 | réussi jusqu'à l'étape 1 de la phase 3 (run 49407654854) ; étape 2 : non exécuté             |
| Recette manuelle Windows                     | phase 3, étape 1 : faite par Jonathan le 14/12/2026, cas 3.1 à 3.13 OK ; étape 2 : non faite |

## Tâche en cours et suivante

- En cours : 3.5 (lien, image par URL et par fichier avec `choose_image`, bloc de code
  avec langage).
- Suivantes : 3.6, 3.7, 3.8, points mineurs, documents de fin de phase, bundle.

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée pour
  l'instant ; dialogue maison éventuel plus tard.

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
pnpm tauri build                                  # binaires de release
UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts   # régénérer le corpus (relire le diff)
git bundle create marklite-phase3-etape-2-<hash>.bundle origin/main..main   # livraison
```

Les tests de lecture seule sont sautés en root : pour les exécuter localement, lancer le
binaire de test avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : « Contrat des commandes d'édition » et **« Pièges connus »**
  (historique des commandes, `toggleMark` sans sélection, état actif local...).
- `ROADMAP.md` : phase 3, tâches 3.5 à 3.8, limites connues de l'étape 1.
