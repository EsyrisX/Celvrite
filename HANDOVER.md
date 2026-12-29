# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.5.0, étape 3 (interface du
nouvel export PDF), le 29/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.4.2 publiée** (étiquette `v0.4.2`, `9e0ff43`). Dépôt :
  `EsyrisX/Celvrite`. Historique réécrit le 28/12/2026 (anonymat) : tout clone
  antérieur est périmé. Rust 1.100.1 figé par `rust-toolchain.toml`.
- En cours : **0.5.0, export PDF sur les trois systèmes** par `pmd-layout`, branche
  `version/0.5.0` (étape 2 acceptée et poussée : `23ba1fb` ; essai à blanc
  52509690058 réussi, 7 noms stables vérifiés). Décisions D1 à D11 : `ROADMAP.md`.
- **Étape 3 livrée, en attente de revue** :
  - `feat(I1)` : « Exporter en PDF… » = nouveau PDF (`src/export/pdf.ts`) sur les
    trois systèmes ; « Imprimer… » (`src/export/print.ts`, ancienne impression) sous
    Windows seulement (`src/platform.ts`) ; commande Rust `check_markdown_pdf`.
  - `feat(I2)` : refus, puis question des pertes (titre « Export PDF »), puis
    « Exporter sous », puis écriture ; document, « modifié » et récents intacts.
  - `feat(I3)` : réglage « Page du PDF » (A4 par défaut, Letter).
  - `feat(I4)` : refus clairs (caractères cités ; droite à gauche sans parler de
    police) ; sous Windows, la question propose « Imprimer… ».
  - `test(I5)` : le PDF fidèle d'un PMD ouvert ne change pas.
  - `docs(I6)` : README, CHANGELOG, ROADMAP, ARCHITECTURE, HANDOVER.
- Tests de l'étape : `tests/export-pdf-dom.test.ts` (I1 à I5) et
  `tests/export-pdf-english-dom.test.ts` (textes en anglais).
- Livraison : `celvrite-0.5.0-etape-3-<hash>.bundle`, plage
  `origin/version/0.5.0..main`. Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` ; `cargo test --locked` avec `pmd` ; clippy Linux et cible Windows ; fmt (chiffres dans le bilan de l'étape)               |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.0 étape 3 : non exécuté                                                                                                                                                     |
| Compilation (CI, 3 systèmes)                 | 0.5.0 étape 3 : non exécuté                                                                                                                                                     |
| Recette manuelle Windows                     | 0.4.2 : faite par EsyrisX ; 0.5.0 : cas 50.x (noms stables) à faire ; aucun cas écrit pour l'interface du nouveau PDF (`docs/RECETTE-WINDOWS.md` modifié seulement sur demande) |

## Mesures (étape 3)

- Paquet initial : 416 824 → 417 821 octets (+997 : `platform.ts`, entrées du menu,
  réglage). `pdf.ts` et `print.ts` : à part, 1 Ko chacun (`MUST_BE_LAZY`).
- La mise en page est faite deux fois par export (vérification, écriture) : 56 à
  61 ms chacune pour 66 pages A4 (mesure de l'étape 2).

## Non vérifié

- Menus réels sous Windows, Linux et macOS (identification de la WebView relevée dans
  la documentation, pas dans les trois applications compilées).
- Dialogue « Exporter sous » et écriture réels du nouveau PDF (Rust testé sans
  dialogue) ; question « Imprimer… » puis fenêtre d'impression sous Windows.
- Temps de l'écrivain dans la WebView (mesuré sous Node et jsdom).
- Sécurité de l'aperçu dans WebKitGTK et WKWebView.

## Décisions en attente d'EsyrisX

- **Recette Windows de l'étape 3** : écrire des cas dans `docs/RECETTE-WINDOWS.md`
  (menus, ordre, annulations, A4 / Letter, refus et « Imprimer… », PMD inchangé) ?
- **« Imprimer… » d'un PMD** : désactivé avec sa raison (il imprimerait le corps comme
  du Markdown, pas le rendu fidèle). À confirmer.
- **Écart prudent de P1** : un contour vide avec opacité, remplissage et trait est
  refusé par Celvrite (texte alternatif) alors que `pmd-layout` pourrait le dessiner.
- **Nom complété déjà pris** : refus clair choisi (pas de second dialogue).
- **Phrases des refus** : 16 codes de l'outil ont leur phrase ; les autres montrent le
  code et le message anglais de l'outil (de même pour le nouveau PDF).
- **Fichier sans police** (`minimal.pmd`) : s'ouvre en mode brut avec `no-font`.
- Trait d'union conditionnel (U+00AD) refusé par l'export PMD et le PDF.
- SignPath : plus tard (`docs/SIGNPATH.md`).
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
node scripts/release-notes.mjs 0.4.2              # notes (modèle + .github/whats-new/<version>.md)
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
