# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 3 de la phase 5
(dernière étape de la phase), le 17/12/2026.

## État actuel

- Base : `origin/main` = `eff12e6`. Phase 4 validée ; phase 5, étapes H, 1, 1 bis et 2
  validées (recette Windows du 17/12/2026, cas 5.1 à 5.28).
- **Étape 3** (J1, 5.5 images locales, 5.6 glisser-déposer) livrée, en attente de
  revue, de CI et de recette. **Phase 5 terminée côté développement** ; elle sera
  validée après la recette de cette étape.
- **Ne pas commencer la phase 6** sans la validation de Jonathan.
- Commits depuis `origin/main` : `test(J1)`, `feat(5.5)`, `feat(5.6)`,
  `docs(phase 5, étape 3)`.
- Livraison : `marklite-phase5-etape-3-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : 918 tests TS + 1 mesure ignorée, 81 tests Rust (dont lecture seule, exécutés hors root), clippy (Linux et cible Windows), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (étape 3)                                                                                                                                  |
| Compilation (CI, 3 systèmes)                 | non exécuté (étape 3) ; compilation Linux locale réussie                                                                                               |
| Recette manuelle Windows                     | non faite (étape 3)                                                                                                                                    |

Vérifié dans l'application compilée sous Linux (WebDriver, pas une recette) :

- images : PNG relatif et SVG affichés par des URL `blob:` ; SVG avec `<script>` et
  `onload` sans effet ; cadres pour une image absente, un faux PNG, une image distante
  et `//serveur/...` ; aucune requête vers l'extérieur, aucune violation de CSP ;
- dépôt : navigations forcées vers `file:`, `https:`, `data:`, `tauri://localhost/autre`
  et un lien relatif refusées, page et état intacts (la règle de navigation a été
  resserrée après avoir vu une navigation interne remplacer la page) ; dépôt HTML5
  annulé ; événement `marklite://drop` émis depuis la page : traité (élément inconnu
  signalé, PDF ignoré avec un message).
- **Non vérifié dans l'application** : un vrai glisser-déposer de fichiers depuis le
  système (impossible sous Xvfb). À faire en recette.

## Ce que l'étape 3 a ajouté

- J1 `tests/helpers/perf.ts` : `measurePair`, `expectRatioWithinBudget` (rapport
  médian de mesures entrelacées) ; `perf-rich-content-dom` les utilise.
- 5.5 Rust : `image.rs` (extensions, signatures, 20 Mo), `paths.rs`
  (`resolve_image_target`, `is_network_path`, `percent_decode`), `fs_ops::read_image`,
  commande `read_image` (réponse binaire), erreurs `imageTooLarge`, `notAnImage`,
  `networkPathRefused`, `imageNotLocal`. Front : `editor/rich-image.ts`,
  `state/images.ts`, `ImageSource` (`types.ts`), cache par onglet (`tab-factory.ts`),
  `beforeDocumentLoad(content, file)`, textes `image`. CSP : `blob:` dans `img-src`
  (`tests/csp.test.ts`). Fixture 17.
- 5.6 Rust : `drop.rs` (registre des dépôts, classement, `navigation_allowed`),
  `fs_ops::check_image`, `paths::image_uri`, commandes `insert_dropped_image` et
  `open_dropped`, erreur `unknownDrop`, greffon de navigation et `on_window_event`
  (`lib.rs`), `dragDropEnabled: true`. Front : `commands/drop.ts`,
  `commands/drop-guard.ts` (installé juste après R1), `DropApi` (`ipc`),
  `Workspace.openDropped`, `EditorAdapter.placeCursorAt`, textes `drop`.
- Tests existants adaptés, voulus : `paste-dom` (CSP avec `blob:`), contrat IPC (trois
  commandes), banc d'onglets (`readImage`, `openDropped`, source d'images comme
  `main.ts`), `fake-adapter` (`placeCursorAt`).

## Journal de diagnostic : où le trouver

- **Windows** : `%LOCALAPPDATA%\io.github.marklite\logs\marklite.log` (coller ce
  chemin dans la barre d'adresse de l'Explorateur). Jusqu'à 3 fichiers de 1 Mo
  (les plus anciens portent la date dans leur nom).
- Linux : `~/.local/share/io.github.marklite/logs/` ; macOS :
  `~/Library/Logs/io.github.marklite/`.
- Contenu : décisions seulement (modes, tailles, risques détectés, chemins), jamais
  le texte des documents. Pour 4.42, les lignes utiles sont `onglets.ouvrir`
  (`reuse`, `tabMode`), `onglets.ouvrir.déjà-ouvert`, `mode.prepareForContent`
  (`wantsRich`, `risks`, `tooLarge`, `decision`) et `mode.message.ouvert-en-brut`.

## Points à vérifier en recette (suggestions pour la supervision)

- `tests/fixtures/17-images.md` placé avec quelques images (relative, dossier avec
  espaces, `file:///` d'un autre lecteur) : affichage en formaté ; bascule et
  enregistrement sans édition : fichier identique ; édition : comparer à
  `17-images.rich.md`.
- Document jamais enregistré : image relative signalée, absolue affichée ; après
  « Enregistrer sous », la relative s'affiche.
- Image de plus de 20 Mo, faux `.png`, image sur `\\serveur\partage` (aucun accès
  réseau : à vérifier avec un serveur injoignable, l'affichage doit être immédiat),
  image distante (cadre, aucune requête).
- Deux onglets avec le même texte `![x](a.png)` dans deux dossiers : chaque onglet
  montre sa propre image.
- Glisser-déposer depuis l'Explorateur : une puis plusieurs images (ordre), en brut
  et en formaté, au point de dépôt ; un `.md` (ouvert, ou onglet réactivé) ; un
  dossier et un PDF (message) ; un lien et une image depuis un navigateur, du texte
  sélectionné : la page reste, rien n'est perdu.
- Mémoire : ouvrir et fermer plusieurs fois un document avec de grandes images.

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée.
- Édition d'un lien existant : non demandée, notée en limite.
- Curseur placé avant un « . » final au retour en mode formaté (ancre D1 / E1) :
  correction ou limite documentée.

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo check --target x86_64-pc-windows-msvc --tests   # compile les tests #[cfg(windows)]
RANDOM_SEED=7 RANDOM_OPS=2000 pnpm vitest run tests/workspace-random-dom.test.ts   # autre graine
CI=1 pnpm test                                    # tests de performance avec la marge de la CI
git fetch origin +refs/heads/revue:refs/remotes/origin/revue   # branche revue
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
(`target/debug/deps/marklite_lib-*`) avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : « Onglets (phase 4) », « Phase 5 » (chargement à la demande,
  étape 2, étape 3 : images, CSP, dépôt, page jamais remplacée) et « Pièges connus »
  (vues d'image réutilisées entre documents, `docId` au chargement, garde de
  navigation, chemins réseau refusés avant tout accès).
- `ROADMAP.md` : phase 5 (étapes 1 à 3, limites) ; phase 6 à venir.
