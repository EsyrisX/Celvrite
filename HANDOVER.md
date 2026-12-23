# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 3 de la 0.3.0 (l'export PMD
dans l'application), le 23/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.2.0 publiée** le 23/12/2026 (`main` = `edc9bbe`). Dépôt :
  `EsyrisX/Celvrite`. Rust 1.100.1 figé par `rust-toolchain.toml`.
- En cours : **0.3.0, export vers le format PMD existant** (spécification 0.1 en
  brouillon, commit `aad68c6` ; outil `pmd` commit `d2d8b89`), branche `feature/pmd`.
  Étapes 1, 2 et 2 bis validées (dernière : `6e26971`, CI run 51433467681).
- **Étape 3** livrée, en attente de revue et de recette :
  - `feat(R1)` : `ExportFormat::Pmd` (Rust), forme du contenu vérifiée avant le
    dialogue et avant l'écriture, nouveau kind `invalidExportContent` (Rust et TS) ;
  - `feat(R2)` : `src/export/pmd.ts` dans `formats.ts` (chargé à la demande), menu
    « Exporter en PMD 0.1 (brouillon)… », refus affichés avant tout dialogue
    (`ExportOutput` `refused`), indicateur d'attente (`onBusy`, `ExportMenu.setBusy`),
    `check-bundle` (écrivain et polices « à part ») ;
  - `docs(R3)` : CHANGELOG 0.3.0 « non publiée », README, ARCHITECTURE, ROADMAP ;
  - `docs(3)` : HANDOVER.
- **Étape 4 (ne pas commencer sans validation)** : version 0.3.0 (quatre fichiers),
  `.github/whats-new/0.3.0.md` avec l'avertissement « format en brouillon », date du
  CHANGELOG après la publication.
- Livraison : `celvrite-0.3.0-etape-3-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 364 tests TS + 1 mesure ignorée ; 146 tests Rust, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | étape 2 bis : réussi (run 51433467681) ; étape 3 : non exécuté                                                                                                  |
| Compilation (CI, 3 systèmes)                 | étape 2 bis : réussi ; étape 3 : non exécuté                                                                                                                    |
| Recette manuelle Windows                     | 0.2.0 : faite par EsyrisX le 23/12/2026 ; 0.3.0 : non faite                                                                                                     |

Paquet initial : 443 163 octets avant R2, 443 841 après (+678 : textes et
branchement du menu ; écrivain et polices à part).

## Non vérifié

- L'export PMD dans l'application compilée (dialogue natif, filtre, messages) : à la
  recette Windows.
- Étape 3 dans la CI.
- Question au projet PMD sur les caractères d'un identifiant (non posée).
- Rendu des fichiers PMD dans un autre lecteur que `pmd` (il n'en existe pas d'autre).

## Décisions en attente d'EsyrisX

- Grec ou cyrillique dans les polices (tailles mesurées dans
  `src/export/fonts/README.md`) ; trait d'union conditionnel (U+00AD) refusé.
- Garde-fou `pmd-parser` en Rust (validation complète à l'écriture) : reporté.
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
- `ROADMAP.md` : « 0.3.0 : export PMD » (décisions, étapes 1 à 3, limites).
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » (révisions suivies, mise à jour).
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
