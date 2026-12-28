# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : étape 5 de la 0.4.0, le 28/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.3.0 publiée** le 24/12/2026 (export PMD ; étiquette `v0.3.0` ;
  `main` de GitHub = `a588d50`). Dépôt : `EsyrisX/Celvrite`. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.4.0, ouvrir, voir, modifier et exporter les fichiers PMD**, branche
  `feature/pmd-edit` (à `e1cf332` : étapes 1 à 4 et F1, acceptées ; recette 41.1 à
  41.19 faite par EsyrisX le 28/12/2026). Décisions 1 à 12 (24/12/2026), D13 et D14
  (28/12/2026) dans `ROADMAP.md`, « 0.4.0 ».
- **Étape 5 livrée, en attente de revue.** La version du dépôt est **0.4.0** ; le
  CHANGELOG la marque « non publiée ». Commits :
  - `feat(X4)` : seul le dictionnaire de la langue active est chargé au démarrage
    (`await import()` de premier niveau dans `i18n/index.ts`, `t` reste synchrone) ;
    l'autre à la demande (panneau de paramètres, `loadMessages`) ; échec : repli sur
    l'anglais, journal `langue.échec`. `check-bundle` refuse un dictionnaire dans le
    paquet initial (`scripts/bundle-rules.mjs`). Fait avant X1 et X2, dont les
    textes dépassaient la limite de 450 Ko.
  - `feat(X1, X2)` : export PDF fidèle d'un PMD ouvert (`export_pmd_pdf`, identique
    octet pour octet à `pmd pdf`, corps actuel, même vérification que `save_pmd`,
    rien d'écrit en cas de refus, document inchangé) ; export HTML d'un PMD (pertes
    propres au PMD dans la même question, titre = `title`). Un seul commit : mêmes
    fichiers (`commands.rs`, `commands/export.ts`, `ipc`, textes).
  - `fix(X3)` : liste des commandes d'un PMD dans `ROADMAP.md` ; en aperçu, la barre de
    mise en forme est désactivée (elle agissait sur le corps caché) et la recherche
    passe d'abord au corps ; raison propre pour les commandes du mode formaté.
  - `fix(X5)` : une extension ajoutée après le dialogue ne remplace jamais un fichier
    existant (refus `appendedNameExists`, trois chemins) ; « Enregistrer sous » d'un
    PMD : seuls `.md` et `.markdown` donnent du Markdown, tout autre nom reste PMD
    (`.pmd` ajouté au nom entier) ; `homepage` retiré de `Cargo.toml`.
  - `docs(X6)` : version 0.4.0, CHANGELOG, README (anglais seulement, comme avant),
    notes proposées, ROADMAP, ARCHITECTURE, HANDOVER.
- **Notes de version** : section « What's new » dans `.github/whats-new/0.4.0.md`
  (obligatoire pour `release.yml` et `tests/release-notes.test.ts` dès que la version
  du dépôt est 0.4.0) ; la proposition demandée dans `docs/` est
  `docs/NOTES-VERSION-0.4.0.md`, copie assemblée par `scripts/release-notes.mjs`,
  vérifiée par un test. Rien n'est publié sans l'étiquette d'EsyrisX.
- Livraison : `celvrite-0.4.0-etape-5-<hash>.bundle` (`origin/main..main`). `main` de
  GitHub étant à `a588d50`, le paquet contient aussi les étapes 1 à 4 et F1 ; il
  s'applique en avance rapide sur `feature/pmd-edit`. Le développeur ne pousse jamais
  sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 459 tests TS + 1 mesure ignorée ; 206 tests Rust + 1 mesure ignorée, clippy (Linux, cible Windows), fmt, actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | 0.4.0, étape 5 : non exécuté                                                                                                                                                                   |
| Compilation (CI, 3 systèmes)                 | 0.4.0, étape 5 : non exécuté                                                                                                                                                                   |
| Recette manuelle Windows                     | 0.4.0, étapes 1 à 4 et F1 : faite par EsyrisX le 28/12/2026 ; étape 5 : non faite                                                                                                              |

Mesures : paquet initial 460 397 octets avant X4, 415 140 après X4, **416 824** à la
fin de l'étape (406 Kio, limite 450 Ko) ; morceaux `fr` 24 713 et `en` 22 268 octets.
Binaire Linux release : 8 173 560 octets (étape 4), 8 446 840 après X1, **8 448 248**
à la fin de l'étape ; plus haute version GLIBC non faible 2.34 (`objdump -T`).

## Non vérifié

- Tout ce qui est nouveau dans une vraie fenêtre (testé sous jsdom et en Rust) :
  dialogues de l'export PDF et HTML d'un PMD, refus d'un nom complété, langue au
  démarrage avec le dictionnaire chargé à part (WebView2 : `await` de premier niveau
  dans le paquet, cible `es2022`).
- Comparaison avec `pmd pdf` dans la CI Windows et macOS (obligatoire, comme les
  tests `pmd svg`).
- G1 dans `release.yml` (construction sous Ubuntu 22.04, `check-glibc.sh`) : vérifié
  ici sur un binaire construit sous Ubuntu 24.04 seulement.
- Sécurité de l'aperçu dans WebKitGTK et WKWebView ; `release.yml` avec `--locked`
  non essayé à blanc ; les commits de `pmd-rs` après `d2d8b89`.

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
node scripts/release-notes.mjs 0.4.0              # notes (modèle + .github/whats-new/<version>.md)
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
