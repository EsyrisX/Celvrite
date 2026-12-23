# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 de la 0.2.0
(pack d'identité de Celvrite, corrections de la revue de l'étape 1), le 23/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). Versions publiées sous l'ancien nom : 0.1.0 et 0.1.1 (étiquette
  `v0.1.1` = `main` = `d1327e9`) ; la 0.1.2 est abandonnée, son contenu est repris.
- Branche `version/0.2.0` (créée sur `9536162`). Le dépôt sera renommé en
  `EsyrisX/Celvrite` par EsyrisX juste avant la sortie. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **Étape 1** (N1 à N4 : renommage, migration, garde-fou, documents) : revue faite,
  CI Windows rouge corrigée ici (F1).
- **Étape 2** livrée, en attente de revue, de CI et de recette :
  - `feat(P1)` : pack d'identité dans `assets/brand/` (8 fichiers) ;
  - `feat(P2)` : icônes PNG régénérées (`pnpm tauri icon`), `icon.ico` et
    `icon.icns` du pack (plus fidèles au dessin pour 48 px et plus), favicon ;
  - `feat(P3)` : logo complet dans « À propos » (thème clair ou sombre) et
    `<picture>` dans le README ;
  - `test(P4)` : le garde-fou de N3 passe ;
  - `fix(F1)` : les quatre scripts de publication détectent leur lancement avec
    `pathToFileURL` (Windows) ; test en ligne de commande ;
  - `docs(F2)` : `.github/whats-new/0.2.0.md` avec « Upgrading from Velin », qui
    remplace la section générique ; `0.1.2.md` supprimé ;
  - `docs(F3)` : fermer Velin avant le premier lancement de Celvrite (notes, README) ;
  - `docs(P5)` : six captures du README refaites ;
  - `docs(2)` : ROADMAP, CHANGELOG, ARCHITECTURE, HANDOVER.
- Version toujours **0.1.2** dans les fichiers de version (0.2.0 à l'étape de
  sortie).
- **Ne rien commencer d'autre** sans la validation d'EsyrisX.
- Livraison : `celvrite-0.2.0-etape-2-<hash>.bundle` (`origin/main..main` : commits
  de la 0.1.2 repris, étapes 1 et 2). Le développeur ne pousse jamais sur GitHub et
  ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 222 tests TS + 1 mesure ignorée, 143 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1 : échoué sous Windows (run 51334605311, corrigé par F1) ; étape 2 : non exécuté                                       |
| Compilation (CI, 3 systèmes)                 | non exécuté ; compilation Linux locale (debug) réussie                                                                        |
| Recette manuelle Windows                     | non faite (0.2.0)                                                                                                             |

Vérifié dans l'application compilée (Linux, Xvfb, WebDriver ; pas une recette) :
titre « demo.md - Celvrite », symbole et nom dans la barre, « About Celvrite » avec
`logo.svg` en thème clair et `logo-dark.svg` en sombre, favicon servi, export HTML.

## Non vérifié

- **Essai à blanc de `release.yml` : le job `assemble` échoue** tant que la version
  des fichiers est 0.1.2 (il n'y a plus de `.github/whats-new/0.1.2.md`) ; il passera
  au passage à 0.2.0. Les jobs `version` (garde-fou des images), `tests` et `build`
  ne sont pas concernés.
- F1 : sous Linux, l'ancien test passait ; la correction se vérifie dans la CI
  Windows.
- Icônes : `icon.icns` sur un Mac ; petites tailles de `icon.ico` (16 à 32 px,
  différentes d'un simple rendu du dessin) à juger à l'œil sous Windows.
- Installation à côté de Velin, reprise des données, puis désinstallation de Velin
  (recette Windows).

## Décisions en attente d'EsyrisX

- Étape de sortie de la 0.2.0 : version 0.2.0, renommage du dépôt, étiquette.
- SignPath, après la publication de la 0.2.0 : double authentification GitHub,
  formulaire de demande (`docs/SIGNPATH.md`) ; licence CC0-1.0 de `notify` à
  signaler.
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
node scripts/release-notes.mjs 0.2.0              # notes (modèle + .github/whats-new/<version>.md)
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
`celvrite_lib` avec un utilisateur normal. L'instance unique sous Linux demande un bus
D-Bus de session (`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, règles Git.
- `ARCHITECTURE.md` : « 0.2.0 : Celvrite » (renommage, migration, images, notes de
  version, scripts lancés par la CI) et « Pièges connus ».
- `ROADMAP.md` : « 0.2.0 : Celvrite » (décisions, étapes 1 et 2, limites).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
