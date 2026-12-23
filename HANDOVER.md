# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1 de la 0.3.0
(étude du format PMD existant et préparation), le 23/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.2.0 publiée** le 23/12/2026 (étiquette `v0.2.0`, recette Windows
  faite par EsyrisX, `main` = `edc9bbe`). Dépôt : `EsyrisX/Celvrite`. Rust 1.100.1
  figé par `rust-toolchain.toml`.
- En cours : **0.3.0, export vers le format PMD existant** (Portable Markdown,
  <https://portablemarkdown.com>, spécification 0.1 en brouillon), branche
  `feature/pmd`. Celvrite n'invente pas de format.
- **Étape 1** livrée, en attente de revue :
  - `docs(P1)` : `docs/PMD-ETUDE.md` (format, correspondance, options sans décision,
    polices, intégration, tests, risques, 9 questions) ; sources : `spec` au commit
    `aad68c6`, `pmd-rs` au commit `d2d8b89`, site ; aucune source inaccessible ;
  - `docs(P2)` : CHANGELOG (0.2.0 datée), ROADMAP (0.3.0 corrigée, sortie de la
    0.2.0, site après la 0.3.0, SignPath plus tard, problème des étiquettes) ;
  - `ci(P3)` : `scripts/check-tag-identity.mjs`, étape du travail `version` de
    `release.yml` (étiquette annotée, signataire EsyrisX, identité trouvée jamais
    affichée) ;
  - `docs(P4)` : `CLAUDE.md`, règle des étiquettes (demande d'EsyrisX) ;
  - `docs(1)` : ROADMAP, HANDOVER.
- **Aucun code d'export PMD ni dépendance nouvelle.** L'étape 2 attend les décisions
  d'EsyrisX (section 8 de `docs/PMD-ETUDE.md`).
- **Ne rien commencer d'autre** sans la validation d'EsyrisX.
- Livraison : `celvrite-0.3.0-etape-1-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 236 tests TS + 1 mesure ignorée, 143 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (0.3.0, étape 1)                                                                                                  |
| Compilation (CI, 3 systèmes)                 | non exécuté (0.3.0, étape 1)                                                                                                  |
| Recette manuelle Windows                     | 0.2.0 : faite par EsyrisX le 23/12/2026 ; 0.3.0 : non faite                                                                   |

## Non vérifié

- Étape P3 de `release.yml` : jamais exécutée sur GitHub (prochaine étiquette, ou essai
  sur une étiquette de test par la supervision) ; testée localement avec git.
- Étude PMD : section méta vide, emphase collée à une ponctuation, profil SVG (points
  marqués « à vérifier » dans `docs/PMD-ETUDE.md`).

## Décisions en attente d'EsyrisX

- Les 9 questions de `docs/PMD-ETUDE.md` (option d'implémentation, dépendance Git,
  polices, formules et diagrammes, images, notes, style, affichage de la version, CI).
- SignPath : plus tard, une fois que le projet aura un peu de visibilité
  (`docs/SIGNPATH.md` ; licence CC0-1.0 de `notify` à signaler). Site web : après la
  0.3.0.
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
node scripts/check-tag-identity.mjs <type> <nom> <adresse> [<étiquette>]  # P3 (release.yml)
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
`celvrite_lib` avec un utilisateur normal. L'instance unique sous Linux demande un bus
D-Bus de session (`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, règles Git.
- `ARCHITECTURE.md` : « 0.2.0 : Celvrite » (renommage, migration, images, notes de
  version, scripts lancés par la CI) et « Pièges connus ».
- `ROADMAP.md` : « 0.3.0 : export PMD » (décisions, étape 1, limites).
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
