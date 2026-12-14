# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape D (défauts de la
recette Windows de la phase 2), le 14/12/2026.

## État actuel

- Derniers commits livrés : `a65928c` (D1), `f5d4990` (D2) et le commit qui contient ce
  fichier (documents de suivi). Base : `origin/revue` = `98d0db4` (étapes A à C relues,
  plus les corrections de la recette par la supervision). Livraison : `git bundle`
  `origin/revue..main`.
- `origin/main` = `fbbe8cb` (phase 2). La supervision fait avancer `main` après la
  validation de Jonathan.
- Dernière étiquette validée : `phase-1-validated` (`3a09de4`).
- Phase en cours : **phase 2 en revue**. Recette Windows faite par Jonathan : 2 défauts
  (curseur dans les blocs, recette 2.11 ; collage de Markdown en mode formaté), corrigés
  en D1 et D2, à revérifier. La phase 3 n'est pas commencée.

## Validation

| Niveau                                       | Statut                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 198 tests TS + 1 mesure ignorée, 34 tests Rust, clippy, fmt, chargement différé      |
| Tests automatisés (CI Linux, Windows, macOS) | réussi jusqu'à l'étape C (run 49365563333) ; étape D : non exécuté (en attente d'envoi)       |
| Compilation (CI, 3 systèmes)                 | réussi jusqu'à l'étape C (run 49365563333) ; étape D : non exécuté (en attente d'envoi)       |
| Recette manuelle Windows                     | phase 2 : faite par Jonathan (date à compléter), 2 défauts corrigés en D1 et D2, à revérifier |

## Tâche en cours et suivante

- En cours : aucune (étape D terminée, en attente de relecture).
- Suivante : après envoi du bundle sur `revue` et CI verte, nouvelle recette Windows des
  cas 2.11 (curseur) et du collage en mode formaté ; puis étiquette `phase-2-validated`,
  et seulement ensuite la phase 3, tâche 3.1 (`ROADMAP.md`).

## Décisions en attente de Jonathan

- Phase 3 : glisser-déposer d'images en phase 3 ou en phase 5 ; image depuis un fichier
  (nouvelle commande Rust) dès la phase 3 ? (voir `ROADMAP.md`, phase 3).
- Validation du découpage de la phase 3 (tâches 3.1 à 3.8).
- Date de la recette de la phase 2, à reporter dans `ROADMAP.md` (section « Recette
  manuelle »).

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
- `ARCHITECTURE.md`, section **« Pièges connus »** (dont l'ancre du curseur et le
  collage en mode formaté).
- `ROADMAP.md` : avancement, limites connues, découpage de la phase 3.
