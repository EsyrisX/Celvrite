# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape B (corrections
et méthode après la revue de la phase 2), le 14/12/2026.

## État actuel

- Dernier commit livré : `3222c82` (B8), plus le commit qui ajoute ce fichier (B4).
  Base : `origin/main` = `fbbe8cb` (phase 2). Livraison par `git bundle` (étapes A et B),
  pas encore envoyée sur GitHub par la supervision.
- Dernière étiquette validée : `phase-1-validated` (`3a09de4`).
- Phase en cours : **phase 2 en revue** (corrections A1 à A4 et méthode B1 à B8 faites).
  La phase 3 n'est pas commencée.

## Validation

| Niveau                                       | Statut                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 178 tests TS + 1 mesure ignorée, 33 tests Rust, clippy, fmt, chargement différé |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (en attente d'envoi)                                                         |
| Compilation (CI, 3 systèmes)                 | non exécuté (en attente d'envoi)                                                         |
| Recette manuelle Windows                     | non faite                                                                                |

## Tâche en cours et suivante

- En cours : aucune (étape B terminée, en attente de relecture).
- Suivante : après envoi du bundle sur `revue`, lire le run de CI (notamment le test du
  dossier en lecture seule sur Linux et macOS, et les tests sous Windows) ; puis recette
  Windows de Jonathan (`docs/RECETTE-WINDOWS.md`), étiquette `phase-2-validated`, et
  seulement ensuite la phase 3, tâche 3.1 (`ROADMAP.md`).

## Décisions en attente de Jonathan

- Phase 3 : glisser-déposer d'images en phase 3 ou en phase 5 ; image depuis un fichier
  (nouvelle commande Rust) dès la phase 3 ? (voir `ROADMAP.md`, phase 3).
- Validation du découpage de la phase 3 (tâches 3.1 à 3.8).
- Risque Windows non vérifié : fichier en lecture seule, temporaire `.marklite-tmp`
  possiblement non supprimé (recette 1.9 et 1.17 ; `ROADMAP.md`, limites de la phase 2).
  À corriger avant ou après la recette ?
- Recette : deux écarts de formulation avec l'application (cas 2.8 : le bouton s'appelle
  « Rester en mode brut » ; cas 2.13 : un document contenant du HTML déclenche d'abord
  l'avertissement « HTML brut » au passage en mode formaté).

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
pnpm tauri build                                  # binaires de release
UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts   # régénérer le corpus (relire le diff)
git bundle create marklite-etape-X-<hash>.bundle origin/main..main   # livraison
```

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md`, section **« Pièges connus »**.
- `ROADMAP.md` : avancement, limites connues, découpage de la phase 3.
