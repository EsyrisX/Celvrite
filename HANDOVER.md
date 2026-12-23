# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 de la 0.1.2
(correction de la revue et sortie de la version de documentation), le 23/12/2026.

## État actuel

- **Velin 0.1.0 et 0.1.1 publiées** le 23/12/2026 (étiquette `v0.1.1` = `main` =
  `d1327e9`). Une branche par version (`version/0.1.0`, `version/0.1.1`,
  `version/0.1.2`) ; `main` = dernière version publiée. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **0.1.2, étape 1** validée par la revue (`1a21912`, branche `version/0.1.2`). Rien
  n'est signé : elle prépare la demande à SignPath Foundation.
  - `docs(G1)` : CHANGELOG, 0.1.1 datée du 2026-12-23, entrée « 0.1.2 - non
    publiée » ;
  - `docs(G2)` : section « Code signing policy » du README (statut « planned »,
    phrase d'attribution exacte, rôles tenus par EsyrisX, approbation manuelle,
    construction par `release.yml`), liée depuis l'avertissement SmartScreen ; section
    du même titre dans les notes de version ; paragraphe « aucune version publiée »
    de l'installation remplacé ;
  - `docs(G3)` : section « Privacy » du README, vérifiée dans le code et figée par
    `tests/privacy.test.ts` ;
  - `docs(G4)` : sous-section « Uninstalling » (trois systèmes, dossiers de données) ;
  - `docs(G5)` : `docs/SIGNPATH.md` (conditions, démarches d'EsyrisX, changements
    futurs de `release.yml`) ;
  - `docs(1)` : ROADMAP, HANDOVER, ARCHITECTURE.
- **0.1.2, étape 2** livrée, en attente de revue, de CI et de recette :
  - `fix(H1)` : paquet `.rpm` nommé `velin` dans « Uninstalling » (`dnf`, `zypper`) ;
    test qui compare les noms cités au nom produit par Tauri (productName en
    kebab-case, d'après tauri-bundler 2.11.1, `linux/debian.rs` et `linux/rpm.rs`) ;
  - `chore(H2)` : version **0.1.2** dans les quatre fichiers, CHANGELOG complet,
    `.github/whats-new/0.1.2.md` (version de documentation, installateurs pas encore
    signés), `docs/SIGNPATH.md` : demande après la publication de la 0.1.2 ;
  - `docs(2)` : ROADMAP, HANDOVER.
- **Ne rien commencer d'autre** sans la validation d'EsyrisX.
- Livraison : `velin-0.1.2-etape-2-<hash>.bundle` (`origin/main..main` : étapes 1 et
  2). Le développeur
  ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 202 tests TS + 1 mesure ignorée, 138 tests Rust, clippy (Linux, cible Windows), fmt |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1 : réussi (revue) ; étape 2 : non exécuté                                                                 |
| Compilation (CI, 3 systèmes)                 | non exécuté (étape 2 : numéro de version seulement)                                                              |
| Recette manuelle Windows                     | v0.1.1 : faite le 23/12/2026 ; 0.1.2 : non faite (documentation seulement)                                       |

## Confidentialité : ce qui a été vérifié (G3)

- CSP de l'application : `default-src 'self'`, images `'self' data: blob: asset:`,
  `connect-src` limité à l'IPC de Tauri ; aucune adresse distante (images distantes
  jamais chargées, cadre à leur place).
- Permissions (`capabilities/`) : aucun greffon réseau (ni http, ni opener, ni shell,
  ni updater) ; un clic sur un lien n'ouvre rien (mode formaté : `preventDefault` ;
  garde de navigation Rust qui refuse toute page hors de l'application).
- Rust : aucun client HTTP dans `Cargo.toml`, aucune socket dans `src-tauri/src`.
  `reqwest` figure dans `Cargo.lock` mais n'est compilé que pour Android et iOS
  (dépendance conditionnelle de Tauri), pas pour Windows, Linux ni macOS
  (`cargo tree -i reqwest --target …`).
- Front : aucun `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`
  ni `window.open` dans `src/`. Export HTML : aucune ressource distante, CSP
  `default-src 'none'` dans le fichier.
- **Exception décrite** : l'installateur Windows télécharge le runtime WebView2 chez
  Microsoft s'il manque (réglage par défaut de Tauri, `downloadBootstrapper`).
- Le journal local peut contenir des noms et chemins de fichiers, jamais de texte de
  document (dit dans le README).

## Points à vérifier (suggestions pour la supervision)

- README sur GitHub : sections « Code signing policy », « Privacy » et
  « Uninstalling » ; liens internes (`#code-signing-policy`, `#privacy`,
  `#uninstalling`).
- Désinstallation (recette, Windows) : le désinstalleur du `.exe` propose bien de
  supprimer les données ; dossiers `%APPDATA%\io.github.esyrisx.velin` et
  `%LOCALAPPDATA%\io.github.esyrisx.velin`. macOS : dossiers non vérifiés (pas de
  Mac).
- Notes du brouillon de la 0.1.2 : « What's new in 0.1.2 » (version de
  documentation), section « Code signing policy ».

## Décisions en attente d'EsyrisX

- **SignPath**, après la publication de la 0.1.2 : double authentification GitHub,
  formulaire de demande
  (`docs/SIGNPATH.md`) ; signaler la licence CC0-1.0 de `notify`. Plus tard : secret
  `SIGNPATH_API_TOKEN` (premier secret autre que `GITHUB_TOKEN`), signature de
  `velin.exe` dans l'installateur NSIS ou des installateurs seuls.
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
node scripts/release-notes.mjs 0.1.1              # notes (modèle + .github/whats-new/<version>.md)
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, règles Git (une
  branche par version).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et ce qui reste à faire.
- `ARCHITECTURE.md` : « Phase 7, étape 5 » (publication) et « Pièges connus ».
- `ROADMAP.md` : « Après la v0.1.0 ».
