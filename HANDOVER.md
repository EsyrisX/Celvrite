# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 3 de la 0.4.0
(ouvrir et voir les fichiers PMD), le 24/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.3.0 publiée** le 24/12/2026 (export PMD ; étiquette `v0.3.0` ;
  `main` de GitHub = `a588d50`). Dépôt : `EsyrisX/Celvrite`. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.4.0, ouvrir, voir et modifier les fichiers PMD**, branche
  `feature/pmd-edit` (à `0f04bb6`, fin de l'étape 2). Étapes 1 et 2 acceptées (CI
  runs 51549909263 et 51565215123). **Décisions d'EsyrisX du 24/12/2026** (12) dans
  `ROADMAP.md`, « 0.4.0 ». Découpage : étape 3 ouvrir et voir ; étape 4 modifier et
  enregistrer ; étape 5 exports, documents, préparation de la sortie.
- **Étape 3** livrée, en attente de revue :
  - `feat(V1)` : côté Rust, ouverture d'un `.pmd` par tous les chemins (dialogue,
    argument, instance unique, récents, dépôt), `PmdDoc` dans `registry.rs` (le front
    ne reçoit que le corps), refus et nouveaux `kind`, `pmd_preview` et `pmd_page`,
    SVG imbriqués réécrits par liste blanche (`pmd_svg.rs`, `roxmltree`), association
    `.pmd`, fichier piégé `svg-pieges-2.pmd` ;
  - `feat(V2)` : interface, aperçu en `<img>` `blob:` chargé au défilement
    (`src/pmd/view.ts`, à part), mode brut en lecture seule, badge, bandeau,
    commandes désactivées avec leur raison ;
  - `docs(V3)` : CHANGELOG, ROADMAP, ARCHITECTURE (flux des commandes, défense en
    profondeur) ;
  - `docs(3)` : HANDOVER.
- **Étape 4 (ne pas commencer sans validation)** : modifier le corps en mode brut,
  enregistrer en PMD (vérification, `layout` réenregistrée), « Enregistrer sous » en
  `.pmd` et `.md`, bandeau mis à jour.
- Livraison : `celvrite-0.4.0-etape-3-<hash>.bundle` (`origin/main..main`). Comme
  `main` de GitHub est encore à `a588d50`, le paquet contient aussi les commits des
  étapes 1 et 2 ; il s'applique en avance rapide sur `feature/pmd-edit`. Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` : 1 410 tests TS + 1 mesure ignorée ; 179 tests Rust + 1 mesure ignorée, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | 0.4.0, étape 2 : réussi (run 51565215123) ; étape 3 : non exécuté                                                                                                                  |
| Compilation (CI, 3 systèmes)                 | 0.4.0, étape 3 : non exécuté                                                                                                                                                       |
| Recette manuelle Windows                     | 0.3.0 : faite par EsyrisX le 24/12/2026 ; 0.4.0 : non faite (double-clic sur un `.pmd`, aperçu, zoom, thème sombre, lecteur d'écran)                                               |

Mesures : paquet initial du front 443 841 octets avant l'étape, 454 383 après
(+10 542, dont environ 5 Ko de textes français et anglais) ; aperçu à part, 3 Ko.
`roxmltree` : +67 Ko sur le binaire (sonde) ; `resvg` écarté (+1,2 Mo).

## Non vérifié

- Étape 3 dans la CI et dans une vraie fenêtre : l'aperçu, le défilement, le zoom et
  l'association `.pmd` sont testés sous jsdom et en Rust, pas encore à l'écran.
- Sécurité de l'aperçu dans WebKitGTK et WKWebView (Chrome seulement) ; la réécriture
  Rust des SVG imbriqués couvre maintenant ce cas sans dépendre du navigateur.
- `release.yml` avec `--locked` non essayé à blanc ; les 22 commits de `pmd-rs` après
  `d2d8b89`.

## Décisions en attente d'EsyrisX

- **Paquet initial +10,5 Ko** (« quelques Ko » demandés) : surtout les textes, qui
  doivent rester dans `fr.ts` et `en.ts` (`CLAUDE.md`). Accepter, ou déplacer les
  textes PMD dans un dictionnaire chargé à la demande (changement de règle).
- **Fichier sans police** (`minimal.pmd`) : s'ouvre en mode brut avec l'erreur
  `no-font`, sans aperçu, et ne s'enregistrera pas en PMD. À confirmer ou assouplir.
- **Chemins d'exemple `/home/jo/…`** dans des tests antérieurs à la 0.4.0
  (`src-tauri/src/paths.rs`, `tests/recent-menu-dom.test.ts`) : à remplacer par un
  nom neutre si EsyrisX le juge utile pour l'anonymat.
- Avertissement de Cargo `redundant_homepage` (`homepage` identique à `repository`
  dans `Cargo.toml`) : sans effet sur clippy ; retirer `homepage` ou le garder.
- Grec ou cyrillique dans les polices de l'export ; trait d'union conditionnel
  (U+00AD) refusé.
- SignPath : plus tard (`docs/SIGNPATH.md`). Avant le 23/03/2027 : job Linux de
  `release.yml` sur `ubuntu-24.04` ou base 22.04 en conteneur.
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
- `ROADMAP.md` : « 0.4.0 : modifier les fichiers PMD » (décisions, étapes 1 à 3,
  limites).
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » et « Modification des fichiers PMD
  (0.4.0) » (`pmd_file.rs`, sécurité de l'aperçu, flux des commandes, défense en
  profondeur).
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/PMD-EDITION-ETUDE.md` : étude de la modification des fichiers PMD (0.4.0),
  questions pour EsyrisX (section 10).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
