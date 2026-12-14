# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de la phase 3, étape 1
(tâches 3.1 à 3.4), le 14/12/2026.

## État actuel

- Base : `origin/main` = `5792510`, étiquette `phase-2-validated`.
- Commits de l'étape 1 (locaux, livrés par `git bundle create
marklite-phase3-etape-1-<hash>.bundle origin/main..main`) : `7822af2` (docs, phase 2
  validée et décisions), `15f193f` (3.1), `dada40f` (3.2), `10bc65f` (3.3), `33c0bb8`
  (3.4) et le commit qui contient ce fichier (documents de fin d'étape). Le développeur
  ne pousse jamais sur GitHub.
- Phase en cours : **phase 3**, étape 1 livrée (contrat de commandes, mode brut, mode
  formaté, barre d'outils), en attente de revue. L'étape 2 (3.5 à 3.8) ne commence
  qu'après validation.

## Validation

| Niveau                                       | Statut                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 334 tests TS + 1 mesure ignorée, 34 tests Rust, clippy, fmt, chargement différé |
| Tests automatisés (CI Linux, Windows, macOS) | réussi jusqu'à `5792510` ; étape 1 de la phase 3 : non exécuté (en attente d'envoi)      |
| Compilation (CI, 3 systèmes)                 | réussi jusqu'à `5792510` ; étape 1 de la phase 3 : non exécuté (en attente d'envoi)      |
| Recette manuelle Windows                     | phase 2 : faite par Jonathan le 14/12/2026, tout OK ; phase 3 : non faite                |

Vérification complémentaire (pas un niveau de validation) : barre affichée et essayée
dans l'application compilée sous Linux (WebKitGTK) : gras retiré au clic en mode
formaté, menu des titres.

## Tâche en cours et suivante

- En cours : aucune (étape 1 terminée, en attente de revue).
- Suivante, après validation : étape 2 de la phase 3, tâches 3.5 (lien, image par URL
  et par fichier avec la commande Rust `choose_image`, bloc de code avec langage), 3.6
  (tableau), 3.7 (formule, diagramme), 3.8 (raccourcis, zoom). Voir `ROADMAP.md`.

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée pour
  l'instant ; dialogue maison éventuel plus tard.
- Recette Windows : `docs/RECETTE-WINDOWS.md` n'a pas encore de cas pour la phase 3
  (rédigés par la supervision).

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
pnpm tauri build                                  # binaires de release
UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts   # régénérer le corpus (relire le diff)
git bundle create marklite-phase3-etape-1-<hash>.bundle origin/main..main   # livraison
```

Les tests de lecture seule sont sautés en root : pour les exécuter localement, lancer le
binaire de test avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : « Contrat des commandes d'édition » et **« Pièges connus »**
  (historique des commandes, `toggleMark` sans sélection, état actif local...).
- `ROADMAP.md` : phase 3, tâches 3.5 à 3.8, limites connues de l'étape 1.
