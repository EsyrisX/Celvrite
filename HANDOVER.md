# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 3 de la phase 4 (4.12 à
4.14), le 16/12/2026.

## État actuel

- Base : `origin/main` = `eef9b30` (étape 2 validée). Dernière étiquette :
  `phase-3-validated` (`f0ef7fb`).
- **Phase 4 terminée** : étapes 1 et 2 validées ; **étape 3 livrée** (4.12 thème, 4.13
  mode concentration, 4.14 paramètres), en attente de revue, de CI et de recette.
  **Ne pas commencer la phase 5.**
- Commits de l'étape : `docs: étape 2 de la phase 4 validée`, `feat(4.12)`,
  `feat(4.13)`, `feat(4.14)`, `docs(phase 4, étape 3)`.
- Livraison : `marklite-phase4-etape-3-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : 723 tests TS + 1 mesure ignorée, 58 tests Rust (dont lecture seule, exécutés hors root), clippy (Linux et cible Windows), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (en attente d'envoi)                                                                                                                       |
| Compilation (CI, 3 systèmes)                 | non exécuté (en attente d'envoi) ; compilation Linux locale réussie                                                                                    |
| Recette manuelle Windows                     | étape 3 : non faite                                                                                                                                    |

Vérifications locales en plus des tests (pas une recette) : application compilée sous
Xvfb (Linux) : fenêtre affichée par le front en 0,5 s environ (et non par le filet de
3 s) ; panneau de paramètres ; thème sombre appliqué en direct, puis au redémarrage dès
la première image visible (fond sombre, pas d'éclair blanc) ; recherche en sombre ;
Ctrl+Maj+F avec le panneau de recherche ouvert ; Échap ; Ctrl+E en mode concentration.

## Ce que l'étape 3 a ajouté

- 4.12 `ui/theme.ts`, `theme-boot.ts`, `ui/native-window.ts` ; `visible: false` et
  filet Rust (`lib.rs`) ; 4 permissions (fond, thème, affichage) ;
  `tests/theme-contrast.test.ts`.
- 4.13 `ui/focus-mode.ts` (classe `is-focus`, `installEscapeHandler`), Ctrl+Maj+F.
- 4.14 `ui/settings-panel.ts`, `ui/appearance.ts`, `settings/index.ts` (police,
  taille, zoom ; `normalizeSettings`), `ui/dialog.ts` étendu (listes, `onChange`),
  `Zoom.set` et Ctrl+0 vers le zoom par défaut ; fixture d'onglets avec espion sur
  Milkdown (`onRichContent`).

## Points à vérifier en recette (suggestions pour la supervision)

- Démarrage en thème sombre choisi alors que Windows est en clair (et l'inverse) :
  aucun éclair blanc ou noir ; ouverture de fichiers (dialogue natif) en thème sombre.
- Barre de titre Windows : suit le choix (sombre / clair / système).
- Contraste à l'œil : texte secondaire, boutons désactivés, surlignages de recherche
  (courant et autres) dans les deux thèmes.
- Ctrl+Maj+F : entre et sort ; Échap avec un dialogue ouvert, puis avec la recherche
  ouverte, puis seul ; Ctrl+S, Ctrl+W, Ctrl+Tab, F5 en mode concentration ; ● dans le
  titre.
- Paramètres : chaque réglage appliqué à tous les onglets ; « Annuler » rétablit ;
  « Réinitialiser » ; redémarrage ; mode par défaut « formaté » puis gros fichier
  (> 100 Ko) et fichier avec front matter : restent en brut.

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
- `ROADMAP.md` : phase 4 (limites des étapes 1 à 3), puis phase 5.
