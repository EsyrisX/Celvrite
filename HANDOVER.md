# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape C (fichiers en
lecture seule), le 14/12/2026.

## État actuel

- Derniers commits livrés : `d0741a6` (C1) et le commit qui contient ce fichier (C2).
  Base : `origin/revue` = `1d7012e` (étapes A et B relues, plus les corrections de la
  recette par la supervision). Livraison : `git bundle` `origin/revue..main`.
- `origin/main` = `fbbe8cb` (phase 2). La supervision fait avancer `main` après la
  validation de Jonathan.
- Dernière étiquette validée : `phase-1-validated` (`3a09de4`).
- Phase en cours : **phase 2 en revue** (corrections A1 à A4 et C1, méthode B1 à B8).
  La phase 3 n'est pas commencée.

## Validation

| Niveau                                       | Statut                                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 178 tests TS + 1 mesure ignorée, 34 tests Rust (dont les deux tests de lecture seule exécutés avec un utilisateur normal), clippy, fmt, chargement différé |
| Tests automatisés (CI Linux, Windows, macOS) | réussi jusqu'à l'étape B (run 49361430089) ; étape C : non exécuté (en attente d'envoi)                                                                             |
| Compilation (CI, 3 systèmes)                 | réussi jusqu'à l'étape B (run 49361430089) ; étape C : non exécuté (en attente d'envoi)                                                                             |
| Recette manuelle Windows                     | non faite                                                                                                                                                           |

## Tâche en cours et suivante

- En cours : aucune (étape C terminée, en attente de relecture).
- Suivante : après envoi du bundle sur `revue`, vérifier dans le journal de CI que
  `read_only_file_is_refused` s'exécute réellement sur les trois systèmes (étape dédiée
  du job de tests) ; puis recette Windows de Jonathan (`docs/RECETTE-WINDOWS.md`, cas 1.9
  et 1.17 en particulier), étiquette `phase-2-validated`, et seulement ensuite la
  phase 3, tâche 3.1 (`ROADMAP.md`).

## Décisions en attente de Jonathan

- Phase 3 : glisser-déposer d'images en phase 3 ou en phase 5 ; image depuis un fichier
  (nouvelle commande Rust) dès la phase 3 ? (voir `ROADMAP.md`, phase 3).
- Validation du découpage de la phase 3 (tâches 3.1 à 3.8).

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
pnpm tauri build                                  # binaires de release
UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts   # régénérer le corpus (relire le diff)
git bundle create marklite-etape-X-<hash>.bundle origin/revue..main   # livraison
```

Les tests de lecture seule sont sautés en root : pour les exécuter localement, lancer le
binaire de test avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md`, section **« Pièges connus »**.
- `ROADMAP.md` : avancement, limites connues, découpage de la phase 3.
