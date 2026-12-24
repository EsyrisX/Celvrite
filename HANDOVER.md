# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 4 de la 0.3.0 (préparation de la sortie), le
24/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.2.0 publiée** le 23/12/2026 (`main` = `edc9bbe`). Dépôt :
  `EsyrisX/Celvrite`. Rust 1.100.1 figé par `rust-toolchain.toml`.
- **0.3.0, export vers le format PMD existant** (spécification 0.1 en brouillon,
  commit `aad68c6` ; outil `pmd` commit `d2d8b89`) : **terminée** côté développement.
  Branche `version/0.3.0` (créée par la supervision à `fa75a09`). Étape 3 acceptée
  (`d0feeef`, CI run 51451789071, essai à blanc de `release.yml` run 51451580848) ;
  recette Windows de l'export PMD faite par EsyrisX le 24/12/2026 (cas 30.1 à 30.16).
- **Étape 4** livrée, en attente de revue :
  - `docs(S2)` : CHANGELOG 0.3.0 (toujours « non publiée ») et README relus ;
  - `chore(S1)` : version 0.3.0 dans les quatre fichiers ;
  - `docs(S3)` : `.github/whats-new/0.3.0.md`, tests des notes et du nom ;
  - `docs(S4)` : ROADMAP (0.3.0 terminée, 0.4.0, site) et HANDOVER.
  - Ordre S2, S1, S3, S4 : `chore(S1)` seul fait échouer `tests/release-notes.test.ts`
    (la version 0.3.0 exige ses notes) ; tout passe à partir de `docs(S3)`.
- **Reste pour la 0.3.0 (EsyrisX et supervision)** : étiquette annotée `v0.3.0` après
  la revue, recette sur le brouillon de release, publication, puis date du CHANGELOG.
- **Ensuite : 0.4.0, modifier les fichiers PMD** (décidée le 24/12/2026) : étude
  d'abord sur le modèle de `docs/PMD-ETUDE.md`, puis décisions, puis construction.
  Ne pas commencer sans validation.
- Livraison : `celvrite-0.3.0-etape-4-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 366 tests TS + 1 mesure ignorée ; 146 tests Rust, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | étape 3 : réussi (run 51451789071) ; étape 4 : non exécuté                                                                                                      |
| Compilation (CI, 3 systèmes)                 | étape 3 : réussi (run 51451789071 ; essai à blanc de `release.yml` : run 51451580848) ; étape 4 : non exécuté                                                   |
| Recette manuelle Windows                     | 0.3.0 (export PMD) : faite par EsyrisX le 24/12/2026 (cas 30.1 à 30.16) ; brouillon de release 0.3.0 : non faite                                                |

Paquet initial : 443 841 octets, inchangé depuis l'étape 3 (l'étape 4 ne touche pas
au code de l'application).

## Non vérifié

- Étape 4 dans la CI ; essai à blanc de `release.yml` avec la version 0.3.0.
- Liens des notes en `/blob/v0.3.0/` : valides seulement une fois l'étiquette posée.
- « One of the first editors to write this format » (notes) : plausible, non prouvé.
- Question au projet PMD sur les caractères d'un identifiant (non posée).

## Décisions en attente d'EsyrisX

- Grec ou cyrillique dans les polices (tailles mesurées dans
  `src/export/fonts/README.md`) ; trait d'union conditionnel (U+00AD) refusé.
- 0.4.0 : décisions après l'étude (dont : `.pmd` invalide refusé ou en lecture seule).
- SignPath : plus tard (`docs/SIGNPATH.md`). Site : partie 1 en ligne depuis le
  23/12/2026, partie 2 après la sortie de la 0.3.0.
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
- `ROADMAP.md` : « 0.3.0 : export PMD » (décisions, étapes 1 à 4, limites) et « 0.4.0 : modifier les fichiers PMD ».
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » (révisions suivies, mise à jour).
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
