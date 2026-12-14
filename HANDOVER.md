# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape E (curseur en fin
d'élément, bouton par défaut de l'avertissement), le 14/12/2026.

## État actuel

- Derniers commits livrés : `ae6e46e` (E1), `540b9bb` (E2) et le commit qui contient ce
  fichier (E3). Base : `origin/revue` = `5d5e28d` (étapes A à D relues). Livraison :
  `git bundle` `origin/revue..main`. Le développeur ne pousse jamais sur GitHub.
- `origin/main` = `fbbe8cb` (phase 2). La supervision fait avancer `main` après la
  validation de Jonathan.
- Dernière étiquette validée : `phase-1-validated` (`3a09de4`).
- Phase en cours : **phase 2 en revue**. La phase 3 n'est pas commencée.

## Recette de la phase 2

Faite par Jonathan le 14/12/2026 sous Windows 11 Pro 26H2 (build 26300) : tout OK sauf
2.11 (curseur à l'intérieur des blocs), corrigé en D1 puis E1, à revérifier ; 2.14 :
15,4 Mo (processus principal seul). Le défaut du collage de Markdown en mode formaté
(D2) a été trouvé dans le code par la supervision, pas par la recette.

## Validation

| Niveau                                       | Statut                                                                                             |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 203 tests TS + 1 mesure ignorée, 34 tests Rust, clippy, fmt, chargement différé           |
| Tests automatisés (CI Linux, Windows, macOS) | réussi jusqu'à l'étape D (run 49396752123) ; étape E : non exécuté (en attente d'envoi)            |
| Compilation (CI, 3 systèmes)                 | réussi jusqu'à l'étape D (run 49396752123) ; étape E : non exécuté (en attente d'envoi)            |
| Recette manuelle Windows                     | phase 2 : faite par Jonathan le 14/12/2026, tout OK sauf 2.11, corrigé en D1 puis E1, à revérifier |

## Tâche en cours et suivante

- En cours : aucune (étape E terminée, en attente de relecture).
- Suivante : après envoi du bundle sur `revue` et CI verte, nouvelle recette du cas
  2.11 (curseur en début, milieu et fin d'élément) ; puis étiquette
  `phase-2-validated`, et seulement ensuite la phase 3, tâche 3.1 (`ROADMAP.md`).

## Décisions en attente de Jonathan

- Phase 3 : glisser-déposer d'images en phase 3 ou en phase 5 ; image depuis un fichier
  (nouvelle commande Rust) dès la phase 3 ? (voir `ROADMAP.md`, phase 3).
- Validation du découpage de la phase 3 (tâches 3.1 à 3.8).
- Bouton par défaut de l'avertissement avant le mode formaté (E2) : accepter la limite
  (Entrée = « Passer en mode formaté », Échap = rester en brut), ou prévoir un dialogue
  maison plus tard (`ROADMAP.md`, limites de la phase 2).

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
