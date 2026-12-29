# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.5.1, étape 1 (étude des
mises à jour au lancement), le 29/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.5.0 publiée** le 29/12/2026 (export PDF sur les trois systèmes ;
  étiquette `v0.5.0`, `fb478dd`). Dépôt : `EsyrisX/Celvrite`. Historique réécrit le
  28/12/2026 (anonymat) : tout clone antérieur est périmé. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.5.1, mises à jour au lancement, avec accord**, branche
  `version/0.5.1` (= `v0.5.0`). Décisions U1 à U5 d'EsyrisX : `ROADMAP.md` (« 0.5.1 »).
- **Étape 1 (étude, sans code) livrée, en attente de revue et des décisions** :
  `docs(U-E1)`, [`docs/MISES-A-JOUR-ETUDE.md`](docs/MISES-A-JOUR-ETUDE.md). Aucun code
  de production, aucune clé dans le dépôt. Essais hors du dépôt (copie de travail
  dans `/tmp`, supprimée ; clé d'essai détruite). Constats :
  - `tauri-plugin-updater` **2.14.1** convient (NSIS, MSI, AppImage, `.app.tar.gz` de
    macOS, aussi `.deb` et `.rpm`) ; signature minisign vérifiée avant installation,
    liée à la version ;
  - essais réels : mise à jour trouvée et signature vérifiée ; falsification et
    version mentie refusées ; hors ligne : erreur seule ; nom stable sans effet sur la
    signature ;
  - requêtes : `GET` de `releases/latest/download/latest.json`, en-têtes `User-Agent:
tauri-plugin-updater/2.14.1` et `Accept` seulement, pas de cookie ;
  - +1 879 072 octets sur le binaire Linux, glibc toujours 2.34 ;
  - sous Windows, le module arrête l'application par `exit(0)` : poser la question de
    fermeture **avant** l'installation ;
  - `ring` (C) casse le contrôle Windows local : `native-tls` sous Windows et macOS
    le rétablit (décision 2).
- Livraison : `celvrite-0.5.1-etape-1-<hash>.bundle`, plage
  `origin/version/0.5.1..main`. Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                  |
| -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` (document seul ajouté, aucun code) |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.1 étape 1 : non exécuté                                                             |
| Compilation (CI, 3 systèmes)                 | 0.5.1 étape 1 : non exécuté                                                             |
| Recette manuelle Windows                     | 0.5.0 : faite par EsyrisX ; 0.5.1 : sans objet à l'étape 1                              |

## Non vérifié

- Signatures Windows et `.app.tar.gz` de macOS (d'après le code du bundler).
- Installation réelle et redémarrage (NSIS, AppImage, macOS) : à l'essai de bout en
  bout (dépôt et clé d'essai, chapitre 5 de l'étude).
- Comportement de macOS pour une application lancée depuis un dossier en lecture seule
  ou « transloquée » par Gatekeeper.

## Prochaine version

- **0.6.0** (décision d'EsyrisX, 29/12/2026) : diagrammes Mermaid et formules KaTeX
  dans le nouveau PDF (images PNG, D7) ; coloration du code à étudier. Commence par une
  étude sans code.

## Décisions en attente d'EsyrisX

- **0.5.1 : les 13 décisions du chapitre 7 de `docs/MISES-A-JOUR-ETUDE.md`** (version
  du module, TLS par système, aucune permission front, `requireSignedVersion`, MSI,
  fichiers de la release, secrets dans un environnement `release`, délai, texte de la
  question, essai avant la 0.6.0, erreurs d'installation, « Ignorer cette version »,
  documents ouverts au redémarrage), et la **génération de la clé** par EsyrisX
  (procédure pas à pas, chapitre 2.4).
- **Écart prudent de P1** : un contour vide avec opacité, remplissage et trait est
  refusé par Celvrite (texte alternatif) alors que `pmd-layout` pourrait le dessiner.
- **« Imprimer… » d'un PMD** : désactivé avec sa raison. À confirmer.
- **Phrases des refus** : 16 codes de l'outil ont leur phrase ; les autres montrent le
  code et le message anglais de l'outil.
- Trait d'union conditionnel (U+00AD) refusé par l'export PMD et le PDF.
- Après la 0.6.0 (voir `ROADMAP.md`, « Pour la suite ») : mode formaté pour les PMD,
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
