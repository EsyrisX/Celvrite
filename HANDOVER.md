# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape F de la phase 3
(corrections F1, F2), le 15/12/2026.

## État actuel

- Base : `origin/revue` = `6f3c934` (étape 2 de la phase 3 relue et recettée, plus les
  commits de recette de la supervision). `origin/main` = `c07dd15`. Dernière étiquette :
  `phase-2-validated` (`5792510`).
- Phase en cours : **phase 3, étape F livrée** (deux défauts trouvés pendant la recette
  de l'étape 2), en attente de revue, de CI et de recette. La phase 3 sera validable
  ensuite. La phase 4 n'est pas commencée (attendre la validation explicite de Jonathan).
- Commits de l'étape : `fix(F1)`, `fix(F2)`, `docs(F3)`.
- Livraison : `marklite-phase3-etape-F-<hash>.bundle` (`origin/revue..main`). Le
  développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 477 tests TS + 1 mesure ignorée, 41 tests Rust (dont lecture seule, exécutés hors root), clippy, fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | étape 2 : réussi (run 49421889001) ; étape F : non exécuté (en attente d'envoi)                                               |
| Compilation (CI, 3 systèmes)                 | étape 2 : réussi (run 49421889001) ; étape F : non exécuté (en attente d'envoi)                                               |
| Recette manuelle Windows                     | étape 2 : faite par Jonathan le 15/12/2026, cas 3.14 à 3.28 OK ; étape F : non faite                                          |

Vérification locale en plus des tests (pas une recette) : application compilée lancée
sous Xvfb (Linux, WebKitGTK) : Entrée ×3 en mode formaté puis retour en brut, une seule
ligne vide et aucun `<br />` ; Maj+Entrée dans un titre sans effet.

## Ce que l'étape F a changé

- **F1** : `remarkPreserveEmptyLinePlugin` retiré du preset CommonMark
  (`src/editor/rich.ts`) ; `src/editor/empty-lines.ts` : `dropEmptyParagraphs` (avant la
  sérialisation) et `dropEmptyLines` (à l'analyse, lignes `<br />` seules). Fixture 12 et
  ligne du tableau des normalisations. Tests : `tests/empty-lines-dom.test.ts`.
- **F2** : Maj+Entrée ignoré dans les titres et cellules de tableau (`hardBreakForbidden`,
  écouteur en phase de capture dans `rich.ts`).

## Points à vérifier en recette (suggestions pour la supervision)

- Mode formaté : Entrée ×2 et ×3 entre deux paragraphes, puis Ctrl+E : une seule ligne
  vide, aucun `<br />`, aucun avertissement « HTML brut » en revenant en mode formaté.
- Fichier contenant déjà des lignes `<br />` : bascule sans édition puis enregistrement,
  fichier identique ; après une édition, les lignes disparaissent.
- Maj+Entrée dans un titre et dans une cellule : rien ne se passe ; dans un paragraphe :
  saut de ligne.

## Observation hors périmètre (non corrigée)

En revenant du mode brut avec le curseur juste après un « . » final, le curseur du mode
formaté se place avant le point : l'ancre du curseur (D1, E1) ne compte que les lettres
et chiffres. À décider par la supervision (correction ou limite documentée).

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée pour
  l'instant ; dialogue maison éventuel plus tard.
- Édition d'un lien existant (dialogue prérempli) : non demandée, notée en limite.

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo check --target x86_64-pc-windows-msvc --tests   # compile les tests #[cfg(windows)]
pnpm tauri build                                  # binaires de release
UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts   # régénérer le corpus (relire le diff)
git fetch origin +refs/heads/revue:refs/remotes/origin/revue   # la branche revue n'est pas dans le refspec par défaut du clone
```

Les tests de lecture seule sont sautés en root : pour les exécuter localement, lancer le
binaire de test (`target/debug/deps/marklite_lib-*`) avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : « Pièges connus », dont les deux nouveaux (paragraphes vides de
  Milkdown, Maj+Entrée) : le sérialiseur de Milkdown n'exécute pas les transformations
  remark.
- `ROADMAP.md` : phase 3, corrections F1 et F2, limites connues.
- `tests/fixtures/README.md` : normalisations du mode formaté (fixtures 11 et 12).
