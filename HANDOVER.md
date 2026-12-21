# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 bis de la
phase 6 (CI rouge après Rust 1.100), le 21/12/2026.

## État actuel

- Base : `origin/revue` = `2caf951` (phase 6, étape 2 livrée et recettée par la
  supervision : `docs(recette): phase 6, étape 2 (6.15 à 6.40…)`). `origin/main` =
  `ef8981f` (étape 1 validée).
- **Phase 6, étape 2 bis** livrée : la CI était rouge depuis Rust 1.100 (règle clippy
  `chunks_exact_to_as_chunks` sur `src-tauri/src/image.rs`).
  - `fix(K1)` : `as_chunks::<4>()` dans `is_avif`, même comportement, test ajouté
    avant le changement.
  - `ci(K2)` : `rust-toolchain.toml` (Rust 1.100.1, clippy, rustfmt), utilisé par la CI
    au lieu de `@stable` ; test `tests/toolchain.test.ts`.
  - `docs(phase 6, étape 2 bis)`.
- **Ne pas commencer l'étape 3** (exports HTML et PDF) sans la validation d'EsyrisX.
- Livraison : `marklite-phase6-etape-2bis-<hash>.bundle` (`origin/revue..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

Étape 2 bis, contrôles faits avec la version figée (Rust 1.100.1) :

| Niveau                                       | Statut                                                                                                                                                                                |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi : 997 tests TS + 1 mesure ignorée, 120 tests Rust (aussi exécutés hors root), clippy (Linux, cible Windows, cible macOS aarch64 en vérification de types), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (étape 2 bis : à confirmer au premier run avec `rust-toolchain.toml`)                                                                                                     |
| Compilation (CI, 3 systèmes)                 | non exécuté (étape 2 bis)                                                                                                                                                             |
| Recette manuelle Windows                     | sans objet pour K1 et K2 (aucun changement visible) ; étape 2 recettée par la supervision                                                                                             |

Rappel de l'étape 2 (avant la recette) :

Vérifié dans l'application compilée sous Linux (WebDriver, Xvfb, xdotool, D-Bus de
session ; pas une recette) :

- 6.7 : fichier modifié par un autre programme, onglet sans modification : rechargé avec
  message ; onglet modifié : question ; Entrée : version gardée (message) ; Échap :
  décision reportée, rien rechargé, pas de nouvelle question au retour du focus ;
  fichier supprimé : onglet « modifié » et message ; Ctrl+S après « Garder » : écrit
  notre version, aucune question.
- 6.8 : frappe dans un document sans titre et dans un document dont le fichier a
  disparu ; copies écrites après 2 s ; `kill -9` ; relance : question « Récupération »,
  Entrée : texte récupéré, onglet « ● », message ; copie reprise par la nouvelle
  session.
- **Défaut trouvé ainsi et corrigé** (`fix(6.7)`) : avec deux boutons, Échap
  choisissait « Recharger » sous GTK.
- **Non vérifié dans l'application** : « Recharger » choisi par un clic (le focus GTK
  n'a pas pu être amené sur ce bouton au clavier sous Xvfb ; couvert par les tests TS) ;
  l'effacement des copies à la fermeture normale (WebDriver arrête l'application ;
  couvert par un test Rust) ; la sauvegarde automatique (tests TS seulement) ; macOS.

## Ce que l'étape 2 a ajouté

- Rust : `document::Fingerprint` (SHA-256, forme hexadécimale) ;
  `DocumentRegistry` : empreinte connue, écritures en cours, état signalé
  (`register_known`, `rebind_known`, `write_known`, `compare`, `report`,
  `set_changed_hook`) ; `fs_ops::read_document_known`, `fingerprint_file` ;
  `watch.rs` (fil `marklite-watch`, regroupement, dossiers surveillés) ;
  `recovery.rs` (`RecoveryStore`, verrou de session, copies) ; commandes
  `file_status`, `reload_file`, `confirm_reload`, `ask_choice` (trois boutons),
  `recovery_save`, `recovery_clear`, `recovery_pending`, `recovery_restore`,
  `recovery_discard` ; `RunEvent::Exit` efface les copies de la session.
  Dépendances : `notify` 9.0.1 (CC0-1.0), `sha2` 0.11 (déjà présente) ;
  `rust-version` 1.91.
- Front : `state/file-watch.ts` (`FileWatcher`), `state/recovery.ts`
  (`RecoveryWriter`, `restoreAfterCrash`), `state/auto-save.ts` (`AutoSaver`) ;
  `FileController.reload`, `adoptRecovered`, `saveQuietly`, `busy`, `onSaved` ;
  `DocumentSession.setDiverged` ; `Workspace.whenNoClosing`, `closing`,
  `onRemove`, `openRecovered` ; `WatchApi`, `ChoiceApi` (file des dialogues),
  `RecoveryApi` ; réglage `autoSave` (panneau de paramètres) ; textes `watch`,
  `recovery`, `autoSave`.
- Tests : `file-watch-dom`, `recovery-dom`, `auto-save-dom`, contrat IPC ; Rust dans
  `registry.rs`, `watch.rs` (dont le vrai observateur inotify), `recovery.rs` (dont
  un vrai plantage : le test relance son exécutable, qui écrit une copie puis
  `abort()`), `commands.rs`, `fs_ops.rs`, `document.rs`. Adaptés, voulus :
  `settings-panel-dom` et `settings` (réglage au lieu de la mention « à venir »),
  `helpers/clock.ts` (horloge manuelle partagée), `single-instance` (récupération
  traitée après les greffons).

## Journal de diagnostic et copies de récupération

- **Journal, Windows** : `%LOCALAPPDATA%\io.github.marklite\logs\marklite.log`. Linux :
  `~/.local/share/io.github.marklite/logs/` ; macOS : `~/Library/Logs/io.github.marklite/`.
  Jamais de texte de document. Lignes utiles : `surveillance : n document(s) à
vérifier`, `surveillance.modifié.rechargement`, `surveillance.modifié.question`,
  `surveillance.modifié.réponse choice=…`, `surveillance.disparu`, `récupération.copie`,
  `récupération : session précédente non terminée`, `récupération.proposée`,
  `sauvegarde-auto.enregistré`, `sauvegarde-auto.suspendue`.
- **Copies de récupération** (elles contiennent le texte) : Windows
  `%APPDATA%\io.github.marklite\recovery\`, Linux `~/.local/share/io.github.marklite/recovery/`,
  macOS `~/Library/Application Support/io.github.marklite/recovery/`.
  `copy-<session>-<onglet>.json` et `session-<id>.lock` (verrou de l'instance en cours).

## Points à vérifier en recette (suggestions pour la supervision)

- **Modifié ailleurs, sans modification** : ouvrir `a.md`, le modifier et
  l'enregistrer dans le Bloc-notes : MarkLite recharge, message, pas de « ● ».
- **Modifié ailleurs, avec modifications** : taper dans MarkLite, modifier le fichier
  dans le Bloc-notes : question ; Entrée = « Garder ma version » ; refaire, cliquer
  « Recharger » ; refaire, Échap = reporté (pas de nouvelle question en revenant à la
  fenêtre ; elle revient en changeant d'onglet puis en revenant).
- Même chose avec l'onglet **en arrière-plan** (question à l'activation), et avec
  MarkLite **réduit** (question au retour du focus).
- **Supprimé / renommé** dans l'Explorateur : onglet « ● », message ; Ctrl+S recrée le
  fichier ; remettre le fichier identique (Ctrl+Z dans l'Explorateur) : plus de « ● ».
- Enregistrement par MarkLite (Ctrl+S, plusieurs fois de suite) : **jamais** de
  rechargement ni de question.
- Fichier rendu non UTF-8 (enregistré en « ANSI » par le Bloc-notes) : pas de
  rechargement, texte gardé, message.
- Fichier sur un **lecteur réseau** : modification depuis un autre poste ; si rien ne
  se passe, cliquer ailleurs puis revenir à MarkLite (vérification au focus).
- **Plantage simulé sous Windows** : taper dans deux onglets (un sans titre, un
  fichier), attendre 3 s, puis dans un terminal `taskkill /F /IM marklite.exe` (ou le
  Gestionnaire des tâches, « Fin de tâche » sur MarkLite). Relancer : une question par
  document ; « Récupérer » (Entrée), « Ignorer » (copie effacée), « Plus tard »
  (Échap : proposée au lancement suivant). Vérifier le dossier
  `%APPDATA%\io.github.marklite\recovery\` : vide après une fermeture normale.
- Récupération d'un fichier **modifié depuis la copie** (le modifier dans le
  Bloc-notes avant de relancer) : avertissement dans la question et dans le message.
- **Sauvegarde automatique** (paramètres) : désactivée par défaut ; activée, le
  fichier est écrit 5 s après la dernière frappe ; jamais pour « Sans titre » ; fichier
  en lecture seule : un seul message, puis plus rien jusqu'à un Ctrl+S réussi.

## Décisions en attente d'EsyrisX

- **« Décider plus tard » / « Plus tard »** : troisième bouton ajouté aux deux
  questions de l'étape (ta décision en prévoyait deux). Raison : sous GTK, Échap active
  le bouton à la place `CANCEL`, et rfd 0.18 y met le second bouton d'un dialogue à
  deux boutons personnalisés ; vu dans l'application, Échap rechargeait le fichier.
  À valider, ou à remplacer par un dialogue de l'application (HTML) à deux boutons.
- Étape 3 (exports HTML et PDF) : proposition dans le bilan de l'étape 1.
- Plus anciennes, toujours ouvertes : bouton par défaut de l'avertissement avant le
  mode formaté (E2) ; édition d'un lien existant ; curseur avant un « . » final.

## Commandes essentielles

Rust : la version de `rust-toolchain.toml` (1.100.1) est choisie automatiquement par
rustup, à la racine comme dans `src-tauri` (`rustc --version` pour vérifier). Pour passer
à une nouvelle version : modifier `channel`, puis refaire clippy Linux et cible Windows.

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
sous Linux demande un bus D-Bus de session (`dbus-run-session -- ...`). Le test du vrai
plantage relance le binaire de test lui-même (`recovery::tests::crash_child`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, Git.
- `ARCHITECTURE.md` : « Phase 6, étape 1 », « Phase 6, étape 2 » (empreintes, dossier
  surveillé, rechargement en deux temps, `setDiverged`, questions à trois boutons,
  copies de récupération : où, quoi, quand elles disparaissent) et « Pièges connus ».
- `ROADMAP.md` : phase 6 (étapes 1 et 2, limites ; étape 3 à venir).
