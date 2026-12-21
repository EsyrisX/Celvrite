# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1 de la phase 6,
le 21/12/2026.

## État actuel

- Base : `origin/main` = `fd9cc53`, étiquette `phase-5-validated` (phases 2 à 5
  validées).
- **Phase 6, étape 1** (intégration système : 6.1 à 6.6) livrée, en attente de revue,
  de CI et de recette.
- **Ne pas commencer les étapes 2 et 3** sans la validation de Jonathan (proposition
  dans le bilan de l'étape 1 ; décisions « à trancher » ci-dessous).
- Commits depuis `origin/main` : `fix(6.5)`, `feat(6.3)`, `feat(6.1)`, `feat(6.2)`,
  `feat(6.4)`, `docs(phase 6, étape 1)`. 6.6 n'est qu'une recommandation (aucun
  changement de code).
- Livraison : `marklite-phase6-etape-1-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 942 tests TS + 1 mesure ignorée, 96 tests Rust (aussi exécutés hors root), clippy (Linux, cible Windows, cible macOS aarch64 en vérification de types seulement), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (étape 1)                                                                                                                                                                          |
| Compilation (CI, 3 systèmes)                 | non exécuté (étape 1) ; compilation Linux locale réussie                                                                                                                                       |
| Recette manuelle Windows                     | non faite (étape 1)                                                                                                                                                                            |

Vérifié dans l'application compilée sous Linux (WebDriver, Xvfb, D-Bus de session ;
pas une recette) :

- 6.3 : la question « Fichier volumineux » apparaît pour 100 Mo (Échap annule, Entrée
  ouvre en 16 s), pas pour 15 Mo ;
- 6.1 : `marklite a.md b.md absent.md latin1.md` : deux onglets (`b.md`, front matter,
  en brut avec message), deux messages d'erreur avec le chemin ;
- 6.2 : second processus `marklite c.md sous/d.md /chemin/a.md` lancé d'un autre
  dossier : terminé en 0,06 s (code 0, aucune fenêtre), `c.md` et `d.md` ouverts,
  `a.md` réactivé ; second lancement sans argument : rien ne change.
- **Non vérifié** : tout ce qui est propre à macOS (Cmd+Q, `RunEvent::Opened`,
  Finder), les installateurs (association), le premier plan sous Windows.

## Ce que l'étape 1 a ajouté

- 6.5 `paths::is_refused_path` (réseau, périphérique, `\??\`, `/??/`), appelé en
  premier par `fs_ops::read_image` et `check_image`.
- 6.3 `large.rs` (`CONFIRM_ABOVE_BYTES` = 20 Mo, `PendingOpens`), `open_path(registry,
pending, path)`, `OpenOutcome::TooLarge`, commande `open_large`, erreur
  `unknownPendingOpen`. Front : `WorkspaceDeps.largeFiles`, textes `largeFile`.
- 6.1 `tauri.conf.json` `bundle.fileAssociations` ; `launch.rs` (`file_args`,
  `file_urls`, `LaunchQueue`) ; `receive_files` et `on_run_event` (`lib.rs`) ;
  commandes `pending_launch_files`, `open_launched`. Front : `commands/launch.ts`,
  `LaunchApi` (`ipc`), `Workspace.openLaunched` (attend toute fermeture en cours),
  `revealed` dans `main.ts` (une question attend la fenêtre visible).
- 6.2 `tauri-plugin-single-instance` 2.5.5, premier greffon (`single_instance()` dans
  `lib.rs`).
- 6.4 `menu.rs` (menu par défaut de Tauri, « Quit » remplacé par un élément Cmd+Q qui
  appelle `window.close()`), commande `install_app_menu`, texte `appMenu.quit`.
- Tests : `launch-dom`, `large-file-dom`, `single-instance`, `macos-quit` ; Rust dans
  `launch.rs`, `large.rs`, `menu.rs`, `commands.rs`, `fs_ops.rs`, `paths.rs`.
  Adaptés, voulus : contrat IPC (4 commandes), banc d'onglets (`largeFiles`,
  `openLaunched`, `questionGate` du faux disque).

## Journal de diagnostic : où le trouver

- **Windows** : `%LOCALAPPDATA%\io.github.marklite\logs\marklite.log` (coller ce
  chemin dans la barre d'adresse de l'Explorateur). Jusqu'à 3 fichiers de 1 Mo.
- Linux : `~/.local/share/io.github.marklite/logs/` ; macOS :
  `~/Library/Logs/io.github.marklite/`.
- Contenu : décisions seulement, jamais le texte des documents. Lignes utiles pour
  l'étape 1 : `fichiers reçus (arguments|second lancement|macOS) : n sur m`,
  `second lancement : n fichier(s)`, `onglets.ouvrir.volumineux`,
  `onglets.ouvrir.reçu.attend-fermeture`, `onglets.ouvrir.reçu.abandonné`,
  `menu : Quitter`.

## Points à vérifier en recette (suggestions pour la supervision)

- Installateur NSIS puis MSI : `.md` et `.markdown` ; double-clic sans programme
  choisi (MarkLite ouvre le fichier) ; avec un programme déjà choisi (inchangé,
  MarkLite dans « Ouvrir avec ») ; colonne « Type » de l'Explorateur ;
  désinstallation (association d'origine rétablie).
- Double-clic sur un fichier alors que MarkLite est ouvert, réduit, derrière une
  autre fenêtre : onglet ajouté, fenêtre au premier plan, une seule fenêtre.
- Sélection de plusieurs fichiers dans l'Explorateur + Entrée (un ou plusieurs
  processus selon Windows) : un onglet chacun, une seule fenêtre.
- Fichier à front matter par double-clic avec le mode par défaut « formaté » : brut
  avec message (cas 4.42 par un autre chemin).
- Fichier de plus de 20 Mo par double-clic : question, fenêtre visible.
- Pendant la question « Enregistrer les modifications ? » (fermeture de la fenêtre),
  double-clic sur un fichier : la question reste ; Annuler : le fichier s'ouvre.
- `marklite.exe absent.md` en ligne de commande : message clair, application
  utilisable.

## Décisions en attente de Jonathan

- Étapes 2 et 3 de la phase 6 : voir la proposition du bilan (surveillance du
  fichier, sauvegarde automatique et récupération, exports HTML et PDF).
- Mermaid : rester en 13.0.0 (aucune version corrective publiée au 21/12/2026).
- Plus anciennes, toujours ouvertes : bouton par défaut de l'avertissement avant le
  mode formaté (E2) ; édition d'un lien existant ; curseur avant un « . » final au
  retour en mode formaté.

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
CC_aarch64_apple_darwin=clang CFLAGS_aarch64_apple_darwin="--target=arm64-apple-macos11" \
  cargo clippy --target aarch64-apple-darwin --all-targets -- -D warnings   # types macOS seulement
RANDOM_SEED=7 RANDOM_OPS=2000 pnpm vitest run tests/workspace-random-dom.test.ts
CI=1 pnpm test                                    # tests de performance avec la marge de la CI
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
(`target/debug/deps/marklite_lib-*`) avec un utilisateur normal. L'instance unique
sous Linux demande un bus D-Bus de session (`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : « Onglets (phase 4) », « Phase 5 », « Phase 6, étape 1 »
  (fichiers reçus, file tirée par le front, fermeture en cours, instance unique, garde
  de taille, Cmd+Q) et « Pièges connus ».
- `ROADMAP.md` : phase 6 (étape 1, limites ; étapes 2 et 3 à venir).
