# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.4.1 (maintenance), le 28/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.4.0 publiée** le 28/12/2026 (ouvrir, voir, modifier, enregistrer
  et exporter les fichiers PMD ; étiquette `v0.4.0` ; `main` de GitHub = `a5419b8`).
  Dépôt : `EsyrisX/Celvrite`. Rust 1.100.1 figé par `rust-toolchain.toml`.
- En cours : **0.4.1, maintenance** (validée par EsyrisX le 28/12/2026, une seule
  étape), branche `version/0.4.1` créée par la supervision à `bf3794a` (`v0.4.0` plus
  deux commits de documentation : association `.pmd` sous Windows et captures PMD dans
  le README, « pas encore branché » retiré du CHANGELOG 0.4.0).
- **Étape livrée, en attente de revue.** Commits :
  - `fix(M1)` : « Enregistrer sous » d'un PMD en Markdown : la question des pertes
    classait directives et attributs parmi les « Perdus », alors que le corps est
    écrit tel quel (ils restent dans le `.md`, comme texte sans effet). Deux listes :
    perdus (images intégrées, style, polices, valeurs du formulaire, commentaires,
    signature) et « gardés comme texte, sans effet » (directives et champs de
    formulaire, attributs) ; une liste vide n'apparaît pas ; aucune question si les
    deux le sont. Classement dans `src/pmd/save-as.ts` (`KEPT_AS_TEXT`), Rust
    inchangé. Tests écrits d'abord et vus échouer (`tests/pmd-save-dom.test.ts`,
    `pmd_file::fixture_tests::report_pmd_pertes_markdown`). Export HTML d'un PMD :
    déjà « gardés comme texte », inchangé.
  - `docs(M2)` : version 0.4.1, CHANGELOG (« non publiée »), notes
    (`.github/whats-new/0.4.1.md`, exigé par `release.yml` et ses tests, et sa copie
    assemblée pour relecture `docs/NOTES-VERSION-0.4.1.md`, vérifiée par un test),
    ROADMAP, HANDOVER.
- Livraison : `celvrite-0.4.1-<hash>.bundle`, plage `origin/version/0.4.1..main` ; il
  s'applique en avance rapide sur `version/0.4.1`. Le développeur ne pousse jamais sur
  GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 466 tests TS + 1 mesure ignorée ; 207 tests Rust + 1 mesure ignorée, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | 0.4.1 : non exécuté                                                                                                                                                                |
| Compilation (CI, 3 systèmes)                 | 0.4.1 : non exécuté                                                                                                                                                                |
| Recette manuelle Windows                     | 0.4.0 : faite par EsyrisX (publiée le 28/12/2026) ; 0.4.1 : non faite                                                                                                              |

Mesures : paquet initial 416 824 octets, inchangé depuis la 0.4.0 (les textes de M1
sont dans les dictionnaires et `src/pmd/save-as.ts`, à part) ; binaire non remesuré
(aucun changement Rust hors tests et commentaires).

## Non vérifié

- La nouvelle question de M1 dans une vraie fenêtre (testée sous jsdom) : dialogue
  natif avec deux listes, retours à la ligne sous Windows.
- G1 dans `release.yml` (construction sous Ubuntu 22.04, `check-glibc.sh`) : vérifié
  ici sur un binaire construit sous Ubuntu 24.04 seulement.
- Sécurité de l'aperçu dans WebKitGTK et WKWebView ; les commits de `pmd-rs` après
  `d2d8b89`.

## Décisions en attente d'EsyrisX

- **Nom complété déjà pris** : refus clair choisi (pas de second dialogue). Une
  question « Remplacer ? » reste possible si EsyrisX la préfère.
- **Notes de version** : emplacement de la proposition (`docs/`, copie testée de
  `.github/whats-new/0.4.0.md`) à confirmer.
- **Phrases des refus** : 16 codes de l'outil ont leur phrase ; les autres montrent le
  code et le message anglais de l'outil.
- **Fichier sans police** (`minimal.pmd`) : s'ouvre en mode brut avec l'erreur
  `no-font`, sans aperçu ni export PDF, et ne s'enregistre pas en PMD. À confirmer.
- **Chemins d'exemple `/home/jo/…`** dans des tests antérieurs à la 0.4.0 : à remplacer
  par un nom neutre ?
- Grec ou cyrillique dans les polices de l'export ; trait d'union conditionnel
  (U+00AD) refusé.
- SignPath : plus tard (`docs/SIGNPATH.md`). Avant le 23/03/2027 : job Linux de
  `release.yml` sur `ubuntu-24.04` ou base 22.04 en conteneur (revoir alors G1).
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
pnpm tauri icon assets/brand/icon-1024.png        # icônes PNG, puis copier icon.ico et icon.icns du pack
node scripts/check-brand-name.mjs [--warn]        # images sans l'ancien nom
node scripts/release-notes.mjs 0.4.1              # notes (modèle + .github/whats-new/<version>.md)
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
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
