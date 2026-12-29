# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.5.0, étape 4 (version,
documents, préparation de la sortie), le 29/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.4.2 publiée** (étiquette `v0.4.2`, `9e0ff43`). Dépôt :
  `EsyrisX/Celvrite`. Historique réécrit le 28/12/2026 (anonymat) : tout clone
  antérieur est périmé. Rust 1.100.1 figé par `rust-toolchain.toml`.
- **0.5.0 terminée sauf la sortie** : export PDF sur les trois systèmes par
  `pmd-layout`, branche `version/0.5.0`. Étapes 1 à 3 acceptées ; recette Windows
  51.1 à 51.14 faite par EsyrisX le 29/12/2026 (base de l'étape 4 : `690ab3f`).
  Décisions D1 à D11 : `ROADMAP.md`.
- **Étape 4 livrée, en attente de revue** :
  - `chore(V1)` : version 0.5.0 (`package.json`, `Cargo.toml`, `Cargo.lock`,
    `tauri.conf.json`). Entre V1 et V3, `tests/release-notes.test.ts` échoue (il
    exige `.github/whats-new/0.5.0.md`, ajouté par V3) ; tout passe à la fin.
  - `docs(V2)` : entrée 0.5.0 du CHANGELOG, complète, « non publiée ».
  - `docs(V3)` : notes proposées, `.github/whats-new/0.5.0.md` et
    `docs/NOTES-VERSION-0.5.0.md` (copie testée). **À relire par EsyrisX.**
  - `docs(V4)` : README (export PDF, limites connues, polices).
  - `ci(V5)` : `release.yml`, conteneur Linux : `rustup-init` 1.29.4 pour
    `x86_64-unknown-linux-gnu`, SHA-256
    `dd881cd289f588cae10e098b675fe77e2dc66cba7246a2ef2381f33a0f363c13` (publié par
    static.rust-lang.org, vérifié sur le binaire téléchargé le 29/12/2026), contrôlé
    par `sha256sum --check` avant exécution.
  - `feat(S1)` (complément, demande d'EsyrisX) : style du PDF et de l'export PMD :
    tableaux quadrillés (T1, étape 4 ter), en-tête grisé, une ligne sur deux grisée (PDF
    seulement, classe `{.alt}`), blocs de code grisés, filet à gauche des citations.
    Références régénérées : `tests/fixtures/pmd/` 03-blocks, 04-alternative-syntax,
    12-empty-lines, 13-math, 14-code, 15-mermaid, 16-tables, 17-images, demo, piege
    (lignes de style seulement, corps inchangé) ; nouvelles références du PDF
    `tests/fixtures/pmd-pdf/` 03-blocks, 14-code, 16-tables, demo.
  - `feat(S2)` (complément, D7) : sous Windows, la question des pertes du PDF rappelle
    que « Imprimer… » garde formules, diagrammes et couleurs du code.
  - `docs(V6)` : ROADMAP (avec la 0.6.0 décidée), ARCHITECTURE, HANDOVER.
  - V2 et V4 complétés avant livraison (commits locaux refaits) : limites du CHANGELOG
    et du README, avec l'objectif de la 0.6.0.
- **Reste pour la sortie** (supervision et EsyrisX) : essai à blanc de `release.yml`
  (V5 compris), étiquette `v0.5.0` posée par EsyrisX, brouillon, recette des
  installateurs (cas 50.x sur les noms stables), publication, puis date de l'entrée
  du CHANGELOG.
- Livraison : `celvrite-0.5.0-etape-4-<hash>.bundle`, plage
  `origin/version/0.5.0..main`. Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` ; `cargo test --locked` avec `pmd` ; clippy Linux et cible Windows ; fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.0 étape 4 : non exécuté                                                                                                                |
| Compilation (CI, 3 systèmes)                 | 0.5.0 étape 2 : essai à blanc réussi (run 52509690058) ; étape 4 (V5) : non exécuté                                                        |
| Recette manuelle Windows                     | 0.5.0 : cas 51.1 à 51.14 faits par EsyrisX le 29/12/2026 ; installateurs de la sortie : à faire                                            |

## Non vérifié

- Étape rustup de V5 dans un vrai conteneur `ubuntu:22.04` (pas de Docker ici) :
  binaire, empreinte et `rustup-init --version` vérifiés localement, `actionlint`
  passe ; l'essai à blanc de la supervision fera foi.
- Notes de version : rendu sur la page GitHub (Markdown vérifié par les tests).
- Menus réels sous Linux et macOS (identification de la WebView relevée dans la
  documentation) ; sécurité de l'aperçu dans WebKitGTK et WKWebView.

## Prochaine version

- **0.6.0** (décision d'EsyrisX, 29/12/2026) : montrer les diagrammes Mermaid et les
  formules KaTeX dans le nouveau PDF (piste : images PNG produites dans la WebView,
  D7) ; dans la même étude, la coloration du code (ce que PMD 0.1 permet, sinon une
  solution ou une question au projet PMD). Commence par une étude sans code.

## Décisions en attente d'EsyrisX

- **Notes de version 0.5.0** : relire `docs/NOTES-VERSION-0.5.0.md`.
- **Style du PDF (S1)** : couleurs (`#e8e8e8` en-tête, `#f4f4f4` lignes alternées,
  `#f2f2f2` code, filets `#9a9a9a`) à valider sur papier.
- **Mise à jour de rustup** : la version et l'empreinte de V5 sont fixées à la main
  (pas de mise à jour automatique) ; à revoir quand une nouvelle version de rustup
  sera utile.
- **« Imprimer… » d'un PMD** : désactivé avec sa raison. À confirmer.
- **Écart prudent de P1** : un contour vide avec opacité, remplissage et trait est
  refusé par Celvrite (texte alternatif) alors que `pmd-layout` pourrait le dessiner.
- **Phrases des refus** : 16 codes de l'outil ont leur phrase ; les autres montrent le
  code et le message anglais de l'outil.
- Trait d'union conditionnel (U+00AD) refusé par l'export PMD et le PDF.
- Après la 0.6.0 (voir `ROADMAP.md`, « Pour la suite ») : mode formaté pour les PMD,
  aperçu cliquable, images dans un PMD, droite à gauche, émojis et CJK, SignPath plus
  tard.
- Toujours ouvertes : différer le langage du mode brut ; captures Windows ; textes en
  français dans les installateurs ; termes « Source mode » et « Formatted mode » ;
  phrase de `CLAUDE.md` sur `src/i18n/fr.ts` (il y a aussi `en.ts`) ; HTML brut à
  l'export ; K3 ; « Décider plus tard » ; E2 (phase 2) ; édition d'un lien existant ;
  curseur avant un « . » final.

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
node scripts/release-notes.mjs 0.5.0              # notes (modèle + .github/whats-new/<version>.md)
node scripts/release-files.mjs check <dossier>    # R1 (0.5.0) : 7 noms stables, SHA256SUMS.txt
node scripts/release-files.mjs stable 0.5.0 Linux <dossier> <fichiers>  # R1 : renommage (job build)
node scripts/check-tag-identity.mjs <type> <nom> <adresse> [<étiquette>]  # P3 (release.yml)
node scripts/pmd-edit-fixtures.mjs                # C4 (0.4.0) : fichiers fabriqués de tests/fixtures/pmd-edit/
PMD_BIN=/chemin/pmd cargo test --locked pmd_file  # aperçu comparé à pmd svg (dans src-tauri)
PMD_BIN=/chemin/pmd cargo test --locked pmd_save_tests  # E4 : fichiers écrits, pmd check et pmd pdf
cargo build --release --locked --features tauri/custom-protocol  # binaire réel, avec dist/ (dans src-tauri)
objdump -T target/release/celvrite | grep GLIBC_2.3  # G1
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
- `ROADMAP.md` : « 0.5.0 » (décisions D1 à D11, étapes, limites) et « 0.4.0 :
  modifier les fichiers PMD ».
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » et « Modification des fichiers PMD
  (0.4.0) » (`pmd_file.rs`, sécurité de l'aperçu, flux des commandes, enregistrer un
  PMD, défense en profondeur, compatibilité glibc 2.34, exports d'un PMD ouvert) ;
  « Dictionnaires à la demande ».
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/PMD-EDITION-ETUDE.md` : étude de la modification des fichiers PMD (0.4.0),
  questions pour EsyrisX (section 10).
- `docs/PDF-TROIS-SYSTEMES-ETUDE.md` : étude de l'export PDF par `pmd-layout`
  (0.5.0), décisions pour EsyrisX (chapitre 7).
- `ARCHITECTURE.md` : « Nouvel export PDF par `pmd-layout` (0.5.0) » (chemin, menus
  par système, ordre, refus, SVG dessinables, notes, page, commandes) et « Phase 7, étape 5 : publication » (noms stables, R1).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
