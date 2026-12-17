# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape G de la phase 4 (défaut
4.42), le 16/12/2026.

## État actuel

- Base : `origin/revue` = `06ee84d` (étape 3 et ses cas de recette 4.33 à 4.48).
  `origin/main` = `eef9b30`. Dernière étiquette : `phase-3-validated` (`f0ef7fb`).
- Étape 3 de la phase 4 : revue correcte (CI run 49790008770) ; recette Windows du
  16/12/2026 : 4.33 à 4.48 OK **sauf 4.42**.
- **Étape G livrée** (G1 journal, G2 correction de 4.42, G3 fixture et message
  périmé), en attente de revue, de CI et de recette. **Ne pas commencer la phase 5.**
- Commits : `feat(G1)`, `fix(G2, G3)` (G2 et G3 ensemble : le test de régression de
  G2 a besoin de la fixture alignée de G3), `docs(étape G)`.
- Livraison : `marklite-phase4-etape-G-<hash>.bundle` (`origin/revue..main`). Le
  développeur ne pousse jamais sur GitHub.

## Journal de diagnostic : où le trouver

- **Windows** : `%LOCALAPPDATA%\io.github.marklite\logs\marklite.log` (coller ce
  chemin dans la barre d'adresse de l'Explorateur). Jusqu'à 3 fichiers de 1 Mo
  (les plus anciens portent la date dans leur nom).
- Linux : `~/.local/share/io.github.marklite/logs/` ; macOS :
  `~/Library/Logs/io.github.marklite/`.
- Contenu : décisions seulement (modes, tailles, risques détectés, chemins), jamais
  le texte des documents. Pour 4.42, les lignes utiles sont `onglets.ouvrir`
  (`reuse`, `tabMode`), `onglets.ouvrir.déjà-ouvert`, `mode.prepareForContent`
  (`wantsRich`, `risks`, `tooLarge`, `decision`) et `mode.message.ouvert-en-brut`.

## Validation

| Niveau                                       | Statut                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : 733 tests TS + 1 mesure ignorée, 58 tests Rust (dont lecture seule, exécutés hors root), clippy (Linux et cible Windows), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (en attente d'envoi)                                                                                                                       |
| Compilation (CI, 3 systèmes)                 | non exécuté (en attente d'envoi) ; compilation Linux locale réussie                                                                                    |
| Recette manuelle Windows                     | étape G : 4.42 conforme avec des fichiers corrects (cause : fichiers de test abîmés, H1)                                                               |

## Défaut 4.42 : cause établie (H1)

Le journal de la recette l'a montré : **pas un défaut de MarkLite**, les fichiers de
test étaient faux. `front-matter.md` avait été échappé par le Bloc-notes (`\---`,
38 caractères, `risks=[]`) ; `gros.md` faisait 102 672 octets sur le disque mais 99 540
caractères une fois les CRLF convertis (`tooLarge=false`). Avec des fichiers créés par
PowerShell, tout est conforme. Le seuil se mesure sur le texte chargé (H2). La
correction G2 reste (course réelle, testée).

## Points à vérifier en recette (suggestions pour la supervision)

- 4.42 rejoué : relancer, ouvrir `front-matter.md` puis `gros.md` ; puis joindre le
  journal si le résultat est faux.
- Même chose en ouvrant le fichier le plus tôt possible après le lancement.
- Un fichier ordinaire ouvert juste après le lancement : mode formaté.
- Le message « Document ouvert en mode brut » disparaît en ouvrant un autre document
  et en changeant d'onglet ; un message d'erreur, lui, reste.
- Le fichier journal existe et ne contient aucun texte des documents.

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
