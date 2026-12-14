# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : début de la phase 3, étape 1,
le 14/12/2026.

## État actuel

- `origin/main` = `5792510`, étiquette `phase-2-validated` (phase 2 validée par
  Jonathan, recette Windows du 14/12/2026 : tout OK).
- Dernière étiquette validée : `phase-2-validated` (`5792510`).
- Phase en cours : **phase 3** (barre d'outils et raccourcis), **étape 1** = tâches 3.1
  à 3.4 (contrat de commandes, mode brut, mode formaté, barre d'outils). L'étape 2
  (3.5 à 3.8) ne commence qu'après la revue de l'étape 1.
- Livraison : commits locaux, `git bundle create marklite-phase3-etape-1-<hash>.bundle
origin/main..main`. Le développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi sur `5792510` : 203 tests TS + 1 mesure ignorée, 34 tests Rust, clippy, fmt |
| Tests automatisés (CI Linux, Windows, macOS) | réussi jusqu'à `5792510` ; phase 3 : non exécuté (en attente d'envoi)              |
| Compilation (CI, 3 systèmes)                 | réussi jusqu'à `5792510` ; phase 3 : non exécuté (en attente d'envoi)              |
| Recette manuelle Windows                     | phase 2 : faite par Jonathan le 14/12/2026, tout OK ; phase 3 : non faite          |

## Tâche en cours et suivante

- En cours : phase 3, étape 1, tâche 3.1 (contrat commun de commandes d'édition).
- Suivantes : 3.2 (mode brut), 3.3 (mode formaté), 3.4 (barre d'outils), puis bundle
  de l'étape 1 et arrêt pour la revue.

## Décisions de Jonathan (14/12/2026)

- Découpage de la phase 3 (3.1 à 3.8) validé.
- Image depuis un fichier dès la phase 3 (3.5) : commande Rust `choose_image(docId)`,
  cadrée dans `ROADMAP.md` (3.5).
- Glisser-déposer d'images : phase 5, avec l'affichage des images locales.

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée pour
  l'instant (Entrée = « Passer en mode formaté », Échap = rester en brut) ; dialogue
  maison éventuel plus tard (`ROADMAP.md`, limites de la phase 2).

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
- `ARCHITECTURE.md`, section **« Pièges connus »**.
- `ROADMAP.md` : phase 3, tâches 3.1 à 3.8 avec critères et dépendances.
