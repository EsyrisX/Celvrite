# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 de la phase 4 (4.8 à
4.11, P3), le 16/12/2026.

## État actuel

- Base : `origin/main` = `eef9b30` (étape 2 et ses cas de recette 4.19 à 4.32).
  Dernière étiquette : `phase-3-validated` (`f0ef7fb`).
- **Étape 2 de la phase 4 validée** le 16/12/2026 (revue, CI run 49746888733, recette
  Windows 4.19 à 4.32 et R.1 à R.6 OK).
- En cours : **étape 3** (4.12 thème, 4.13 mode concentration, 4.14 paramètres),
  dernière étape de la phase 4. Ne pas commencer la phase 5.

## Validation

| Niveau                                       | Statut                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 622 tests TS + 1 mesure ignorée, 58 tests Rust (dont lecture seule, exécutés hors root), clippy, fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | réussi (run 49746888733)                                                                                                      |
| Compilation (CI, 3 systèmes)                 | réussi (run 49746888733)                                                                                                      |
| Recette manuelle Windows                     | étape 2 : faite le 16/12/2026 (4.19 à 4.32 et R.1 à R.6 OK)                                                                   |

Vérifications locales en plus des tests (pas une recette) : application compilée sous
Xvfb (Linux) : Ctrl+Tab en boucle sur 3 onglets, Ctrl+W pose la question, Ctrl+H ouvre le
panneau avec « Remplacer par », recherche sans résultat signalée.

## Ce que l'étape 2 a ajouté

- 4.8 `ui/status-bar.ts`, `markdown/stats.ts`, `EditorAdapter.statsText/cursorPosition` ;
  Rust `mixedLineEndings` / `loneCr` (decode en un parcours) ; contrat IPC avec section
  « results ».
- 4.9 `editor/find.ts` (pur), `editor/raw-search.ts`, `ui/find-panel.ts`.
- 4.10 `editor/rich-search.ts` (greffon de décorations, `replaceRange`).
- 4.11 raccourcis dans `commands/shortcuts.ts`, `Workspace.cycle`, tableau des
  raccourcis dans `ARCHITECTURE.md`.
- P3 `tests/helpers/perf.ts` (médiane, échauffement, marge en CI).

## Points à vérifier en recette (suggestions pour la supervision)

- Barre d'état : fichier CRLF, fichier mixte (« mixte » puis « CRLF » ou « LF » après
  enregistrement), fichier avec CR isolés (avertissement puis disparition), BOM.
- Barre d'état sur un fichier de 1 Mo : la frappe reste fluide.
- Ctrl+F dans les deux modes ; regex `(\d+)` remplacée par `[$1]` ; « Tout remplacer »
  puis Ctrl+Z.
- Mode formaté : rechercher (sans remplacer), revenir en brut, enregistrer : fichier
  identique.
- Ctrl+W, Ctrl+Tab, Ctrl+Maj+Tab ; F5 et Ctrl+R toujours sans effet (R.1 à R.6).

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
CI=1 pnpm test                                    # tests de performance avec la marge de la CI
git fetch origin +refs/heads/revue:refs/remotes/origin/revue   # branche revue
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
(`target/debug/deps/marklite_lib-*`) avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : section « Onglets (phase 4) » et « Pièges connus » (identité de
  fichier jamais mémorisée, prêt de Milkdown, dialogues un à la fois).
- `ROADMAP.md` : phase 4, tâches 4.8 à 4.14 et limites de l'étape 1.
