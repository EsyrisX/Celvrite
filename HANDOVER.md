# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.5.1, étape 4 bis (essai à
blanc macOS), le 30/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.5.0 publiée** le 29/12/2026 (export PDF sur les trois systèmes ;
  étiquette `v0.5.0`, `fb478dd`). Dépôt : `EsyrisX/Celvrite`. Historique réécrit le
  28/12/2026 (anonymat) : tout clone antérieur est périmé. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- En cours : **0.5.1, mises à jour au lancement, avec accord**, branche
  `version/0.5.1`. Étude, étape 2 (cœur Rust) et étape 3 (interface, recette 52 ;
  `4d3afc1`, CI 52716600836 et essai à blanc 52717545345 verts) acceptées.
- Étape 4 (release signée, `latest.json`, dépôt d'essai ; recette 53) acceptée :
  `version/0.5.1` = `cdf74b1`, dépôt d'essai `main` = `abe8125`.
- **Étape 4 bis livrée, en attente de revue** : `fix(UR6)`. L'essai à blanc de
  `release.yml` échouait sur macOS (run 52744956199, « Noms stables » : fichier
  inattendu `Celvrite.app.tar.gz`). Sans `createUpdaterArtifacts`, tauri-action 1.0.1
  compresse lui-même le `.app` en `Celvrite.app.tar.gz`, non signé, que le motif
  `macos/*.app.tar.gz` ramassait. Désormais, en essai à blanc sur macOS, cette archive
  est laissée de côté (`UNSIGNED_IGNORED` de `release-files.mjs`, avis dans le
  journal) : ni renommée ni livrée. Publication signée inchangée : archive ET `.sig`
  obligatoires (testé). Test qui reproduit d'abord le défaut.
- Dépôt d'essai : pas ce défaut (il ne ramasse que les fichiers attendus, par nom ;
  l'archive est exclue sans clé et sa `.sig` exigée avec) ; vérifié, aucun changement,
  pas de second bundle.
- Le run 52744956199 a atteint « Noms stables » sur macOS : le nom d'environnement vide
  de l'essai à blanc est donc accepté par GitHub (limite de l'étape 4 levée pour ce
  job ; les autres jobs à confirmer au prochain essai à blanc).
- Livraison : `celvrite-0.5.1-etape-4bis-<hash>.bundle` (plage
  `origin/version/0.5.1..main`). Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                   |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` ; `cargo test --locked` avec `pmd` ; clippy Linux et cible Windows ; fmt ; actionlint (deux dépôts) |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.1 étape 4 bis : non exécuté (essai à blanc 52744956199 : échec macOS, corrigé ici)                                                                   |
| Compilation (CI, 3 systèmes)                 | 0.5.1 étape 4 bis : non exécuté ; aucune construction signée encore faite sur GitHub                                                                     |
| Recette manuelle Windows                     | 0.5.1 : étape 3 (cas 52) faite par EsyrisX ; essai des mises à jour (chapitre 5) à écrire                                                                |

## Vérifié ici (Linux, clé jetable détruite ensuite)

- `tauri build` avec `createUpdaterArtifacts` et sans clé : refusé (« A public key has
  been found, but no private key ») ; avec `tauri.unsigned.json` : construit.
- Construction signée (`.deb`, `.rpm`) : signatures « ED », `version:0.5.1` ;
  `update-manifest.mjs` les accepte, et refuse une signature mise sur un autre fichier,
  une autre version, une autre clé.
- Construction avec la configuration d'essai (deux `--config`) : le binaire contient
  l'adresse et la clé d'essai, jamais la vraie clé.
- Étape de renommage du job build simulée dans les deux modes (`nullglob`, `--signed`).
- Étape 4 bis : étape « Noms stables » de macOS simulée en ligne de commande avec les
  motifs de la matrice : essai à blanc avec l'archive non signée (réussi, archive
  laissée, avis au journal) ; publication signée sans `.sig` (refusée).

## Non vérifié

- Signatures Windows (`setup.exe.sig`) et macOS (`Celvrite.app.tar.gz` et `.sig`) :
  noms tirés du code du bundler, jamais vus ici.
- Nom d'environnement vide (essai à blanc) : accepté pour le job macOS du run
  52744956199 (arrivé à « Noms stables ») ; les autres jobs au prochain essai à blanc.
- Installation réelle et redémarrage : essai de bout en bout, ci-dessous.

## Essai des mises à jour (chapitre 5), marche à suivre pour EsyrisX

Avant : la supervision pousse l'étape 4 sur `version/0.5.1` et le bundle d'essai sur
`main` de `EsyrisX/celvrite-essai-maj`. Dans ce dépôt : environnement « release »
(étiquettes `v*`) avec la clé d'essai (déjà posée), Actions autorisées.

**Attention** : la version d'essai a le même identifiant que Celvrite ; installée sur
un poste qui a la vraie Celvrite, elle la remplace. Essayer sur une machine (ou une
session) d'essai, puis réinstaller la vraie version.

1. (Conseillé) Lancement manuel du workflow « Essai des mises à jour », entrée : le
   commit de `CELVRITE_COMMIT`. Construction sans clé : vérifie que tout se construit.
2. Étiquette annotée **`v0.5.1`** dans le dépôt d'essai, identité EsyrisX
   (`git tag -a v0.5.1 -m "Essai 0.5.1"`, puis `git push origin v0.5.1`). Résultat :
   brouillon « Celvrite 0.5.1 (essai) » avec `latest.json`.
3. Publier ce brouillon (`releases/latest` doit exister).
4. Installer la 0.5.1 d'essai : Windows (`Celvrite-windows-x64-setup.exe`), Linux
   (`Celvrite-linux-amd64.AppImage`), macOS si possible (`Celvrite-macos-universal.app.tar.gz`,
   à extraire). Au premier lancement : « Mettre à jour automatiquement ». Rien ne
   s'affiche (même version : à jour).
5. Étiquette annotée **`v0.5.2`** (même `CELVRITE_COMMIT`), puis publier le brouillon
   « Celvrite 0.5.2 (essai) ».
6. Relancer la 0.5.1 d'essai, ouvrir un document et le modifier sans l'enregistrer.
   Environ 5 s après : bandeau « prête ». « Mettre à jour et redémarrer » : la question
   de fermeture vient ; « Annuler » : rien n'est installé ; recommencer et « Ne pas
   enregistrer » : installation, puis la 0.5.2 s'ouvre (« À propos » : 0.5.2).
7. Autres cas, sur une 0.5.1 d'essai réinstallée : « Me prévenir seulement » (bandeau
   « disponible », « Voir la version », « Ignorer cette version » puis relancer : plus
   de bandeau) ; hors ligne (rien d'affiché) ; `latest.json` faux (signature d'une
   entrée modifiée dans la release 0.5.2 : rien d'affiché, journal) ; signature fausse
   (installateur remplacé à la main dans la release 0.5.2 : rien d'installé, journal).
8. Fin : désinstaller les versions d'essai, réinstaller la vraie Celvrite.

Le MSI n'est pas construit par le dépôt d'essai (prévenir seulement, couvert par le test
Rust de UR1).

## Prochaine version

- **0.6.0** (décision d'EsyrisX, 29/12/2026) : diagrammes Mermaid et formules KaTeX
  dans le nouveau PDF (images PNG, D7) ; coloration du code à étudier. Commence par une
  étude sans code.

## Décisions en attente d'EsyrisX

- **0.5.1 : la vraie clé** : EsyrisX la génère et pose les secrets (procédure pas à
  pas, chapitre 2.4 de l'étude), puis donne le texte de la clé publique (étape 4).
- **Essai des mises à jour** (chapitre 5) avant la 0.6.0, puis recette de la 0.5.1.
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
pnpm vitest run tests/update-manifest.test.ts tests/release-workflow.test.ts  # UR3, UR4 (0.5.1) : latest.json, release signée
pnpm tauri build --config src-tauri/tauri.unsigned.json  # construction locale, sans signatures (UR2)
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
