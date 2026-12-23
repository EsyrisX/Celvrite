# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 3 de la 0.2.0
(préparation de la sortie), le 23/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). Versions publiées sous l'ancien nom : 0.1.0 et 0.1.1 (étiquette
  `v0.1.1` = `main` = `d1327e9`) ; la 0.1.2 est abandonnée, son contenu est repris.
- Branche `version/0.2.0` (`23d35bc` après la revue des étapes 1 et 2 : CI verte sur
  les trois systèmes, essai à blanc avec 7 installateurs construits). Rust 1.100.1
  figé par `rust-toolchain.toml`.
- **Étape 3** livrée, en attente de revue :
  - `chore(S1)` : version **0.2.0** dans les quatre fichiers de version ;
  - `docs(S2)` : entrée « 0.2.0 (non publiée) » du CHANGELOG relue et complétée
    (date posée après la publication) ;
  - `test(S3)` : notes de la 0.2.0 relues (texte inchangé) ; test des liens vers
    `EsyrisX/Celvrite`, des ancres du README et des fichiers cités ;
  - `docs(3)` : ROADMAP, HANDOVER.
- Suite (EsyrisX) : renommer le dépôt `EsyrisX/Velin` → `EsyrisX/Celvrite`, pousser
  `version/0.2.0`, essai à blanc si voulu, étiquette `v0.2.0` (brouillon de
  publication), recette Windows, publication manuelle ; puis date du CHANGELOG et
  `main` = `v0.2.0`.
- **Ne rien commencer d'autre** sans la validation d'EsyrisX.
- Livraison : `celvrite-0.2.0-etape-3-<hash>.bundle` (`origin/main..main` : commits
  de la 0.1.2 repris, étapes 1 à 3). Le développeur ne pousse jamais sur GitHub et ne
  crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 1 226 tests TS + 1 mesure ignorée, 143 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | étapes 1 et 2 : réussi (revue) ; étape 3 : non exécuté                                                      |
| Compilation (CI, 3 systèmes)                 | étapes 1 et 2 : réussi (essai à blanc, 7 installateurs 0.1.2) ; étape 3 : non exécuté                       |
| Recette manuelle Windows                     | non faite (0.2.0)                                                                                           |

## Non vérifié

- Liens des notes : valides une fois le dépôt renommé et l'étiquette `v0.2.0` posée.
- Job `assemble` de `release.yml` en 0.2.0 (attendu vert : notes générées en local).
- Icônes : `icon.icns` sur un Mac ; petites tailles de `icon.ico` à juger à l'œil
  sous Windows.
- Installation à côté de Velin, reprise des données, puis désinstallation de Velin
  (recette Windows).

## Décisions en attente d'EsyrisX

- Sortie de la 0.2.0 : renommage du dépôt, étiquette `v0.2.0`, recette, publication.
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
- `ROADMAP.md` : « 0.2.0 : Celvrite » (décisions, étapes 1 à 3, limites).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
