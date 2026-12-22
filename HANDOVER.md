# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 3 de la phase 7
(documentation et mentions légales), le 22/12/2026.

## État actuel

- Base : `origin/main` = `1a874d7` (phase 7, étapes 1 à 2 bis validées par la
  recette). Dernière étiquette : `phase-6-validated` (`a895002`). Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **Phase 7, étape 3** livrée, en attente de revue, de CI et de recette :
  - `docs(D3)` : `docs/demo.md` (anglais, toute la syntaxe, forme canonique du mode
    formaté) et son image `docs/images/landscape.svg` ; test `tests/demo-doc.test.ts` ;
  - `docs(D4)` : `THIRD-PARTY-NOTICES.md` généré par `pnpm notices`, installé avec
    Velin, cité par « À propos » ;
  - `docs(D5)` : `assets/brand/TRADEMARKS.md` (nom et logo réservés, hors MIT) ;
  - `docs(D2)` : `CONTRIBUTING.md` (anglais) ;
  - `docs(D1)` : README complet en anglais, 6 captures dans `assets/screenshots/` ;
  - `docs(3)` : ROADMAP, ARCHITECTURE, CHANGELOG, HANDOVER.
- **Ne pas commencer l'étape 4** sans la validation d'EsyrisX.
- Livraison : `velin-phase7-etape-3-<hash>.bundle` (`origin/main..main`). Le développeur
  ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 125 tests TS + 1 mesure ignorée, 135 tests Rust, clippy (Linux, cible Windows), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (phase 7, étape 3)                                                                                                   |
| Compilation (CI, 3 systèmes)                 | non exécuté ; compilation Linux locale réussie                                                                                   |
| Recette manuelle Windows                     | non faite (phase 7, étape 3)                                                                                                     |

Vérifié sous Linux (pas une recette) :

- **Installateurs** : `THIRD-PARTY-NOTICES.md` présent dans l'installateur NSIS
  construit sous Linux (binaire factice, `7z l`) et dans le `.deb` de debug
  (`usr/lib/Velin/THIRD-PARTY-NOTICES.md`, Maintainer « EsyrisX »).
- **Captures** : application compilée (Xvfb, WebDriver), `HOME` vide créé pour
  l'occasion, `LANG=en_US.UTF-8`, réglages posés par le stockage local (thème, mode
  formaté, anglais), fenêtre 1200 × 800 ; captures de la page web seule (ni barre de
  titre, ni chemin, ni notification) ; page exportée par le vrai dialogue « Export as
  HTML » puis affichée par Chrome sans interface ; métadonnées retirées (réencodage
  Pillow : blocs IHDR, IDAT, IEND seulement ; les originaux avaient en plus `bKGD`,
  aucun texte ni date). Chaque image relue à l'œil.
- **Non vérifié** : MSI, `.rpm`, AppImage, `.dmg` (même réglage `bundle.resources`) ;
  rendu du README sur GitHub.

## Paquet initial

653 Ko à l'étape 2, 654 Ko maintenant (une ligne de texte de plus par langue dans « À
propos »).

## Points à vérifier en recette (suggestions pour la supervision)

- **README** sur GitHub (branche `revue`) : logo, tableaux de captures, liens
  (`LICENSE`, `TRADEMARKS.md`, `THIRD-PARTY-NOTICES.md`, `CONTRIBUTING.md`,
  `docs/demo.md`), aucune information personnelle.
- **Installateurs** de la CI : `THIRD-PARTY-NOTICES.md` dans le dossier d'installation
  (`.exe` et les deux MSI).
- **« About Velin » / « À propos de Velin »** : nouvelle ligne « Third-party
  licenses: THIRD-PARTY-NOTICES.md file, installed with Velin. » (anglais) ou
  « Licences des composants tiers : fichier THIRD-PARTY-NOTICES.md, installé avec
  Velin. » (français).
- **`docs/demo.md`** ouvert dans Velin (Windows) : bascule Ctrl+E sans édition, puis
  fermeture : aucune question (rien de modifié) ; formules, diagramme, image locale et
  coloration affichés.

## Décisions en attente d'EsyrisX

- **Captures Windows** : remplacer celles de Linux (mêmes noms dans
  `assets/screenshots/`, sans métadonnées : le test le vérifie) ?
- **`TRADEMARKS.md`** : texte à relire (ce n'est pas un avis juridique) ; il autorise
  la redistribution des versions officielles non modifiées et demande un autre nom et
  d'autres icônes pour un fork distribué.
- **Termes anglais** : « Source mode » et « Formatted mode » (utilisés aussi dans le
  README).
- **Textes en français dans les installateurs** (« Document Markdown », « Éditeur
  Markdown léger ») : les passer en anglais ? (limite de l'étape 2, toujours ouverte).
- **`CLAUDE.md`** dit encore « Tous les textes affichés sont dans `src/i18n/fr.ts` » :
  proposition « dans `src/i18n/` (`fr.ts`, et `en.ts` de même forme) ».
- Plan (`ROADMAP.md`, 7.4) : objectif du paquet initial (étape 4) ; brouillon de
  publication, macOS, MSI dans les deux langues ou une seule, ordre renommage /
  `v0.1.0` (étape 5).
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
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md (après un changement de dépendances)
pnpm tauri icon assets/brand/icon-1024.png        # regénérer les icônes (supprimer ensuite icons/android et icons/ios)
UPDATE_FIXTURES=1 pnpm vitest run tests/export-html.test.ts   # pages de référence de l'export
# Installateur NSIS sous Linux (contrôle seulement ; apt install nsis) : placer un fichier à
# src-tauri/target/x86_64-pc-windows-msvc/release/velin.exe, puis
pnpm tauri bundle --bundles nsis --target x86_64-pc-windows-msvc
```

Captures du README : application compilée (`pnpm tauri build --debug --no-bundle`),
Xvfb 1400 × 900, `tauri-driver`, `HOME` vide, `LANG=en_US.UTF-8`, réglages
`{theme, defaultMode: "rich", language: "en"}` dans `velin.settings`, `docs/demo.md` et
`docs/images/` copiés dans un dossier de travail, capture WebDriver
(`/session/{id}/screenshot`), puis réencodage sans métadonnées.

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`). Langue du système sous Linux : locale installée
(`locale-gen`), puis `LANG=...`.

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, Git.
- `CONTRIBUTING.md` : la même méthode, en anglais, pour les contributeurs.
- `ARCHITECTURE.md` : arborescence (documentation, licences) et « Pièges connus »
  (licences des composants tiers, `docs/demo.md`, captures).
- `ROADMAP.md` : phase 7 (étape 3, limites, plan 7.4).
