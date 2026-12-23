# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 de la 0.3.0 (moteur
d'export PMD), le 23/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.2.0 publiée** le 23/12/2026 (`main` = `edc9bbe`). Dépôt :
  `EsyrisX/Celvrite`. Rust 1.100.1 figé par `rust-toolchain.toml`.
- En cours : **0.3.0, export vers le format PMD existant** (spécification 0.1 en
  brouillon), branche `feature/pmd`. Étape 1 validée par la revue (`9ca4c82`, CI
  run 51373698333). Décisions d'EsyrisX sur les 9 questions de l'étude : ROADMAP,
  « Décisions d'EsyrisX sur l'étude ».
- **Étape 2** livrée, en attente de revue (**rien de visible dans l'application**) :
  - `feat(P1)` : polices `src/export/fonts/` (Noto Serif ×4, Noto Sans Mono, 2.015,
    sous-ensembles versionnés, `charset.txt`, `SHA256SUMS`, OFL), script
    `scripts/subset-pmd-fonts.mjs` (subset-font 2.10.0 en dépendance de
    développement), `src/export/sfnt.ts`, `src/export/pmd-fonts.ts` ;
  - `feat(P2)` : `src/export/pmd-writer.ts` (`pmdLosses`, `producePmd`, refus des
    caractères sans glyphe), `src/export/markdown.ts`, 7 nouvelles pertes (fr, en) ;
  - `test(P3)` : `tests/fixtures/pmd/` (références et document piégé), tests de
    l'écrivain, validation `pmd check` + `pmd pdf` (`PMD_REQUIRED=1`) ;
  - `ci(P4)` : job CI `pmd` ; `ARCHITECTURE.md`, « Format PMD (0.3.0) » ;
  - `fix(P5)` : commandes de réparation des étiquettes valables dans PowerShell 5.1 ;
    site (partie 1 lancée) dans la ROADMAP ;
  - `docs(2)` : ROADMAP, HANDOVER.
- **Étape 3 (ne pas commencer sans validation)** : `formats.ts` (chargement à la
  demande), `ExportFormatId` et format Rust `pmd` (variante `Pmd` d'`export.rs`,
  contrat IPC), message du refus (`missingGlyphsMessage`), libellé « PMD 0.1
  (brouillon) », CHANGELOG (citer le texte changé de `relativeLink`), recette.
- Livraison : `celvrite-0.3.0-etape-2-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 327 tests TS + 19 sautés (validation `pmd` sans l'outil, 1 mesure) ; avec `pmd` et `PMD_REQUIRED=1` : 109 tests PMD réussis ; 143 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1 : réussi (run 51373698333) ; étape 2 : non exécuté                                                                                                                                                                 |
| Compilation (CI, 3 systèmes)                 | étape 1 : réussi ; étape 2 : non exécuté                                                                                                                                                                                   |
| Recette manuelle Windows                     | 0.2.0 : faite par EsyrisX le 23/12/2026 ; 0.3.0 : non faite (étape 3)                                                                                                                                                      |

## Non vérifié

- Job CI `pmd` (installation de l'outil, cache, `PMD_REQUIRED=1`) : jamais exécuté sur
  GitHub.
- Rendu des fichiers PMD dans un autre lecteur que `pmd` (il n'en existe pas d'autre).
- Étape P3 de `release.yml` (identité des étiquettes) sur une vraie étiquette.

## Décisions en attente d'EsyrisX

- Grec ou cyrillique dans les polices (tailles mesurées dans
  `src/export/fonts/README.md`) ; trait d'union conditionnel (U+00AD) refusé.
- SignPath : plus tard (`docs/SIGNPATH.md`). Site : partie 1 lancée, la suite après la
  0.3.0.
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
node scripts/release-notes.mjs 0.2.0              # notes (modèle + .github/whats-new/<version>.md)
node scripts/check-tag-identity.mjs <type> <nom> <adresse> [<étiquette>]  # P3 (release.yml)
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
- `ROADMAP.md` : « 0.3.0 : export PMD » (décisions, étapes 1 et 2, limites).
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » (révisions suivies, mise à jour).
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
