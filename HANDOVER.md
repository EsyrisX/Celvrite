# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1 de la 0.2.0
(renommage en Celvrite, sauf les images), le 23/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (décision d'EsyrisX du 23/12/2026 : l'ancien nom,
  Velin, est déjà utilisé par un autre éditeur Markdown). Versions publiées sous
  l'ancien nom : 0.1.0 et 0.1.1 (étiquette `v0.1.1` = `main` = `d1327e9`) ; la 0.1.2
  est abandonnée (jamais publiée), son contenu est repris dans la 0.2.0.
- Branche `version/0.2.0`, créée par la supervision sur `9536162`. Le dépôt sera
  renommé `EsyrisX/Velin` → `EsyrisX/Celvrite` par EsyrisX juste avant la sortie.
  Rust 1.100.1 figé par `rust-toolchain.toml`.
- **0.2.0, étape 1** livrée, en attente de revue, de CI et de recette :
  - `feat(N1)` : nom et identifiant (productName, `io.github.esyrisx.celvrite`,
    paquet npm et crate `celvrite` / `celvrite_lib`, fenêtre, association
    `Celvrite.Markdown`, `celvrite.log`, `celvrite.settings`, `.celvrite-tmp`, textes
    fr / en, installateurs `Celvrite_<version>_…`, paquets `celvrite`, notes, README,
    CONTRIBUTING, TRADEMARKS, `docs/SIGNPATH.md`, adresse du dépôt) ;
    `tests/name.test.ts` ;
  - `feat(N2)` : migration depuis Velin, et toujours depuis MarkLite (`LEGACY`, le
    plus récent qui existe, un marqueur par ancien identifiant) ; 13 tests Rust ;
    notes « Upgrading from Velin » (réglages remis à zéro une fois) ;
  - `feat(N3)` : symbole + nom en texte dans la barre, « À propos » et le README ;
    garde-fou `scripts/check-brand-name.mjs` dans `release.yml` ; liste du pack ;
  - `docs(N4)` : CHANGELOG (entrée 0.2.0, la 0.1.2 en fait partie), `CLAUDE.md`,
    ARCHITECTURE, ROADMAP (décisions, étape, limites), HANDOVER.
- Version toujours **0.1.2** dans les fichiers de version (0.2.0 à l'étape de sortie,
  avec `.github/whats-new/0.1.2.md` renommé en `0.2.0.md`).
- **Ne rien commencer d'autre** sans la validation d'EsyrisX (étape 2 : nouveau pack
  d'identité).
- Livraison : `celvrite-0.2.0-etape-1-<hash>.bundle` (`origin/main..main` : depuis
  `d1327e9`, donc aussi les commits de la 0.1.2 repris). Le développeur ne pousse
  jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 209 tests TS + 1 mesure ignorée, 143 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (0.2.0, étape 1)                                                                                                  |
| Compilation (CI, 3 systèmes)                 | non exécuté ; compilation Rust locale (debug) réussie                                                                         |
| Recette manuelle Windows                     | non faite (0.2.0)                                                                                                             |

## Non vérifié

- Application compilée non lancée après le renommage (ni sous Linux ni sous Windows) :
  fenêtre, « À propos », journal `celvrite.log`, migration réelle depuis un dossier
  Velin ou MarkLite (seuls les tests Rust la couvrent).
- Noms des installateurs `Celvrite_…` : déduits du format de tauri-bundler 2.11.1
  (productName dans les noms de fichiers, paquets en kebab-case), le même qui a
  produit les noms réels de Velin ; aucune construction faite ici.
- Installation à côté de Velin, puis désinstallation de Velin (Windows) :
  association des fichiers, raccourcis.
- Symbole bleu et vert sur le thème sombre de GitHub (en-tête du README) : lisible,
  mais la partie bleue est peu contrastée (déjà noté en 7.3).

## Points à vérifier (suggestions pour la supervision)

- CI : le job « version » d'un essai à blanc de `release.yml` affiche deux
  avertissements (logos) et continue ; une étiquette serait refusée tant que les
  logos ne sont pas remplacés.
- Recette : premier lancement de Celvrite avec Velin installé : fichiers récents et
  copies de récupération repris, réglages par défaut, Velin intact ; second lancement :
  rien de recopié.

## Décisions en attente d'EsyrisX

- Étape 2 : nouveau pack d'identité (liste dans ROADMAP, « 0.2.0 : Celvrite »).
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
node scripts/check-brand-name.mjs [--warn]        # images sans l'ancien nom
node scripts/release-notes.mjs 0.1.2              # notes (modèle + .github/whats-new/<version>.md)
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
`celvrite_lib` avec un utilisateur normal. L'instance unique sous Linux demande un bus
D-Bus de session (`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, règles Git.
- `ARCHITECTURE.md` : « 0.2.0 : Celvrite » (renommage, migration, images en attente)
  et « Pièges connus ».
- `ROADMAP.md` : « 0.2.0 : Celvrite » (décisions, pack attendu) et « Après la
  v0.1.0 ».
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
