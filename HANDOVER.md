# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1 de la 0.4.0 (étude de la modification des
fichiers PMD), le 24/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.3.0 publiée** le 24/12/2026 (export PMD ; étiquette `v0.3.0` ;
  `main` = `a588d50`). Dépôt : `EsyrisX/Celvrite`. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.4.0, modifier les fichiers PMD** (ouvrir un `.pmd`, modifier le corps
  en mode brut, le reste intact octet pour octet), branche `feature/pmd-edit` créée à
  `a588d50`.
- **Étape 1** livrée, en attente de revue et des décisions d'EsyrisX :
  - `docs(T1)` : `docs/PMD-EDITION-ETUDE.md` (aucun code, aucune dépendance) ;
  - `docs(1)` : ROADMAP et HANDOVER.
- Constats clés de l'étude : découpe de l'enveloppe fiable (prototype jetable sur
  54 fichiers) ; `layout`, `comments` et `signature` ne supportent pas une
  modification du corps ; une ligne `%PMD:` dans le corps casse l'enveloppe, parfois
  sans erreur ; `missing-glyph` n'est vu qu'à la mise en page (`pmd-layout`, +1,47 Mo).
- **Étape 2 (ne pas commencer sans validation)** : d'après les réponses aux 11
  questions (section 10 de l'étude) ; proposition : Rust seul, `pmd-parser` épinglé,
  `pmd_file.rs`, fichiers de référence `tests/fixtures/pmd-edit/`, job CI.
- Livraison : `celvrite-0.4.0-etape-1-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 366 tests TS + 1 mesure ignorée ; 146 tests Rust, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | 0.4.0, étape 1 : non exécuté (seul un document change)                                                                                                          |
| Compilation (CI, 3 systèmes)                 | 0.4.0, étape 1 : non exécuté                                                                                                                                    |
| Recette manuelle Windows                     | 0.3.0 : faite par EsyrisX le 24/12/2026 (cas 30.1 à 30.16 et 31.1 à 31.10) ; 0.4.0 : non faite                                                                  |

Paquet initial : 443 841 octets, inchangé (aucun code modifié).

## Non vérifié

- Les 22 commits de `pmd-rs` après `d2d8b89` (dont `pmd-parser`).
- Des `.pmd` écrits par d'autres logiciels (aucun connu) ; `bad-cell` (lu, pas essayé) ;
  type MIME de PMD.
- Poids de `pmd-parser` et de `pmd-layout` dans Celvrite (mesurés sur un programme
  minimal).

## Décisions en attente d'EsyrisX

- **0.4.0** : les 11 questions de la section 10 de `docs/PMD-EDITION-ETUDE.md`.
- Date de la 0.3.0 dans le CHANGELOG (encore « non publiée »).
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
