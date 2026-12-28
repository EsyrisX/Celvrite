# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : correction F1 (étape 4 bis de la
0.4.0), le 28/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.3.0 publiée** le 24/12/2026 (export PMD ; étiquette `v0.3.0` ;
  `main` de GitHub = `a588d50`). Dépôt : `EsyrisX/Celvrite`. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.4.0, ouvrir, voir et modifier les fichiers PMD**, branche
  `feature/pmd-edit` (à `596f763` : étape 4 et sa recette 41.1 à 41.19). **Décisions
  d'EsyrisX du 24/12/2026** (12) dans `ROADMAP.md`, « 0.4.0 » ; et **glibc 2.34
  gardée** (essai à blanc, run 51574289919).
- **Étape 4 bis, correction F1** livrée, en attente de revue (`fix(F1)`) : recette
  41.11 d'EsyrisX (Windows) : après « Enregistrer sous » d'un PMD en `.md`, ou en
  passant d'un onglet PMD en aperçu à un onglet Markdown (session restaurée
  comprise), le volet de l'aperçu restait affiché, vide, sur toute la hauteur, et
  l'éditeur passait sous la barre d'état. Cause : `applyPmd` vidait le volet sans le
  masquer. La logique est extraite dans `src/ui/pmd-ui.ts` (dépendances injectées,
  même comportement) ; le volet est maintenant masqué, et le focus rendu à l'éditeur
  s'il y était. Test `tests/pmd-ui-dom.test.ts` (trois cas de la recette et le focus),
  écrit d'abord et vu échouer. Rien d'autre n'a changé ; pas d'entrée au CHANGELOG
  (version non publiée).
- **Étape 4** (rappel), livrée le 24/12/2026 :
  - `fix(G1)` : `hypotf` en Rust pur, cible de `-Wl,--wrap=hypotf` (Linux glibc) :
    plus de `hypotf@GLIBC_2.35` ;
  - `feat(E1, E2, E3)` : `save_pmd`, refus avec ligne et correction, sortie en `.md`,
    aperçu du corps modifié ; « Enregistrer sous » en `.pmd` ou `.md` (pertes
    annoncées) ; sauvegarde automatique vérifiée ; récupération ; « Garder ma
    version » avec la tête et la queue actuelles du disque. Un seul commit : les trois
    tâches partagent leurs fichiers et dépendent l'une de l'autre ;
  - `ci(E4)` : fichiers écrits validés par `pmd check` et `pmd pdf` dans le job `pmd` ;
  - `docs(E5)` : CHANGELOG, ROADMAP, ARCHITECTURE, HANDOVER.
- **Étape 5 (ne pas commencer sans validation)** : exports d'un PMD (HTML, PDF),
  commandes désactivées restantes, documents, préparation de la sortie.
- Livraison : `celvrite-0.4.0-etape-4bis-<hash>.bundle` (`origin/main..main`).
  `main` de GitHub étant à `a588d50`, le paquet contient aussi les commits des étapes
  1 à 4 et les recettes de la supervision ; il s'applique en avance rapide sur
  `feature/pmd-edit`. Le développeur ne pousse jamais sur GitHub et ne crée aucune
  étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 434 tests TS + 1 mesure ignorée ; 198 tests Rust + 1 mesure ignorée, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | 0.4.0, étape 4 bis : non exécuté                                                                                                                                                   |
| Compilation (CI, 3 systèmes)                 | 0.4.0, étape 4 bis : non exécuté                                                                                                                                                   |
| Recette manuelle Windows                     | 0.4.0, étape 4 : en cours chez EsyrisX (41.11 a trouvé F1) ; F1 : à revérifier (41.11)                                                                                             |

Mesures : paquet initial 460 397 octets (**403** sous la limite de 450 Ko ; 459 901
avant F1, le module extrait coûte 496 octets) ; binaire Linux release de l'étape 4 :
8 173 560 octets, plus haute version GLIBC non WEAK 2.34 (`objdump -T`).

## Non vérifié

- F1 dans une vraie fenêtre (testé sous jsdom : attribut `hidden`, `data-pmd-view` ;
  la mise en page réelle par le CSS reste à voir en recette 41.11).
- G1 dans `release.yml` (construction sous Ubuntu 22.04, `check-glibc.sh`) : vérifié
  ici sur un binaire construit sous Ubuntu 24.04 seulement.
- Sécurité de l'aperçu dans WebKitGTK et WKWebView (la réécriture Rust des SVG
  imbriqués couvre ce cas) ; `release.yml` avec `--locked` non essayé à blanc ; les
  22 commits de `pmd-rs` après `d2d8b89`.

## Décisions en attente d'EsyrisX

- **Paquet initial à 403 octets de 450 Ko** : l'étape 5 la dépassera. Pistes :
  dictionnaire anglais chargé à la demande (déjà en question), ou autre limite.
- **Phrases des refus** : 16 codes de l'outil ont leur phrase (erreurs d'une
  modification du corps) ; les autres montrent le code et le message anglais de
  l'outil. Faut-il les compléter (au prix du paquet initial) ?
- **Fichier sans police** (`minimal.pmd`) : s'ouvre en mode brut avec l'erreur
  `no-font`, sans aperçu, et ne s'enregistre pas en PMD (seulement « Enregistrer sous »
  en `.md`). À confirmer ou assouplir.
- **Chemins d'exemple `/home/jo/…`** dans des tests antérieurs à la 0.4.0 : à remplacer
  par un nom neutre ?
- Avertissement de Cargo `redundant_homepage` (`Cargo.toml`) : retirer `homepage` ?
- Grec ou cyrillique dans les polices de l'export ; trait d'union conditionnel
  (U+00AD) refusé.
- SignPath : plus tard (`docs/SIGNPATH.md`). Avant le 23/03/2027 : job Linux de
  `release.yml` sur `ubuntu-24.04` ou base 22.04 en conteneur (revoir alors G1).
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
- `ROADMAP.md` : « 0.4.0 : modifier les fichiers PMD » (décisions, étapes 1 à 4,
  limites).
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » et « Modification des fichiers PMD
  (0.4.0) » (`pmd_file.rs`, sécurité de l'aperçu, flux des commandes, enregistrer un
  PMD, défense en profondeur, compatibilité glibc 2.34).
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/PMD-EDITION-ETUDE.md` : étude de la modification des fichiers PMD (0.4.0),
  questions pour EsyrisX (section 10).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
