# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 5 de la phase 7
(publication automatisée de la `v0.1.0`), le 22/12/2026.

## État actuel

- Base : `origin/main` = `35bfca2` (phase 7, étapes 1 à 4 validées par la recette).
  Dernière étiquette : `phase-6-validated` (`a895002`). Rust 1.100.1 figé par
  `rust-toolchain.toml`. Dépôt renommé `EsyrisX/Velin` par EsyrisX (l'ancienne adresse
  redirige).
- **Phase 7, étape 5** livrée, en attente de revue, de CI et de recette :
  - `chore(R1)` : nouvelle adresse <https://github.com/EsyrisX/Velin> partout, sauf les
    mentions historiques ; test qui interdit l'ancienne adresse ;
  - `ci(R2)` : `.github/workflows/release.yml`, brouillon de release sur étiquette
    `v*`, jamais publié automatiquement ;
  - `docs(R3)` : modèle des notes de version `.github/release-notes.md` (anglais) ;
  - `docs(R4)` : entrée « 0.1.0 - non publiée » du CHANGELOG ;
  - `docs(5)` : ROADMAP, ARCHITECTURE, HANDOVER.
- **Ne pas commencer l'étape 6** (SignPath) sans la validation d'EsyrisX.
- Livraison : `velin-phase7-etape-5-<hash>.bundle` (`origin/main..main`). Le développeur
  ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 165 tests TS + 1 mesure ignorée, 138 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (phase 7, étape 5) ; `release.yml` n'a jamais tourné sur GitHub                                                   |
| Compilation (CI, 3 systèmes)                 | non exécuté ; `.deb`, `.rpm` et AppImage construits en local (release)                                                        |
| Recette manuelle Windows                     | non faite (phase 7, étape 5)                                                                                                  |

## Le workflow de publication en bref

`version` (étiquette = version des trois fichiers) → `tests` (comme `ci.yml`) →
`build` (tauri-action v1.0.1, construction seule) → `assemble` (liste exacte des
7 fichiers, `SHA256SUMS.txt`, notes) → `draft` (étiquette seulement :
`gh release create --draft`, « Velin <version> »). Lancement manuel : tout sauf
`draft`, résultat dans l'artefact `velin-release`. Détails : `ARCHITECTURE.md`,
« Phase 7, étape 5 ».

Vérifié par le développeur : `actionlint` 1.7.12 + `shellcheck` sans remarque (deux
workflows) ; empreintes des actions relevées par `git ls-remote` ; noms des fichiers
Linux par une construction locale ; scripts de `assemble` et `draft` simulés en local
(avec les vrais paquets Linux et des fichiers factices pour Windows et macOS) ;
étiquette `v0.1.1` refusée, fichier en trop refusé.

**Non vérifié** : toute exécution sur GitHub (permissions réelles, `gh release
create`, envoi des fichiers) ; construction macOS universelle et nom du `.dmg`
(`Velin_0.1.0_universal.dmg`, d'après la convention de Tauri) ; un nom différent fait
échouer `assemble` avant toute publication.

## Pour publier la v0.1.0 (EsyrisX)

1. Essai : Actions > Release > Run workflow (sur la branche de la version) ; télécharger
   l'artefact `velin-release` (installateurs, `SHA256SUMS.txt`, `release-notes.md`).
2. Pousser l'étiquette `v0.1.0` sur le commit validé : le brouillon apparaît dans
   Releases.
3. Recette Windows sur les installateurs du brouillon (installation propre, mise à
   jour depuis MarkLite, non-régression).
4. Poser la date dans `CHANGELOG.md` (« 0.1.0 - JJ/MM/AAAA ») par un commit, si
   souhaité avant la publication (l'étiquette ne bouge pas : ce commit vient après).
5. Publier le brouillon à la main.

## Points à vérifier en recette (suggestions pour la supervision)

- **« À propos de Velin »** : le lien du dépôt ouvre <https://github.com/EsyrisX/Velin>.
- **Installateurs du brouillon** : `.exe` (langue de Windows), MSI en-US et fr-FR ;
  éditeur « EsyrisX » ; `Get-FileHash` égal à la ligne de `SHA256SUMS.txt`.
- **Notes du brouillon** : titre « Velin 0.1.0 », tableau des fichiers, SmartScreen,
  Gatekeeper, vérification SHA-256, mise à jour depuis MarkLite ; les liens vers
  `CHANGELOG.md` et `README.md` (figés sur `v0.1.0`) s'ouvrent.
- **Mise à jour depuis MarkLite** : fichiers récents et copies de récupération repris,
  réglages par défaut, MarkLite désinstallable ensuite.

## Décisions en attente d'EsyrisX

- Date de la 0.1.0 dans le CHANGELOG (commit avant ou après la publication).
- Toujours ouvertes : différer le langage du mode brut ; second dictionnaire à la
  demande ; captures Windows ; textes en français dans les installateurs ; termes
  « Source mode » et « Formatted mode » ; phrase de `CLAUDE.md` sur `src/i18n/fr.ts` ;
  HTML brut à l'export ; PDF sous Linux et macOS ; K3 ; « Décider plus tard » ; E2 ;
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
actionlint                                        # workflows (go install github.com/rhysd/actionlint/cmd/actionlint@latest)
node scripts/check-release-version.mjs v0.1.0     # étiquette = version
node scripts/release-files.mjs 0.1.0 <dossier>    # liste exacte + SHA256SUMS.txt
node scripts/release-notes.mjs 0.1.0              # notes de version
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, Git.
- `CONTRIBUTING.md` : la même méthode, en anglais, pour les contributeurs.
- `ARCHITECTURE.md` : « Phase 7, étape 5 » (publication) et « Pièges connus »
  (tauri-action sans `tagName`, liste exacte des fichiers, tests de `release.yml`
  identiques à `ci.yml`).
- `ROADMAP.md` : phase 7 (étape 5 : décisions, tâches, limites ; plan 7.4).
