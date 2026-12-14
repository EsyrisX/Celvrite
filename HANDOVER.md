# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de la phase 3, étape 2
(tâches 3.5 à 3.8), le 15/12/2026.

## État actuel

- Base : `origin/main` = `c07dd15`. Dernière étiquette : `phase-2-validated` (`5792510`).
- Phase en cours : **phase 3, étape 2 livrée** (3.5 à 3.8 et trois points mineurs), en
  attente de revue par la supervision, de la CI et de la recette Windows. La phase 4 n'est
  pas commencée (attendre la validation explicite de Jonathan).
- Commits de l'étape (sur `c07dd15`) : `docs: étape 1 de la phase 3 validée`,
  `feat(3.5-3.7)`, `feat(3.8)`, `fix(points mineurs)`, `fix(3.5-3.8)` (barre sur
  plusieurs lignes), `docs(phase 3, étape 2)`. 3.5, 3.6 et 3.7 modifient les mêmes
  fichiers (commandes des deux éditeurs, barre, textes) : un seul commit pour les trois.
- Livraison : `marklite-phase3-etape-2-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 462 tests TS + 1 mesure ignorée, 41 tests Rust (dont lecture seule, exécutés hors root), clippy, fmt, `check-bundle`                                                                         |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1 : réussi (run 49407654854) ; étape 2 : non exécuté (en attente d'envoi). Les tests Rust `#[cfg(windows)]` n'ont jamais tourné : seulement compilés (cible Windows, `cargo check` et `clippy`) |
| Compilation (CI, 3 systèmes)                 | étape 2 : non exécuté (en attente d'envoi) ; compilation Linux locale de l'application réussie                                                                                                        |
| Recette manuelle Windows                     | étape 1 : faite par Jonathan le 14/12/2026 (cas 3.1 à 3.13 OK) ; étape 2 : non faite                                                                                                                  |

Vérification locale en plus des tests : application compilée lancée sous Xvfb (Linux,
WebKitGTK) : Ctrl+B, Ctrl+K, refus de `javascript:` dans le dialogue, zoom à 130 %,
bascule en mode formaté. Ce n'est pas une recette.

## Ce que l'étape 2 a ajouté

- 3.5 : dialogues HTML accessibles (`src/ui/dialog.ts`), dialogues d'insertion
  (`src/ui/insert-dialogs.ts`), validation pure (`src/markdown/validate.ts` : URL,
  langage, taille de tableau), commande Rust `choose_image(docId)` + `paths.rs` +
  erreur `documentNotSaved`.
- 3.6 : tableau dans les deux modes ; lignes et colonnes en mode formaté
  (alignements conservés, en-tête / dernière ligne / dernière colonne protégées).
- 3.7 : formules en mode brut seulement (bouton masqué en formaté) ; Mermaid deux modes.
- 3.8 : Ctrl+B / I / K par `FormatToolbar.trigger` (même chemin que les boutons) ;
  zoom 50 % à 300 % (`src/ui/zoom.ts`), zoom natif de WebView2 coupé.
- Points mineurs : marqueur `-` des nouvelles listes (mode formaté) ; italique sur un
  « . » collé (fixture 11, non corrigé) ; `****` en mode brut (limite documentée).

## Points à vérifier en recette (suggestions pour la supervision)

- Dialogue « Choisir un fichier… » d'une image sous Windows : chemin relatif avec `/`,
  espaces en `%20`, image sur un autre lecteur (message `file:///`), document jamais
  enregistré (message).
- Un seul zoom : Ctrl+molette et Ctrl+plus / moins / 0 (AZERTY : Ctrl+à) ne doivent pas
  zoomer toute la fenêtre WebView2.
- Ctrl+I en mode brut : italique (et non plus la sélection du nœud parent).
- Barre d'outils dans une fenêtre étroite (passe sur deux lignes).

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
```

Les tests de lecture seule sont sautés en root : pour les exécuter localement, lancer le
binaire de test (`target/debug/deps/marklite_lib-*`) avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : « Contrat des commandes d'édition » et **« Pièges connus »**
  (URL et schémas, chemin d'image, tableau Milkdown, `\$`, zoom et `passive: false`...).
- `ROADMAP.md` : phase 3, limites connues, tableau des raccourcis par défaut des éditeurs.
- `tests/fixtures/README.md` : normalisations du mode formaté (dont la fixture 11).
