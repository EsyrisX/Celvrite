# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : 0.6.0, étape 2 (bouton
« Copier » sur les blocs de code), le 31/12/2026.

## État actuel

- Le projet s'appelle **Celvrite** (anciennement Velin, et MarkLite pendant le
  développement). **0.5.1 publiée** (mises à jour au lancement, avec accord ; étiquette
  `v0.5.1`, `7139537`). Dépôt : `EsyrisX/Celvrite`. Historique réécrit le 28/12/2026
  (anonymat) : tout clone antérieur est périmé. Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **0.6.0 en cours**, branche `version/0.6.0` : le PDF exporté doit avoir le rendu
  d'« Imprimer… », plus léger, sur les trois systèmes ; « Imprimer… » reste disponible.
  Étape 1 (étude, `docs/PDF-RENDU-ETUDE.md`) acceptée (`f5560d1`). Décisions
  d'EsyrisX du 31/12/2026 : toutes comme recommandé, **sauf la 6 (formules)**, à
  trancher après une comparaison KaTeX en formes / MathJax en SVG (étape 5 du
  découpage, `ROADMAP.md`). Propositions aux auteurs de PMD : rédigées par la
  supervision, publiées par EsyrisX.
- **Étape 2 livrée : bouton « Copier » sur les blocs de code** (décisions 11 à 13).
  - Mode formaté : bouton dans la vue de chaque bloc, diagrammes compris (leur
    source), hors du contenu modifiable ; visible au survol, dans le bloc du curseur,
    au focus ; **Ctrl+Maj+C** copie le bloc du curseur. Code exact, aucune transaction
    (règles 3 et 4, testé). `navigator.clipboard.writeText`, sans permission Tauri ;
    échec : message et journal (`copie.échec`). « Copié » affiché et annoncé
    (`aria-live` poli).
  - Export HTML : script de 494 octets, permis par son empreinte dans la CSP du
    fichier (constante par langue, contrôlée par un test sur la page produite) ; sans
    JavaScript aucun bouton ; rien à l'impression ; « Imprimer… » sans script.
  - Aucune dépendance, aucune permission, aucun changement Rust.
- Livraison : `celvrite-0.6.0-etape-2-<hash>.bundle` (plage
  `origin/version/0.6.0..main`). Le développeur ne pousse jamais sur GitHub et ne crée
  aucune étiquette. Recette Windows écrite par la supervision après la revue.

## Validation

| Niveau                                       | Statut                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : `pnpm check` avec `pmd` et `PMD_REQUIRED=1` ; `cargo test --locked` avec `pmd` ; clippy Linux et cible Windows ; fmt ; actionlint |
| Tests automatisés (CI Linux, Windows, macOS) | non lancé : rien n'est poussé par le développeur                                                                                           |
| Compilation (CI, 3 systèmes)                 | non lancé (binaire de debug construit et essayé sous Linux, hors CI)                                                                       |
| Recette manuelle Windows                     | non faite (cas à écrire par la supervision)                                                                                                |

Essais hors du dépôt (scripts dans `build-report/etude/scripts/`, ignoré par Git) :
application compilée sous Linux (WebKitGTK, WebDriver, Xvfb) : contexte sûr,
`writeText` présent, survol, vrai clic, Ctrl+Maj+C et Tab + Espace copient le code
exact (presse-papiers X relu), « Copied » annoncé, titre sans ● ; bouton du diagramme
sans ouverture de la source. Chrome 158 : HTML réellement exporté, 6 copies sur 6
identiques, aucun refus de la CSP, 0 bouton sans JavaScript, aucun « Copier »
imprimé.

## Non vérifié

- **macOS (WKWebView)** : `navigator.clipboard` et contexte sûr du schéma de Tauri.
- **Windows (WebView2)** : à la recette (bouton, raccourci, message d'échec éventuel).
- HTML exporté ouvert depuis le disque dans Firefox, Edge et Safari (Chrome seulement).

## Prochaine étape

- Étape 3 du découpage (`ROADMAP.md`) : thème et police du PDF (Noto Sans, thème de
  l'impression, front matter, flèches), documentation d'« Imprimer… », après la revue
  et la recette de l'étape 2.

## Décisions en attente d'EsyrisX

- **0.6.0, décision 6** (formules) : après la comparaison de l'étape 5.
- **`CLAUDE.md`** : la commande `pnpm tauri build` y est encore donnée sans
  `--config src-tauri/tauri.unsigned.json` (à changer seulement sur demande).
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
pnpm vitest run tests/code-copy-dom.test.ts tests/export-copy.test.ts  # C1, C2 (0.6.0) : bouton « Copier »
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
- `docs/PDF-RENDU-ETUDE.md` : étude du rendu du PDF exporté et du bouton « Copier »
  (0.6.0), décisions pour EsyrisX (section 8.5) ; matériaux dans `docs/pdf-rendu/`.
- `ARCHITECTURE.md` : « Bouton « Copier » des blocs de code (0.6.0, étape 2) ».
- `ARCHITECTURE.md` : « Nouvel export PDF par `pmd-layout` (0.5.0) » (chemin, menus
  par système, ordre, refus, SVG dessinables, notes, page, commandes) et « Phase 7, étape 5 : publication » (noms stables, R1).
- `docs/SIGNPATH.md` : conditions de SignPath Foundation et démarches.
