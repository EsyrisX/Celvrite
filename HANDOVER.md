# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1 bis de la
0.1.1 (revue de l'étape 1), le 23/12/2026.

## État actuel

- **Velin 0.1.0 publiée** le 23/12/2026 :
  <https://github.com/EsyrisX/Velin/releases/tag/v0.1.0>. Étiquettes `v0.1.0` et
  `phase-7-validated` sur `853e27c` ; `main` = `853e27c` (dernière version publiée) ;
  la branche `version/0.1.0` garde l'état de la release. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **Branches** (`CLAUDE.md`, « Règles Git ») : une branche par version
  (`version/<X.Y.Z>`, créée par la supervision depuis `main`), `feature/<nom>` pour
  les grandes fonctionnalités ; la supervision pousse les bundles sur la branche de la
  version ; `main` n'avance qu'à la sortie d'une version.
- **0.1.1 (maintenance), étape 1** livrée, en attente de revue, de CI et de recette
  (branche `version/0.1.1`) :
  - `docs(E1)` : règles Git par version dans `CLAUDE.md` (demande d'EsyrisX) ; mentions
    de la branche `revue` retirées hors historique ; `CONTRIBUTING.md` : pull requests
    vers la branche de la prochaine version ;
  - `docs(E2)` : CHANGELOG (0.1.0 datée du 2026-12-23, entrée « 0.1.1 - non
    publiée ») ; ROADMAP (phase 7 validée, section « Après la v0.1.0 ») ;
  - `ci(E3)` : paquets Linux construits sur `ubuntu-22.04` (glibc 2.35), vérifiés par
    `scripts/check-glibc.sh` ; notes de version et README corrigés ;
  - `docs(1)` : HANDOVER.
- **Étape 1 bis** (revue de l'étape 1, `a385591`) livrée, en attente de revue et de
  CI :
  - `fix(F1)` : `tests/check-glibc.test.ts` plantait sous Windows à la collecte (CI de
    `version/0.1.1`, run 51275293502, « ENOENT: copyfile 'D:\bin\ls' ») : le corps
    d'un `describe.runIf` est exécuté même quand le bloc est sauté. Préparation dans
    `beforeAll`, nettoyage dans `afterAll`. Nouveau test
    `tests/conditional-describe.test.ts` : dans tous les fichiers de tests, le corps
    d'un `describe.runIf` / `describe.skipIf` ne contient que des déclarations sans
    appel et des appels à `it`, `test`, `describe` et aux crochets (il échouait sur
    l'ancien fichier ; aucun autre fichier n'avait le défaut) ;
  - `docs(1bis)` : HANDOVER.
- Version toujours **0.1.0** dans `package.json`, `Cargo.toml` et `tauri.conf.json` :
  le passage à 0.1.1 se fait à l'étape de sortie.
- **Ne rien commencer d'autre** sans la validation d'EsyrisX.
- Livraison : `velin-0.1.1-etape-1bis-<hash>.bundle` (`origin/main..main` : étapes 1 et
  1 bis). Le développeur
  ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 177 tests TS + 1 mesure ignorée (dont les 3 de `check-glibc`, exécutés), 138 tests Rust, clippy (Linux, cible Windows), fmt ; actionlint et shellcheck |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1 : échoué sous Windows (run 51275293502, F1) ; étape 1 bis : non exécuté                                                                                                     |
| Compilation (CI, 3 systèmes)                 | non exécuté ; `release.yml` modifié (job Linux), pas encore exécuté                                                                                                                 |
| Recette manuelle Windows                     | non faite (0.1.1) ; aucun changement de l'application                                                                                                                               |

## glibc des paquets Linux (E3)

Images Ubuntu de GitHub au 23/12/2026 : `ubuntu-latest` = 26.04 (migration terminée
le 19/11/2026), `ubuntu-24.04`, et `ubuntu-22.04`, la plus ancienne, dépréciée
(interruptions programmées dès le 23/03/2027, retrait le 17/04/2027). Le job Linux de
construction passe sur `ubuntu-22.04` (glibc 2.35).

Méthode (`scripts/check-glibc.sh`, aussi lancé par `release.yml`) : extraire le paquet
(`dpkg-deb -x`, `bsdtar -xf`, `--appimage-extract`), puis pour chaque ELF relever les
versions `GLIBC_x.y` demandées avec `readelf -V --wide`, sans les références `WEAK`
(que le chargeur n'exige pas) ; la plus haute est la glibc minimale.

- Garanti par construction : rien de ce qui est construit sur Ubuntu 22.04 n'exige
  plus que sa glibc, 2.35 (et le script fait échouer la publication au-delà).
- Mesuré en local, construction Ubuntu 24.04 (pas d'Ubuntu 22.04 disponible ici : ni
  Docker ni chroot utilisables) : `.deb` et `.rpm` 2.34, AppImage 2.38 (bibliothèques
  embarquées). Les références 2.39 du programme (`pidfd_spawnp`, `pidfd_getpid`, de
  Rust) sont faibles.
- **Valeur exacte sur Ubuntu 22.04 : non mesurée ici** ; elle s'affichera dans le
  résumé du job Linux au premier lancement de `release.yml` (au plus 2.35).

## Points à vérifier (suggestions pour la supervision)

- Premier lancement manuel de `release.yml` (Actions > Release > Run workflow, sur
  `version/0.1.1`) : job « Installateurs (ubuntu-22.04) » vert, ligne « Paquets Linux :
  glibc … au minimum (limite 2.35) » dans le résumé du job ; dépendances de Tauri
  installées sans erreur sur 22.04.
- Si possible : AppImage lancée sur une distribution à glibc 2.35 (Ubuntu 22.04).
- `CLAUDE.md` : nouvelles règles Git conformes à la demande d'EsyrisX.

## Décisions en attente d'EsyrisX

- Avant le 23/03/2027 : passer le job Linux à `ubuntu-24.04` (glibc 2.39) ou garder
  une base 22.04 autrement (conteneur) ; à décider avant les interruptions.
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
sh scripts/check-glibc.sh 2.35 <paquets>          # glibc minimale des paquets Linux
node scripts/check-release-version.mjs v0.1.1     # étiquette = version (à la sortie)
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, règles Git (une
  branche par version).
- `CONTRIBUTING.md` : la même méthode, en anglais, pour les contributeurs.
- `ARCHITECTURE.md` : « Phase 7, étape 5 » (publication, paquets Linux et glibc) et
  « Pièges connus ».
- `ROADMAP.md` : « Après la v0.1.0 » (0.1.1, 0.2.0 export PMD, site web, SignPath).
