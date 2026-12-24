# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 de la 0.4.0 (le cœur en Rust), le 24/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.3.0 publiée** le 24/12/2026 (export PMD ; étiquette `v0.3.0` ;
  `main` = `a588d50`). Dépôt : `EsyrisX/Celvrite`. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.4.0, ouvrir, voir et modifier les fichiers PMD**, branche
  `feature/pmd-edit`. Étape 1 (étude) acceptée (`2193e63`, CI run 51549909263).
  **Décisions d'EsyrisX du 24/12/2026** (12, dont l'aperçu page par page en SVG) dans
  `ROADMAP.md`, « 0.4.0 ».
- **Étape 2** livrée (rien de visible dans l'application), en attente de revue :
  - `chore(C1)` : `pmd-parser` et `pmd-layout` en git épinglé à `d2d8b89`, notices ;
  - `feat(C2)` : `src-tauri/src/pmd_file.rs` (découpe, ouverture, vérification,
    `layout` réenregistrée, aperçu SVG), appelé seulement par les tests ;
  - `test(C3)` : sécurité de l'aperçu (SVG piégés, `<img>` seulement, vérifié dans
    Chrome) ;
  - `test(C4)` : `tests/fixtures/pmd-edit/`, tests Rust, aperçu identique à `pmd svg` ;
  - `ci(C5)` : tests de `pmd_file.rs` en CI, comparaison avec `pmd`, `--locked` ;
  - `docs(C6)` : CHANGELOG (0.3.0 datée, 0.4.0 ouverte, test), ROADMAP, ARCHITECTURE,
    étude ;
  - `docs(2)` : HANDOVER.
- **Étape 3 (ne pas commencer sans validation)** : ouvrir et voir (aperçu en `<img>`,
  pages envoyées une par une, mode brut en lecture seule, association `.pmd`, récents,
  dépôt, bandeau, badge).
- Livraison : `celvrite-0.4.0-etape-2-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 387 tests TS + 1 mesure ignorée ; 164 tests Rust + 1 mesure ignorée, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | 0.4.0, étape 1 : réussi (run 51549909263) ; étape 2 : non exécuté                                                                                                                  |
| Compilation (CI, 3 systèmes)                 | 0.4.0, étape 2 : non exécuté                                                                                                                                                       |
| Recette manuelle Windows                     | 0.3.0 : faite par EsyrisX le 24/12/2026 (cas 30.1 à 30.16 et 31.1 à 31.10) ; 0.4.0 : non faite                                                                                     |

Mesures (Linux, release) : binaire 6 527 712 octets avant, 8 007 520 avec le code PMD
appelé (+1 479 808) ; compilation des 10 crates ajoutées : 52 s cumulées (2 cœurs) ;
aperçu : `demo.pmd` 6 ms, 103 pages 145 ms et 20 Mo de SVG, mémoire maximale 52,4 Mio.
Paquet initial du front : 443 841 octets, inchangé.

## Non vérifié

- Étape 2 dans la CI (temps de compilation réel ajouté, cache des dépendances git,
  `fetch-depth: 0`) ; `release.yml` avec `--locked` non essayé à blanc.
- Sécurité de l'aperçu dans WebKitGTK et WKWebView (vérifiée dans Chrome seulement).
- Les 22 commits de `pmd-rs` après `d2d8b89`.

## Décisions en attente d'EsyrisX

- **Fichier sans police** (`minimal.pmd` de la spécification) : valide pour
  `pmd check`, mais sans mise en page (`no-font`) ; avec la décision 5, il s'ouvre avec
  cette erreur, sans aperçu, et ne s'enregistre pas en PMD. À confirmer ou assouplir.
- Grec ou cyrillique dans les polices de l'export (tailles mesurées dans
  `src/export/fonts/README.md`) ; trait d'union conditionnel (U+00AD) refusé.
- SignPath : plus tard (`docs/SIGNPATH.md`). Site : partie 1 en ligne depuis le
  23/12/2026, partie 2 après la sortie de la 0.3.0 (sortie faite).
- Avant le 23/03/2027 : job Linux de `release.yml` sur `ubuntu-24.04` ou base 22.04
  en conteneur.
- Toujours ouvertes : différer le langage du mode brut ; second dictionnaire à la
  demande ; captures Windows ; textes en français dans les installateurs ; termes
  « Source mode » et « Formatted mode » ; phrase de `CLAUDE.md` sur `src/i18n/fr.ts` ;
  HTML brut à l'export ; PDF sous Linux et macOS ; K3 ; « Décider plus tard » ; E2
  (phase 2) ; édition d'un lien existant ; curseur avant un « . » final.

## Commandes essentielles

Rust : la version de `rust-toolchain.toml` (1.100.1) est choisie automatiquement par
rustup, à la racine comme dans `src-tauri`.

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, check-bundle (450 Ko)
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
actionlint                                        # workflows (avec shellcheck)
pnpm tauri icon assets/brand/icon-1024.png        # icônes PNG, puis copier icon.ico et icon.icns du pack
node scripts/check-brand-name.mjs [--warn]        # images sans l'ancien nom
node scripts/release-notes.mjs 0.3.0              # notes (modèle + .github/whats-new/<version>.md)
node scripts/check-tag-identity.mjs <type> <nom> <adresse> [<étiquette>]  # P3 (release.yml)
node scripts/pmd-edit-fixtures.mjs                # C4 (0.4.0) : fichiers fabriqués de tests/fixtures/pmd-edit/
PMD_BIN=/chemin/pmd cargo test --locked pmd_file  # aperçu comparé à pmd svg (dans src-tauri)
node scripts/subset-pmd-fonts.mjs <dossier des originaux>   # P1 (0.3.0) : polices PMD
PMD_REQUIRED=1 PMD_BIN=<pmd> pnpm exec vitest run tests/pmd-references.test.ts  # références + pmd
PMD_UPDATE=1 pnpm exec vitest run tests/pmd-references.test.ts  # regénérer les références
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
`celvrite_lib` avec un utilisateur normal. L'instance unique sous Linux demande un bus
D-Bus de session (`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, règles Git.
- `ARCHITECTURE.md` : « 0.2.0 : Celvrite » (renommage, migration, images, notes de
  version, scripts lancés par la CI) et « Pièges connus ».
- `ROADMAP.md` : « 0.3.0 : export PMD » (décisions, étapes 1 à 4, limites) et « 0.4.0 : modifier les fichiers PMD » (étape 1).
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » (révisions suivies, mise à jour).
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/PMD-EDITION-ETUDE.md` : étude de la modification des fichiers PMD (0.4.0),
  questions pour EsyrisX (section 10).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
