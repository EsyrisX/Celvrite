# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.5.0, étape 1 (étude), le 28/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.4.2 publiée** (étiquette `v0.4.2`, `9e0ff43`). Dépôt :
  `EsyrisX/Celvrite`. Historique réécrit le 28/12/2026 (anonymat) : tout clone
  antérieur est périmé. Rust 1.100.1 figé par `rust-toolchain.toml`.
- En cours : **0.5.0, export PDF sur les trois systèmes** par `pmd-layout`, branche
  `version/0.5.0` créée par la supervision à `9e0ff43`.
- **Étape 1 (étude, sans code) livrée, en attente de revue et des décisions
  d'EsyrisX** : `docs(E1)`, [`docs/PDF-TROIS-SYSTEMES-ETUDE.md`](docs/PDF-TROIS-SYSTEMES-ETUDE.md).
  Aucun code de production ; essais hors du dépôt (scripts et sorties dans
  `build-report/etude/`, ignoré par Git ; lancés depuis `tests/etude/`, exclu par
  `.git/info/exclude`). Constats :
  chemin Markdown → PMD → PDF déjà fonctionnel (18 documents, 68 pages en 53 à 57 ms
  par `pmd-layout`, aucune dépendance nouvelle) ; pertes face à l'impression sous
  Windows (couleurs du code, formules, diagrammes, certains formats d'images, notes,
  caractères hors polices refusés) ; **trou de la 0.3.0** : SVG avec texte accepté
  par l'export PMD mais refusé par `pmd pdf`.
- Livraison : `celvrite-0.5.0-etape-1-<hash>.bundle`, plage
  `origin/version/0.5.0..main`. Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1`, 1 473 tests TS + 1 ignoré (document seul ajouté, aucun code touché) |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.0 : non exécuté                                                                                                       |
| Compilation (CI, 3 systèmes)                 | 0.5.0 : non exécuté                                                                                                       |
| Recette manuelle Windows                     | 0.4.2 : faite par EsyrisX ; 0.5.0 : sans objet à l'étape 1                                                                |

## Non vérifié

- Impression actuelle sous Windows (WebView2) : comparée avec Chrome 158 sans
  interface sous Linux, même moteur.
- Temps de l'écrivain dans la WebView (mesuré sous Node et jsdom).
- Images PNG de formules et de diagrammes produites dans la WebView (décision 7).
- Sécurité de l'aperçu dans WebKitGTK et WKWebView ; N4 (conteneur `ubuntu:22.04`) :
  essai à blanc de la supervision.

## Décisions en attente d'EsyrisX

- **Nom complété déjà pris** : refus clair choisi (pas de second dialogue). Une
  question « Remplacer ? » reste possible si EsyrisX la préfère.
- **Notes de version** : emplacement de la proposition (`docs/`, copie testée de
  `.github/whats-new/0.4.0.md`) à confirmer.
- **Phrases des refus** : 16 codes de l'outil ont leur phrase ; les autres montrent le
  code et le message anglais de l'outil.
- **Fichier sans police** (`minimal.pmd`) : s'ouvre en mode brut avec l'erreur
  `no-font`, sans aperçu ni export PDF, et ne s'enregistre pas en PMD. À confirmer.
- **0.5.0 : les 10 décisions du chapitre 7 de `docs/PDF-TROIS-SYSTEMES-ETUDE.md`**
  (ancien et nouveau export PDF, question des pertes, caractère manquant, page,
  notes, SVG non dessinables, formules et diagrammes en image, version de `pmd-rs`,
  autres candidats, polices grecques et cyrilliques).
- Trait d'union conditionnel (U+00AD) refusé par l'export PMD.
- SignPath : plus tard (`docs/SIGNPATH.md`).
- Toujours ouvertes : différer le langage du mode brut ; captures Windows ; textes en
  français dans les installateurs ; termes « Source mode » et « Formatted mode » ;
  phrase de `CLAUDE.md` sur `src/i18n/fr.ts` (il y a aussi `en.ts`) ; HTML brut à
  l'export ; PDF sous Linux et macOS ; K3 ; « Décider plus tard » ; E2 (phase 2) ;
  édition d'un lien existant ; curseur avant un « . » final.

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
node scripts/check-pinned-actions.mjs             # N2 (0.4.2) : actions épinglées (aussi dans pnpm check)
pnpm tauri icon assets/brand/icon-1024.png        # icônes PNG, puis copier icon.ico et icon.icns du pack
node scripts/check-brand-name.mjs [--warn]        # images sans l'ancien nom
node scripts/release-notes.mjs 0.4.2              # notes (modèle + .github/whats-new/<version>.md)
node scripts/check-tag-identity.mjs <type> <nom> <adresse> [<étiquette>]  # P3 (release.yml)
node scripts/pmd-edit-fixtures.mjs                # C4 (0.4.0) : fichiers fabriqués de tests/fixtures/pmd-edit/
PMD_BIN=/chemin/pmd cargo test --locked pmd_file  # aperçu comparé à pmd svg (dans src-tauri)
PMD_BIN=/chemin/pmd cargo test --locked pmd_save_tests  # E4 : fichiers écrits, pmd check et pmd pdf
cargo build --release --locked && objdump -T target/release/celvrite | grep GLIBC_2.3  # G1 (dans src-tauri)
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
- `ROADMAP.md` : « 0.4.0 : modifier les fichiers PMD » (décisions, étapes 1 à 5,
  commandes d'un PMD ouvert, limites, ce qui reste pour la 0.5.0).
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » et « Modification des fichiers PMD
  (0.4.0) » (`pmd_file.rs`, sécurité de l'aperçu, flux des commandes, enregistrer un
  PMD, défense en profondeur, compatibilité glibc 2.34, exports d'un PMD ouvert) ;
  « Dictionnaires à la demande ».
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/PMD-EDITION-ETUDE.md` : étude de la modification des fichiers PMD (0.4.0),
  questions pour EsyrisX (section 10).
- `docs/PDF-TROIS-SYSTEMES-ETUDE.md` : étude de l'export PDF par `pmd-layout`
  (0.5.0), décisions pour EsyrisX (chapitre 7).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
