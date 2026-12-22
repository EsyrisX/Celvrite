# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1 de la phase 7
(Velin : nom, identifiant, icônes, identité) puis de l'étape 1 bis (B1), le 22/12/2026.

## État actuel

- Base : `origin/main` = `a895002`, étiquette `phase-6-validated` (phase 6 validée par la
  recette Windows du 22/12/2026). Rust 1.100.1 figé par `rust-toolchain.toml`.
- **Le projet s'appelle Velin** (anciennement MarkLite). Le dépôt GitHub garde son nom
  jusqu'à la fin de la phase 7 (renommage par EsyrisX).
- **Phase 7, étape 1** livrée, en attente de revue, de CI et de recette :
  - `feat(7.1)` : nom, identifiant `io.github.esyrisx.velin`, binaire `velin`,
    migration depuis `io.github.marklite` (`migrate.rs`) ;
  - `feat(7.2)` : icônes générées depuis `assets/brand/icon-1024.png`, pack dans
    `assets/brand/` ;
  - `feat(7.3)` : couleurs de Velin (deux thèmes, contrastes testés), diagrammes,
    symbole dans la barre, « À propos de Velin » ; dialogues qui défilent ;
  - `docs(7.4)` : plan du reste de la phase dans `ROADMAP.md` (étapes 2 à 6, points
    « à trancher »), documents.
- **Étape 1 bis** (revue de l'étape 1) : `fix(B1)` : la migration depuis MarkLite n'a
  lieu qu'une fois par installation (marqueur `migration-marklite.done` dans le dossier
  de données de Velin, écrit seulement sans erreur) ; avant, une copie ignorée ou
  récupérée revenait à chaque démarrage. Puis `docs(1 bis)`.
- **Ne pas commencer l'étape 2** : la suite de la phase 7 attend la recette.
- Livraison : `velin-phase7-etape-1bis-<hash>.bundle` (`origin/main..main` : étapes 1
  et 1 bis). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                                    |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 082 tests TS + 1 mesure ignorée, 135 tests Rust (aussi exécutés hors root), clippy (Linux, cible Windows, cible macOS aarch64 en vérification de types), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (phase 7, étape 1)                                                                                                                                                                            |
| Compilation (CI, 3 systèmes)                 | non exécuté ; compilation Linux locale réussie                                                                                                                                                            |
| Recette manuelle Windows                     | non faite (phase 7, étape 1)                                                                                                                                                                              |

Vérifié dans l'application compilée sous Linux (WebDriver, Xvfb, xdotool ; pas une
recette) :

- **Migration** : l'ancien MarkLite (binaire de la phase 6) a laissé une copie de
  récupération par un vrai arrêt brutal (`kill -9`) ; premier lancement de Velin :
  journal « migration depuis io.github.marklite : recent.json copié, 1 copie(s) de
  récupération », question « Récupération après un arrêt inattendu », texte récupéré,
  menu « Récents » identique ; ancien dossier intact ; verrou de session non copié ;
  `velin.log` dans le nouveau dossier.
- Titre « Sans titre - Velin » ; symbole et mot « Velin » dans la barre
  (`aria-hidden`) ; positions de tous les éléments de la barre identiques en brut et en
  formaté.
- « À propos » : logo clair en thème clair, logo sombre en thème sombre (mot « Velin »
  rendu en DejaVu Sans) ; version 0.1.0, MIT, adresse sélectionnable.
- **B1 (étape 1 bis)** : dossiers de Velin vides, copie de MarkLite présente ; premier
  lancement : migration, question, « Ignorer », marqueur écrit ; second lancement :
  aucune question, aucune migration ; ancien dossier intact.
- **Défauts trouvés ainsi et corrigés** : avec « À propos », le panneau des paramètres
  dépassait la fenêtre (720 px) et ses boutons étaient hors de l'écran ; le dialogue
  défile maintenant. Et `user-select` n'était pas lu par WebKitGTK sans préfixe.
- **Non vérifié** : Windows (icônes de l'installateur et de la barre des tâches, police
  de repli Arial du logo, association `Velin.Markdown`), macOS.

## Paquet initial

635 Ko avant l'étape (fin de la phase 6), 636 Ko après (symbole, « À propos »). Rien
de l'export, du mode formaté, de KaTeX ni de Mermaid n'y est (`check-bundle`).

## Dossiers et journal (nouvel identifiant)

- **Journal** : Windows `%LOCALAPPDATA%\io.github.esyrisx.velin\logs\velin.log` ; Linux
  `~/.local/share/io.github.esyrisx.velin/logs/velin.log` ; macOS
  `~/Library/Logs/io.github.esyrisx.velin/`. Ligne de l'étape : « migration depuis
  io.github.marklite : recent.json copié (ou non), n copie(s) de récupération »
  (seulement si quelque chose a été copié).
- **Fichiers récents** : Windows `%APPDATA%\io.github.esyrisx.velin\recent.json` ; Linux
  `~/.config/io.github.esyrisx.velin/recent.json`.
- **Copies de récupération** : Windows `%APPDATA%\io.github.esyrisx.velin\recovery\` ;
  Linux `~/.local/share/io.github.esyrisx.velin/recovery/`.
- Anciens dossiers (`io.github.marklite`) : jamais modifiés ni effacés.

## Points à vérifier en recette (suggestions pour la supervision)

- **Migration (Windows)** : avec MarkLite de la phase 6 installé, ouvrir deux fichiers
  pour remplir les récents ; taper dans un document sans titre, attendre 3 s, puis
  `taskkill /F /IM marklite.exe`. Installer Velin et le lancer : question
  « Récupération après un arrêt inattendu » pour le texte tapé, « Récupérer » le rend ;
  « Récents » montre les deux fichiers ; `%APPDATA%\io.github.esyrisx.velin\migration-marklite.done`
  existe. Vérifier que `%APPDATA%\io.github.marklite\` existe toujours et n'a pas
  changé. Relancer Velin : plus aucune migration (journal), aucune question.
- **B1** : même départ, mais répondre « Ignorer » à la question ; fermer Velin
  normalement, le relancer : la copie n'est **plus** proposée. Variante : « Récupérer »,
  enregistrer le document sous un nom, fermer, relancer : rien n'est proposé. Effacer
  `recent.json` de Velin, relancer : la liste n'est pas recopiée depuis MarkLite.
- **Réglages** : thème, police, taille choisis dans MarkLite ne sont **pas** repris
  (attendu, décision) ; les régler dans Velin, relancer : gardés.
- **Nom et icônes** : titre de la fenêtre, barre des tâches, raccourci du menu
  Démarrer, `velin.exe` dans le dossier d'installation, programmes installés
  (« Velin »), icônes nettes à 100 % et 150 % d'affichage ; double-clic sur un `.md` :
  « Ouvrir avec » propose Velin ; journal `velin.log`.
- **Thème clair** : liens, onglet actif, bouton enfoncé (Gras dans du gras, mode
  formaté, concentration) et contour du focus (Tab) en bleu électrique ; aucun vert
  menthe en texte.
- **Thème sombre** : fond bleu nuit, barres un peu plus claires, accents en vert menthe ;
  aucun bleu électrique en texte ; démarrage en sombre sans éclair blanc ni gris.
- **Lisibilité** : coloration d'un bloc de code (js, python) et surlignage de
  recherche (Ctrl+F) dans les deux thèmes ; formule et diagramme Mermaid dans les deux
  thèmes (bordures bleues en clair, menthe en sombre, texte lisible).
- **Barre** : symbole et « Velin » à gauche, nets ; Ctrl+E plusieurs fois : rien ne
  bouge ; à la largeur minimale (480 px), passage à la ligne identique dans les deux
  modes ; Tab ne s'arrête pas sur le symbole.
- **À propos** : paramètres, faire défiler jusqu'en bas : logo complet (le mot
  « Velin » doit s'afficher en gras, police de repli Arial), version 0.1.0, MIT,
  adresse que l'on peut sélectionner et copier (Ctrl+C) ; changer le thème dans le
  panneau : le logo suit ; fenêtre réduite en hauteur : le panneau défile, les boutons
  restent accessibles.
- **Export HTML** : un document avec un diagramme exporté n'a **aucune** couleur de
  Velin (diagramme aux couleurs habituelles de Mermaid).

## Décisions en attente d'EsyrisX

- **Plan du reste de la phase 7** (`ROADMAP.md`, 7.4) : découpage en étapes 2 à 6 et
  points « à trancher » (langue du README, licence du pack d'identité, objectif du
  paquet initial, publication en brouillon, signature : SignPath Foundation proposé,
  seule option gratuite qui garde le pseudonyme ; ordre renommage / `v0.1.0`).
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
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, Git.
- `ARCHITECTURE.md` : « Phase 7, étape 1 » (règle de renommage, migration, identité) et
  « Pièges connus » (identifiant, `user-select` WebKitGTK, hauteur des dialogues, petits
  SVG).
- `ROADMAP.md` : phase 7 (étape 1, limites, plan 7.4).
