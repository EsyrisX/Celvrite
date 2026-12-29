# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.5.0, étape 2 (moteur du
nouvel export PDF), le 29/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.4.2 publiée** (étiquette `v0.4.2`, `9e0ff43`). Dépôt :
  `EsyrisX/Celvrite`. Historique réécrit le 28/12/2026 (anonymat) : tout clone
  antérieur est périmé. Rust 1.100.1 figé par `rust-toolchain.toml`.
- En cours : **0.5.0, export PDF sur les trois systèmes** par `pmd-layout`, branche
  `version/0.5.0` (étape 1, étude, à `102d5f9`). Décisions D1 à D11 d'EsyrisX du
  29/12/2026 : voir `ROADMAP.md` (section 0.5.0).
- **Étape 2 livrée, en attente de revue** (aucune interface : l'export n'est pas
  encore dans les menus) :
  - `fix(P1)` : SVG non dessinables par `pmd-layout` (texte, dégradé, motif, effet...)
    remplacés par leur texte alternatif, perte `svgNotDrawn` annoncée
    (`src/export/svg-drawable.ts`, port fidèle de `drawing.rs`, croisé avec `pmd`).
  - `feat(P2)` : notes de bas de page écrites comme `pmd compile` (appel `[1]` lié,
    notes `::: footnote {#fn-…}` en fin de document), pour le PMD et le futur PDF.
  - `feat(P3)` : grec et cyrillique dans les cinq faces (713 caractères ; environ
    170 Ko par face, document court environ 340 Ko au lieu de 147 Ko).
  - `feat(P4)` : style de page du PDF : A4 ou Letter, marges 25 mm, « n / N » en bas
    au centre (`PDF_PAGE`) ; l'export PMD garde sa page.
  - `feat(P5)` : commande Rust `export_markdown_pdf` (PMD en mémoire →
    `pmd_file::pdf` → écriture atomique) et son API typée ; PDF identique octet pour
    octet à `pmd pdf` pour les 18 références × A4, Letter, page de l'export PMD.
  - `ci(R1)`, `docs(R2)` (D11, intégrée à cette étape) : installateurs aux **noms
    stables, sans version** (`Celvrite-windows-x64-setup.exe`...), renommés dans le
    job `build` de `release.yml` avec refus d'un fichier manquant, en double ou
    inattendu ; README, modèle de notes, `docs/RECETTE-WINDOWS.md` (cas 50.x).
    Releases publiées inchangées. **Validé seulement par un essai à blanc** (R3,
    supervision).
- Références regénérées et pourquoi : P2 (notes) `07-footnotes.pmd`, `demo.pmd`,
  `piege.pmd` ; P3 (polices) les 18 `tests/fixtures/pmd/*.pmd` et les 8 fichiers
  fabriqués de `tests/fixtures/pmd-edit/` (`node scripts/pmd-edit-fixtures.mjs`).
- Livraison : `celvrite-0.5.0-etape-2-<hash>.bundle`, plage
  `origin/version/0.5.0..main`. Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` (1 582 tests TS + 1 ignoré) ; `cargo test --locked` avec `pmd` (210 + 2 ignorés) ; clippy Linux et cible Windows ; fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.0 étape 2 : non exécuté                                                                                                                                                              |
| Compilation (CI, 3 systèmes)                 | 0.5.0 étape 2 : non exécuté ; renommage R1 : essai à blanc de `release.yml` à faire (R3)                                                                                                 |
| Recette manuelle Windows                     | 0.4.2 : faite par EsyrisX ; 0.5.0 : à l'étape 3 (interface) ; cas 50.x sur l'essai à blanc                                                                                               |

## Mesures (étape 2)

- Binaire release réel (avec `--features tauri/custom-protocol`, qui embarque
  `dist/`) : 11 339 128 → **11 512 568 octets** (+173 440, polices) ; code Rust de P5 :
  +15 360 octets. GLIBC non faible la plus haute : 2.34. Attention : un
  `cargo build --release` sans cette option n'embarque pas `dist/` (mesures des
  versions précédentes faites ainsi, donc sans les polices).
- Paquet initial : 406 Ko (inchangé, limite 450 Ko). Polices : 126 200, 135 028,
  126 296, 134 924 et 68 728 octets.
- Document long (démo ×29, 66 pages A4 numérotées) : écrivain 246 à 325 ms (Node,
  jsdom) ; mise en page et PDF 56 à 61 ms dans le processus (release), 53 à 57 ms
  par `pmd pdf` ; PDF de 235 326 octets.

## Non vérifié

- Renommage R1 dans un vrai `release.yml` (motifs sous Windows avec `bash`, conteneur
  Linux, macOS) : essayé localement avec un faux dossier Linux seulement.
- Nom exact du `.dmg` universel produit par Tauri (non vérifié localement, comme avant).
- Temps de l'écrivain dans la WebView (mesuré sous Node et jsdom).
- Commande `export_markdown_pdf` depuis l'interface (étape 3) ; dialogue
  d'enregistrement réel.
- Sécurité de l'aperçu dans WebKitGTK et WKWebView.

## Décisions en attente d'EsyrisX

- **Écart prudent de P1** : un contour vide avec opacité, remplissage et trait est
  refusé par Celvrite (texte alternatif) alors que `pmd-layout` pourrait le dessiner.
- **Texte de droite à gauche** (hébreu, arabe) : `pmd-layout` répond
  `not-implemented`, pas `missing-glyph` ; la phrase du refus (étape 3) doit le dire.
- Étape 3 : question des pertes avec titre PDF (D2), refus d'un caractère hors
  polices proposant « Imprimer… » sous Windows (D3), réglage A4 / Letter (D4).
- **Nom complété déjà pris** : refus clair choisi (pas de second dialogue).
- **Phrases des refus** : 16 codes de l'outil ont leur phrase ; les autres montrent le
  code et le message anglais de l'outil.
- **Fichier sans police** (`minimal.pmd`) : s'ouvre en mode brut avec `no-font`.
- Trait d'union conditionnel (U+00AD) refusé par l'export PMD.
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
- `ARCHITECTURE.md` : « Nouvel export PDF par `pmd-layout` (0.5.0) » (chemin, SVG
  dessinables, notes, page, commande) et « Phase 7, étape 5 : publication » (noms stables, R1).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
