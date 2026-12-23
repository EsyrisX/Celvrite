# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 de la 0.1.1
(préparation de la sortie), le 23/12/2026.

## État actuel

- **Velin 0.1.0 publiée** le 23/12/2026 :
  <https://github.com/EsyrisX/Velin/releases/tag/v0.1.0>. Étiquettes `v0.1.0` et
  `phase-7-validated` sur `853e27c` ; `main` = `853e27c` (dernière version publiée) ;
  la branche `version/0.1.0` garde l'état de la release. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **Branches** (`CLAUDE.md`, « Règles Git ») : une branche par version
  (`version/<X.Y.Z>`), `feature/<nom>` pour les grandes fonctionnalités ; la
  supervision pousse les bundles sur la branche de la version ; `main` n'avance qu'à
  la sortie d'une version.
- **0.1.1 (maintenance)**, branche `version/0.1.1` :
  - étapes 1 et 1 bis validées par la revue (`e30f3b0` : règles Git par version,
    documents après la sortie, paquets Linux sur `ubuntu-22.04`, test sauté qui
    plantait sous Windows) ; CI et essai à blanc de `release.yml` réussis ;
  - **étape 2, préparation de la sortie**, livrée, en attente de revue, de CI et de
    recette :
    - `chore(S1)` : version 0.1.1 dans `package.json`, `Cargo.toml`, `Cargo.lock` et
      `tauri.conf.json` ; le test de concordance couvre aussi `Cargo.lock` ;
    - `docs(S2)` : entrée « 0.1.1 - non publiée » complète du CHANGELOG ;
    - `docs(S3)` : notes de version génériques ; nouveautés de chaque version dans
      `.github/whats-new/<X.Y.Z>.md` (0.1.0 et 0.1.1), obligatoires pour publier ;
    - `docs(S4)` : configuration Linux minimale exacte, paquet par paquet (glibc 2.34
      pour `.deb` et `.rpm`, 2.35 pour l'AppImage), vérifiée par `release.yml`
      contre une limite propre à chaque paquet ;
    - `docs(2)` : ROADMAP, HANDOVER ;
    - `docs(S5)` : logo du README selon le thème du visiteur (`<picture>` :
      `logo-dark.svg` en sombre, `logo.svg` en clair et en repli).
- **Ne rien commencer d'autre** sans la validation d'EsyrisX.
- Livraison : `velin-0.1.1-etape-2-<hash>.bundle` (`origin/main..main` : étapes 1,
  1 bis et 2). Le développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 185 tests TS + 1 mesure ignorée, 138 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint   |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1 bis : réussi (`version/0.1.1` = `e30f3b0`) ; étape 2 : non exécuté                                                      |
| Compilation (CI, 3 systèmes)                 | étape 1 bis : essai à blanc de `release.yml` réussi ; étape 2 : non exécuté (deux limites glibc au lieu d'une, nouvelles notes) |
| Recette manuelle Windows                     | non faite (0.1.1) ; l'application ne change pas, seulement son numéro de version                                                |

## Pour publier la v0.1.1 (EsyrisX)

1. Essai à blanc : Actions > Release > Run workflow sur `version/0.1.1` ; l'artefact
   `velin-release` contient les 7 installateurs `Velin_0.1.1_…`, `SHA256SUMS.txt` et
   `release-notes.md` (« What's new in 0.1.1 ») ; le résumé du job Linux affiche
   glibc 2.34 (`.deb`, `.rpm`) et 2.35 (AppImage).
2. `main` avancée sur la branche de la version par la supervision, après la recette
   (règle de `CLAUDE.md`).
3. Étiquette `v0.1.1` : le brouillon « Velin 0.1.1 » apparaît dans Releases.
4. Recette sur les installateurs du brouillon, puis publication à la main.
5. Date dans `CHANGELOG.md` (« 0.1.1 - AAAA-MM-JJ ») par un commit après la
   publication.

## Points à vérifier (suggestions pour la supervision)

- README sur GitHub, thème clair puis sombre (Paramètres > Appearance) : le mot
  « Velin » du logo est lisible dans les deux.

- Notes du brouillon : « Velin 0.1.1: a lightweight desktop Markdown editor… », section
  « What's new in 0.1.1 » (version de maintenance), configuration Linux par paquet,
  « Upgrading from an earlier version » ; aucune mention de première publication.
- Mise à jour depuis la 0.1.0 (Windows, `.exe` puis `.msi`) : installation par-dessus,
  réglages, fichiers récents et copies de récupération gardés ; « À propos » affiche
  0.1.1 ; Paramètres Windows > Applications : une seule entrée Velin, version 0.1.1.

## Décisions en attente d'EsyrisX

- Avant le 23/03/2027 : passer le job Linux à `ubuntu-24.04` (glibc 2.39) ou garder
  une base 22.04 autrement (conteneur).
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
node scripts/check-release-version.mjs v0.1.1     # étiquette = version
node scripts/release-notes.mjs 0.1.1              # notes (modèle + .github/whats-new/0.1.1.md)
sh scripts/check-glibc.sh 2.34 <.deb> <.rpm>      # glibc minimale des paquets Linux
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, règles Git (une
  branche par version).
- `CONTRIBUTING.md` : la même méthode, en anglais, pour les contributeurs.
- `ARCHITECTURE.md` : « Phase 7, étape 5 » (publication, paquets Linux et glibc, notes
  de version) et « Pièges connus » (rien d'exécuté dans un `describe` conditionnel).
- `ROADMAP.md` : « Après la v0.1.0 » (0.1.1, 0.2.0 export PMD, site web, SignPath).
