# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.5.1, étape 3 (interface des
mises à jour), le 30/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.5.0 publiée** le 29/12/2026 (export PDF sur les trois systèmes ;
  étiquette `v0.5.0`, `fb478dd`). Dépôt : `EsyrisX/Celvrite`. Historique réécrit le
  28/12/2026 (anonymat) : tout clone antérieur est périmé. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.5.1, mises à jour au lancement, avec accord**, branche
  `version/0.5.1`. Étude (`21aeb26`) et étape 2, cœur Rust (`0da03e0`, CI
  52706908354 verte), acceptées. Textes de la question validés (français et anglais).
- **Étape 3 (interface) livrée, en attente de revue**, puis recette Windows écrite par
  la supervision :
  - `feat(UF1)` : `update_open_page`, page de la release ouverte par Rust dans le
    navigateur (aucune adresse venue du front, aucune permission front) ;
  - `feat(UF2)` : réglage `updates`, version ignorée à part, question HTML à trois
    réponses, même choix et même texte dans les Paramètres ;
  - `feat(UF3)` : contrôleur `src/state/updates.ts`, bandeaux, « Mettre à jour et
    redémarrer » par les questions de fermeture, `Workspace.reopenWindow`, README
    (Privacy, mises à jour, désactivation) ;
  - `docs(UF4)` : CHANGELOG, ROADMAP (Distribution, revue d'optimisation après la
    0.6.0), ARCHITECTURE, HANDOVER.
- **Avec l'accord de l'utilisateur, Celvrite interroge maintenant GitHub** : la clé
  publique est encore celle d'essai et `latest.json` n'est pas publié (étape 4) ; une
  vérification aujourd'hui échoue en silence (journal) ou trouve « à jour ».
- `release.yml` et la clé : intouchés (étape 4).
- Livraison : `celvrite-0.5.1-etape-3-<hash>.bundle`, plage
  `origin/version/0.5.1..main`. Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` ; `cargo test --locked` avec `pmd` ; clippy Linux et cible Windows ; fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.1 étape 3 : non exécuté (étape 2 : réussi, 52706908354)                                                                                |
| Compilation (CI, 3 systèmes)                 | 0.5.1 étape 3 : non exécuté                                                                                                                |
| Recette manuelle Windows                     | 0.5.1 étape 3 : à écrire par la supervision après la revue                                                                                 |

## Mesures (étape 3)

- Paquet initial du front : 407 → 412 Ko non compressés (contrôleur, bandeau,
  question, textes) ; Milkdown toujours chargé à part.
- Binaire Rust : changement mineur (une commande) ; mesure de l'étape 2 toujours
  valable (13 466 264 octets, glibc 2.34).

## Non vérifié

- Interface réelle (question, bandeaux, Paramètres, questions de fermeture avant
  l'installation) : recette Windows à venir ; tests du front par injection et jsdom
  seulement.
- Ouverture du navigateur depuis l'AppImage et sous macOS (aucun essai à la main) ;
  sous Windows par `explorer.exe`, à la recette.
- Installation réelle et redémarrage (NSIS, AppImage, macOS) : essai de bout en bout
  (étape 5, dépôt et clé d'essai).

## Prochaine version

- **0.6.0** (décision d'EsyrisX, 29/12/2026) : diagrammes Mermaid et formules KaTeX
  dans le nouveau PDF (images PNG, D7) ; coloration du code à étudier. Commence par une
  étude sans code.

## Décisions en attente d'EsyrisX

- **0.5.1 : la vraie clé** : EsyrisX la génère et pose les secrets (procédure pas à
  pas, chapitre 2.4 de l'étude), puis donne le texte de la clé publique (étape 4).
- **Page de la release** : ouverte par Rust avec le programme du système (aucun
  greffon `opener`). Autre choix possible : afficher l'adresse seulement, à copier.
- **Version ignorée en mise à jour automatique** : téléchargée quand même (seul le
  bandeau est retenu). Autre choix : transmettre la version ignorée à Rust.
- **Écart prudent de P1** : un contour vide avec opacité, remplissage et trait est
  refusé par Celvrite (texte alternatif) alors que `pmd-layout` pourrait le dessiner.
- **« Imprimer… » d'un PMD** : désactivé avec sa raison. À confirmer.
- **Phrases des refus** : 16 codes de l'outil ont leur phrase ; les autres montrent le
  code et le message anglais de l'outil.
- Trait d'union conditionnel (U+00AD) refusé par l'export PMD et le PDF.
- Après la 0.6.0 (voir `ROADMAP.md`, « Distribution » et « Pour la suite ») : winget et
  AUR, revue d'optimisation (étude avec mesures d'abord), mode formaté pour les PMD,
  aperçu cliquable, images dans un PMD, droite à gauche, émojis et CJK, SignPath plus
  tard.
- Toujours ouvertes : différer le langage du mode brut ; captures Windows ; textes en
  français dans les installateurs ; termes « Source mode » et « Formatted mode » ;
  phrase de `CLAUDE.md` sur `src/i18n/fr.ts` (il y a aussi `en.ts`) ; HTML brut à
  l'export ; K3 ; « Décider plus tard » ; E2 (phase 2) ; édition d'un lien existant ;
  curseur avant un « . » final.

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
node scripts/check-pinned-actions.mjs             # N2 (0.4.2) : actions épinglées (aussi dans pnpm check)
pnpm tauri icon assets/brand/icon-1024.png        # icônes PNG, puis copier icon.ico et icon.icns du pack
node scripts/check-brand-name.mjs [--warn]        # images sans l'ancien nom
node scripts/release-notes.mjs 0.5.0              # notes (modèle + .github/whats-new/<version>.md)
cargo test --locked update::                       # UP2 (0.5.1) : mises à jour contre des serveurs locaux (dans src-tauri)
pnpm vitest run tests/updates.test.ts tests/update-banner-dom.test.ts tests/update-consent-dom.test.ts  # UF2, UF3 (0.5.1)
node scripts/release-files.mjs check <dossier>    # R1 (0.5.0) : 7 noms stables, SHA256SUMS.txt
node scripts/release-files.mjs stable 0.5.0 Linux <dossier> <fichiers>  # R1 : renommage (job build)
node scripts/check-tag-identity.mjs <type> <nom> <adresse> [<étiquette>]  # P3 (release.yml)
node scripts/pmd-edit-fixtures.mjs                # C4 (0.4.0) : fichiers fabriqués de tests/fixtures/pmd-edit/
PMD_BIN=/chemin/pmd cargo test --locked pmd_file  # aperçu comparé à pmd svg (dans src-tauri)
PMD_BIN=/chemin/pmd cargo test --locked pmd_save_tests  # E4 : fichiers écrits, pmd check et pmd pdf
cargo build --release --locked --features tauri/custom-protocol  # binaire réel, avec dist/ (dans src-tauri)
objdump -T target/release/celvrite | grep GLIBC_2.3  # G1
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
- `ROADMAP.md` : « 0.5.0 » (décisions D1 à D11, étapes, limites) et « 0.4.0 :
  modifier les fichiers PMD ».
- `ARCHITECTURE.md` : « Format PMD (0.3.0) » et « Modification des fichiers PMD
  (0.4.0) » (`pmd_file.rs`, sécurité de l'aperçu, flux des commandes, enregistrer un
  PMD, défense en profondeur, compatibilité glibc 2.34, exports d'un PMD ouvert) ;
  « Dictionnaires à la demande ».
- `docs/PMD-ETUDE.md` : étude du format PMD et questions pour EsyrisX.
- `docs/PMD-EDITION-ETUDE.md` : étude de la modification des fichiers PMD (0.4.0),
  questions pour EsyrisX (section 10).
- `docs/PDF-TROIS-SYSTEMES-ETUDE.md` : étude de l'export PDF par `pmd-layout`
  (0.5.0), décisions pour EsyrisX (chapitre 7).
- `docs/MISES-A-JOUR-ETUDE.md` : étude des mises à jour au lancement (0.5.1),
  décisions pour EsyrisX (chapitre 7).
- `ARCHITECTURE.md` : « Nouvel export PDF par `pmd-layout` (0.5.0) » (chemin, menus
  par système, ordre, refus, SVG dessinables, notes, page, commandes) et « Phase 7, étape 5 : publication » (noms stables, R1).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
