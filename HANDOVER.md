# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 bis de la
phase 7 (revue de l'étape 2 : langue du HTML exporté, titre initial), le 22/12/2026.

## État actuel

- Base : `origin/main` = `634cddd` (phase 7, étapes 1 et 1 bis validées par la
  recette). Dernière étiquette : `phase-6-validated` (`a895002`). Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **Phase 7, étape 2** validée sur le fond par la revue (`4369893`, pas encore sur
  `main`) :
  - `feat(L1)` : `bundle.publisher` = « EsyrisX » (les installateurs affichaient
    « github ») ;
  - `feat(L2)` : dictionnaire anglais `src/i18n/en.ts`, type `Messages` élargi depuis
    `fr.ts` ;
  - `feat(L3)` : réglage « Langue » (Comme le système, Français, English), choisi au
    démarrage, `lang` de la page et de l'export, dates et nombres selon la langue ;
  - `feat(L4)` : NSIS en anglais et en français (langue de Windows), un MSI par langue ;
  - `docs(L)` : ROADMAP (étape 2, nouvel ordre de la phase en 7.4), ARCHITECTURE,
    CHANGELOG, HANDOVER.
- **Étape 2 bis** livrée, en attente de revue, de CI et de recette :
  - `fix(M1)` : `<html>` exporté sans `lang` (langue du document inconnue) ; `lang`
    de l'interface sur les seuls textes ajoutés par l'export ;
  - `fix(M2)` : titre initial de la fenêtre « Velin » dans `tauri.conf.json` ;
  - `docs(M)` : ROADMAP (étape 2 bis, note MSI et NSIS pour le README de l'étape 3),
    ARCHITECTURE, CHANGELOG, HANDOVER.
- **Ne pas commencer l'étape 3** sans la validation d'EsyrisX.
- Livraison : `velin-phase7-etape-2bis-<hash>.bundle` (`origin/main..main` : étapes 2
  et 2 bis). Le développeur
  ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 115 tests TS + 1 mesure ignorée, 135 tests Rust (aussi hors root), clippy (Linux, cible Windows, cible macOS en vérification de types), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (phase 7, étapes 2 et 2 bis)                                                                                                                                                 |
| Compilation (CI, 3 systèmes)                 | non exécuté ; compilation Linux locale réussie                                                                                                                                           |
| Recette manuelle Windows                     | non faite (phase 7, étapes 2 et 2 bis)                                                                                                                                                   |

Vérifié sous Linux (pas une recette) :

- **Application compilée** (WebDriver, Xvfb ; locales `fr_FR`, `en_US`, `de_DE`
  installées) : système français : interface, titre « Sans titre - Velin » et `lang`
  en français ; « English » choisi : message « The new language will be applied the
  next time Velin starts. », rien ne change avant le redémarrage ; redémarrage : tout
  en anglais (« Untitled - Velin », « New », « 0 words, 0 characters », « Source ») ;
  retour à « Comme le système » : message en français, français au redémarrage ;
  système anglais ou allemand : anglais.
- **M2** (application compilée) : nom de la fenêtre native relevé toutes les 100 ms
  pendant le démarrage : seulement « Sans titre - Velin » (système français) ou
  « Untitled - Velin » (système anglais), jamais le titre initial (fenêtre masquée
  jusqu'au premier rendu).
- **Installateur NSIS construit sous Linux** (`pnpm tauri bundle --bundles nsis
--target x86_64-pc-windows-msvc`, binaire `velin.exe` remplacé par un fichier
  factice, NSIS 3.09) : script `installer.nsi` avec `MANUFACTURER "EsyrisX"` (« github »
  sans le réglage, vérifié), valeur `Publisher` de la clé de désinstallation,
  `MUI_LANGUAGE` English et French, `French.nsh` de Tauri inclus. Pas installé.
- **Non vérifié** : MSI (WiX demande Windows), installation réelle, Windows (langue de
  WebView2, dialogues natifs en anglais), macOS.

## Paquet initial

636 Ko (217 Ko gzip) avant l'étape, 653 Ko (223 Ko gzip) après : les deux dictionnaires
y sont. Un chargement à la demande du dictionnaire inutile gagnerait environ 17 Ko ;
proposé pour l'étape 4 (il change la structure du démarrage, voir `ARCHITECTURE.md`).

## Langue : où regarder

- Réglage : clé `language` de `velin.settings` (stockage local de la WebView) :
  `system`, `fr` ou `en` ; toute autre valeur vaut `system`.
- Choix : `src/i18n/index.ts` (`activeLanguage`, `activeLocale`, `t`), fonctions pures
  dans `src/i18n/language.ts`. Journal : aucune ligne nouvelle (le journal reste en
  français).
- Tests : `tests/i18n-dictionaries.test.ts` (L2), `tests/i18n-language-dom.test.ts` et
  `tests/i18n-english-dom.test.ts` (L3). Les tests s'exécutent avec un système en
  français (`tests/helpers/language-setup.ts`).

## Points à vérifier en recette (suggestions pour la supervision)

- **Éditeur (L1)** : installer avec le `.exe` (NSIS) puis le MSI : Paramètres >
  Applications > Velin : éditeur « EsyrisX » (et non « github ») ; MSI : propriété
  Manufacturer « EsyrisX » (PowerShell, ou propriétés du fichier `.msi`).
- **Installateurs (L4)** : Windows en français : le `.exe` s'affiche en français ;
  Windows en anglais (ou autre langue que le français) : en anglais. La CI produit
  deux MSI (`…_en-US.msi`, `…_fr-FR.msi`), chacun dans sa langue.
- **Langue du système** : Windows en français, réglage par défaut : interface en
  français (identique à l'étape 1) ; si possible, un compte ou une machine Windows en
  anglais : interface en anglais.
- **Changement de langue** : Paramètres > Langue > English : message en anglais dans le
  panneau ; Enregistrer : message en anglais, l'interface reste en français ; fermer et
  relancer Velin : tout en anglais (barre, infobulles, barre d'état, menus « Recent »
  et « Export », paramètres, « About Velin »). Revenir à « Français » : message en
  français, français au redémarrage.
- **Dialogues natifs en anglais** : « Open » (titre « Open a Markdown file », filtre
  « Markdown files »), « Save As », fermeture avec un document modifié (« Unsaved
  changes », boutons « Save », « Don't save », « Cancel ») ; les boutons standard du
  système peuvent rester dans la langue de Windows.
- **Formats** : en anglais, barre d'état « 1,234 words » ; question d'un fichier de plus
  de 20 Mo en « MB » ; date d'une copie de récupération au format américain.
- **Export HTML** en anglais d'un document en français (M1) : `<html>` sans `lang`
  (code source de la page) ; notes de bas de page « Notes » et lien de retour « Back to
  the text » avec `lang="en"` ; rien d'autre ne change (thème clair, ni logo ni
  couleurs de Velin). Lu par un lecteur d'écran (Narrateur), le texte du document ne
  doit pas être prononcé à l'anglaise.
- **Titre de la fenêtre** (M2) : au démarrage, en anglais comme en français, aucun
  titre français ne s'affiche avant « Untitled - Velin » (barre des tâches comprise).
- **Non-régression en français** : rien ne doit changer par rapport à l'étape 1 bis
  (seul ajout : le champ « Langue » en tête des paramètres).

## Décisions en attente d'EsyrisX

- **Termes anglais** : « Source mode » (brut) et « Formatted mode » (formaté) proposés à
  la place de « Raw mode / Rich mode » (termes usuels : Typora, Obsidian disent
  « Source mode ») ; à valider, une ligne à changer dans `en.ts` sinon.
- **Textes de `tauri.conf.json` et `Cargo.toml` en français seulement** (« Document
  Markdown », « Éditeur Markdown léger ») : les passer en anglais à l'étape 3 ?
- **MSI** : publier les deux langues ou une seule (étape 5).
- **`CLAUDE.md`** dit encore « Tous les textes affichés sont dans `src/i18n/fr.ts` » :
  proposition « dans `src/i18n/` (`fr.ts`, et `en.ts` de même forme) » (non modifié :
  `CLAUDE.md` seulement sur demande explicite).
- Plan du reste de la phase (`ROADMAP.md`, 7.4) : points « à trancher » restants
  (langue de `CONTRIBUTING.md`, objectif du paquet initial, brouillon de publication,
  macOS, ordre renommage / `v0.1.0`).
- Toujours ouvertes : HTML brut à l'export (échappé aujourd'hui) ; PDF sous Linux et
  macOS ; enregistrement sans relecture du disque (K3) ; « Décider plus tard » ; E2 ;
  édition d'un lien existant ; curseur avant un « . » final.

## Commandes essentielles

Rust : la version de `rust-toolchain.toml` (1.100.1) est choisie automatiquement par
rustup, à la racine comme dans `src-tauri`.

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
CC_aarch64_apple_darwin=clang CFLAGS_aarch64_apple_darwin="--target=arm64-apple-macos11" \
  cargo clippy --target aarch64-apple-darwin --all-targets -- -D warnings   # types macOS seulement
pnpm tauri icon assets/brand/icon-1024.png        # regénérer les icônes (supprimer ensuite icons/android et icons/ios)
UPDATE_FIXTURES=1 pnpm vitest run tests/export-html.test.ts   # pages de référence de l'export
# Installateur NSIS sous Linux (contrôle du script seulement ; apt install nsis) :
# placer un fichier à src-tauri/target/x86_64-pc-windows-msvc/release/velin.exe, puis
pnpm tauri bundle --bundles nsis --target x86_64-pc-windows-msvc
# -> src-tauri/target/x86_64-pc-windows-msvc/release/nsis/x64/installer.nsi
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`). Pour tester la langue du système sous Linux, la locale
doit être installée (`locale-gen fr_FR.UTF-8`), puis `LANG=fr_FR.UTF-8`.

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, Git.
- `ARCHITECTURE.md` : « Phase 7, étape 2 » (dictionnaires, choix de la langue, pas de
  changement à chaud, installateurs) et « Pièges connus » (langue dans les tests,
  WebKitGTK et la locale, nouveau texte dans les deux dictionnaires).
- `ROADMAP.md` : phase 7 (étape 2, limites, plan 7.4).
