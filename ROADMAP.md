# ROADMAP

Avancement de MarkLite. Légende : [x] fait, [ ] à faire, [~] partiel.
Toute fonctionnalité du cahier des charges initial figure ici et ne doit pas être retirée.

## Niveaux de validation

Quatre niveaux, présentés séparément dans chaque bilan et dans `HANDOVER.md`, jamais
confondus. Une compilation réussie ne valide pas le fonctionnement. Une phase n'est
« validée » qu'après la recette manuelle de Jonathan (étiquette `phase-N-validated`).

| Niveau                                       | Ce qu'il prouve                                                        |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | Le comportement testé est correct sous Linux                           |
| Tests automatisés (CI Linux, Windows, macOS) | Idem sur les trois systèmes (`.github/workflows/ci.yml`)               |
| Compilation (CI, 3 systèmes)                 | L'application se compile et s'empaquette, rien de plus                 |
| Recette manuelle Windows                     | Le comportement réel, vérifié par Jonathan (`docs/RECETTE-WINDOWS.md`) |

État actuel (phase 2 et corrections A1 à A4) :

| Niveau                                       | Statut                                                   |
| -------------------------------------------- | -------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi (178 TS + 1 mesure ignorée, 33 Rust, clippy, fmt) |
| Tests automatisés (CI Linux, Windows, macOS) | non exécutés (en attente d'envoi par la supervision)     |
| Compilation (CI, 3 systèmes)                 | non exécutée (en attente d'envoi par la supervision)     |
| Recette manuelle Windows                     | non faite                                                |

## Recette manuelle

Procédure : [`docs/RECETTE-WINDOWS.md`](docs/RECETTE-WINDOWS.md) (rédigée par la
supervision, exécutée par Jonathan sur Windows avec l'installateur de la CI).

| Phase   | Date | Résultat  |
| ------- | ---- | --------- |
| Phase 1 | -    | non faite |
| Phase 2 | -    | non faite |

## Phase 1 : socle et mode brut [x] terminée (revue technique le 14/12/2026)

- [x] Tauri 2 + Vite + TypeScript strict, ESLint, Prettier, Vitest, `cargo test`, clippy
- [x] Mode brut CodeMirror 6 (CommonMark + GFM, coloration)
- [x] Ouvrir / Enregistrer / Enregistrer sous (dialogues natifs côté Rust)
- [x] UTF-8, BOM conservé, fins de ligne LF / CRLF conservées
- [x] Écriture atomique (fichier temporaire + renommage), liens symboliques et droits conservés
- [x] Indicateur de modification (● dans le titre), titre de fenêtre
- [x] Confirmation avant de perdre des modifications (nouveau, ouvrir, fermeture)
- [x] Erreurs Rust typées, messages en français centralisés
- [x] Raccourcis Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Maj+S
- [x] README provisoire, licence MIT

Constat de la revue : 25 tests TS et 15 tests Rust passent, lint / format / clippy OK.

### Corrections issues de la revue (à faire avant ou au début de la phase 2)

- [x] **P1** `save_file` accepte n'importe quel chemin envoyé par le front : limiter aux
      chemins ouverts ou choisis par un dialogue (identifiant de document côté Rust).
      Fait le 14/12/2026 : registre `registry.rs` (état Tauri) `DocId -> chemin`, rempli
      uniquement par `open_file_dialog` et `save_file_as`. `save_file` ne reçoit plus
      qu'un `docId` (erreur `unknownDocument` sinon). `save_file_as` conserve
      l'identifiant (prêt pour les onglets). Nouvelle commande `release_document`.
- [x] **P2** Fichier temporaire au nom fixe créé avec `File::create` : passer à un nom
      unique créé de façon exclusive (`tempfile::NamedTempFile::new_in` + `persist`).
      Fait le 14/12/2026 : `tempfile::Builder` (nom aléatoire, création exclusive),
      droits d'origine conservés, umask respecté pour un nouveau fichier (et non 0600),
      synchronisation du dossier après renommage sous Unix.
- [x] **P3** Faire évoluer `EditorAdapter` et le suivi « modifié » pour deux éditeurs
      (référence enregistrée commune, remplacement du contenu sans marquer enregistré,
      plusieurs abonnés). Prérequis direct de la phase 2.
      Fait le 14/12/2026 (phase 2) : `getMarkdown`, `setMarkdown(md, { resetHistory })`,
      `revision`, `matches`, `onChange` multi-abonnés, `getCursorHint` / `setCursorHint`,
      `setVisible` ; `load`, `snapshot`, `markSaved` conservés. `DocumentSession`
      (`src/state/session.ts`) porte la référence enregistrée commune aux deux éditeurs.
- [x] **P4** Tests manquants : adaptateur CodeMirror réel (DOM simulé), contrat des
      arguments IPC, échec d'écriture (nettoyage du temporaire, fichier d'origine intact).
      Fait le 14/12/2026 : `tests/raw-editor-dom.test.ts` (jsdom pour ce fichier seul),
      contrat partagé `src-tauri/ipc-contract.json` vérifié par
      `tests/ipc-contract.test.ts` et par le test Rust `commands::ipc_contract`,
      tests Rust de panne avant renommage et de dossier en lecture seule (sauté sous
      root, exécuté avec un utilisateur normal et en CI).

Après corrections : 44 tests TS et 33 tests Rust passent, lint / format / clippy OK.

### Points mineurs relevés (non bloquants)

- [~] Un fichier avec des CR isolés (ancien format Mac) est converti en LF au premier
  enregistrement : à documenter, et à signaler dans la barre d'état (phase 4).
  Documenté (README, `document.rs`) et testé ; signalement dans la barre d'état
  reporté à la phase 4.
- [x] Fermer la fenêtre pendant un enregistrement ou un dialogue ne fait rien
      (sans message) : mettre l'opération en attente plutôt que l'ignorer.
      Fait : `canClose` attend la fin de l'opération en cours puis traite la fermeture ;
      plusieurs demandes rapprochées partagent une seule question.
- [ ] macOS : vérifier que Cmd+Q passe bien par la confirmation (sinon gérer
      `ExitRequested` côté Rust).
- [ ] Pas de garde sur la taille des fichiers ouverts (avertir au-delà d'un seuil, phase 6).

## Phase 2 : mode formaté [x] terminée le 14/12/2026 (en attente de validation)

- [x] Milkdown (`@milkdown/kit` 7.25, presets CommonMark + GFM, historique, cases à
      cocher des tâches) chargé uniquement au premier passage en mode formaté
      (`import()` dynamique). Vérifié à chaque `pnpm check` par
      `scripts/check-bundle.mjs` : paquet initial 538 Ko inchangé, Milkdown dans un
      fichier séparé (473 Ko JS + son CSS).
- [~] Bascule brut / formaté (bouton + Ctrl+E) [x], indicateur de chargement [x] ;
  mode par défaut configurable : réglage `defaultMode` persisté et appliqué au
  démarrage [x], interface pour le modifier dans le panneau de paramètres (phase 4) [ ]
- [x] Bascule sans édition : Markdown restitué à l'octet près (session : l'éditeur
      quitté n'est jamais resynchronisé s'il n'a pas changé ; Milkdown renvoie sa source
      tant que le document est identique). Testé sur tout le corpus.
- [x] Bascule avec édition : sérialisation, normalisations connues et documentées
      (`tests/fixtures/README.md`), retour en brut par remplacement minimal annulable
      d'un seul Ctrl+Z
- [x] Avertissement avant le mode formaté (dialogue natif `ask_confirm`, une fois par
      document) : front matter, liens de référence, liens wiki `[[...]]` (A3), formules
      mathématiques (nouveau
      constat : non gérées avant la phase 5), HTML brut (fidèle mais non rendu).
      Notes de bas de page : mesurées fidèles sur le corpus, pas d'avertissement.
      Document à risque ou trop gros ouvert alors qu'on est en mode formaté : on repasse
      en brut AVANT de charger le contenu (A2), avec un message d'information.
- [x] Conserver au mieux la position du curseur et du défilement (bloc de premier niveau
      contenant le curseur, sinon position relative ; retour sans édition : état
      CodeMirror intact, curseur et historique compris)
- [x] Seuil de taille : 100 Ko. Mesures dans l'application (WebKitGTK, rendu logiciel,
      2 cœurs), premier passage compris : 25 Ko 0,9 s ; 50 Ko 1,3 s ; 100 Ko 1,7 s ;
      200 Ko 3,5 s. Mesure reproductible côté Node :
      `BENCH=1 pnpm vitest run tests/perf-rich.test.ts --reporter=verbose`.
- [x] Tests d'aller-retour sur un corpus couvrant toute la syntaxe (`tests/fixtures/`,
      10 documents + fichiers de référence `.rich.md`, stabilité vérifiée)

Après la phase 2 : 163 tests TS passent, plus 1 mesure optionnelle ignorée par défaut,
et 33 tests Rust passent, lint / format / clippy OK.

### Corrections issues de la revue de la phase 2

- [x] **A1** Ouvrir un document (ou « Nouveau ») pendant le premier chargement du mode
      formaté supprimait l'avertissement : `ModeController` compte les documents chargés
      et revérifie si le document a changé pendant la bascule.
- [x] **A2** En mode formaté, un document trop gros ou à risque était chargé dans
      Milkdown avant la vérification : le mode est maintenant décidé avant le chargement
      (`FileController.beforeDocumentLoad` -> `ModeController.prepareForContent`).
- [x] **A3** Liens wiki `[[Page]]` et `#tag` en début de ligne documentés (fixture 10) ;
      avertissement pour les liens wiki, pas pour les tags.
- [x] **A4** Formulation du nombre de tests corrigée.

Après corrections : 178 tests TS passent, plus 1 mesure optionnelle ignorée par défaut,
et 33 tests Rust passent, lint / format / clippy OK.

### Limites connues de la phase 2

- [ ] Windows, fichier en lecture seule (recette 1.9 et 1.17), **risque identifié à la
      lecture du code, non vérifié** : l'écriture atomique recopie l'attribut
      « lecture seule » sur le temporaire avant le renommage ; le renommage échoue
      (attendu), mais Windows refuse ensuite de supprimer un fichier en lecture seule :
      un `.marklite-tmp` pourrait rester dans le dossier (`src-tauri/src/fs_ops.rs`).
      Correction possible : ne recopier les droits qu'après le renommage sous Windows,
      ou retirer l'attribut avant le nettoyage.
- [ ] Après une édition en mode brut, repasser en mode formaté vide l'historique
      d'annulation du mode formaté (les deux modèles diffèrent).
- [ ] Mode brut : le front matter est coloré comme un titre souligné (cosmétique).
- [ ] Mode formaté : les images à chemin relatif ne s'affichent pas encore (phase 5,
      accès aux fichiers locaux) ; les images distantes sont bloquées par la CSP.
- [ ] Mode formaté : les raccourcis de mise en forme de Milkdown (Ctrl+B, Ctrl+I...)
      fonctionnent déjà, mais seront formalisés et alignés avec le mode brut en phase 3.

## Phase 3 : barre d'outils et raccourcis [ ]

- [ ] Fonctionne dans les deux modes (syntaxe insérée en brut, mise en forme en formaté)
- [ ] Annuler / Rétablir ; titres H1 à H6 (menu), paragraphe
- [ ] Gras, italique, barré, code en ligne
- [ ] Listes à puces, numérotées, de tâches ; citation ; bloc de code (choix du langage) ;
      ligne horizontale
- [ ] Lien, image (fichier, URL, glisser-déposer)
- [ ] Tableau (insertion lignes / colonnes, ajout / suppression en mode formaté)
- [ ] Formule (KaTeX en ligne et bloc), diagramme Mermaid (insertion)
- [ ] État actif des boutons selon la position du curseur
- [ ] Raccourcis : Ctrl+W, Ctrl+Tab, Ctrl+B, Ctrl+I, Ctrl+K, Ctrl+F, Ctrl+H, Ctrl+E,
      zoom Ctrl+molette / Ctrl+plus / Ctrl+moins
- [ ] Infobulles avec raccourci, `aria-label` sur tous les boutons

## Phase 4 : interface [ ]

- [ ] Onglets multiples, ● par onglet, confirmation à la fermeture d'un onglet modifié
- [ ] Fichiers récents (persistés dans le dossier de configuration)
- [ ] Barre d'état : mots, caractères, ligne / colonne, encodage, fin de ligne, mode
- [~] Thèmes : suivi du système fait ; choix manuel clair / sombre à faire
- [ ] Rechercher / remplacer (casse, regex en mode brut)
- [ ] Mode concentration
- [ ] Panneau de paramètres persisté (thème, police, taille, mode par défaut, sauvegarde auto)
- [~] Textes centralisés pour traduction future (fait pour l'existant, à maintenir)

## Phase 5 : contenu riche [ ]

- [ ] Tableaux avancés
- [ ] KaTeX, Mermaid, coloration des blocs de code, chargés à la demande
- [ ] Images par glisser-déposer

## Phase 6 : intégration système et sécurité des données [ ]

- [ ] Association des extensions `.md` et `.markdown`, ouverture par double-clic
      (le chemin reçu en argument doit être inscrit dans `DocumentRegistry` côté Rust,
      jamais renvoyé par le front)
- [ ] Instance unique (un fichier ouvert alors que l'app tourne s'ouvre dans un onglet)
- [ ] Surveillance du fichier : proposer de recharger s'il est modifié ailleurs
- [ ] Sauvegarde automatique optionnelle et récupération après plantage
- [ ] Export HTML autonome et export PDF

## Phase 7 : finitions et publication [ ]

- [ ] Réduire la taille du JavaScript initial (aujourd'hui 540 Ko, 186 Ko gzip)
- [ ] Optimisation du démarrage et du binaire
- [ ] README complet, capture d'écran, `CONTRIBUTING.md`, `docs/demo.md`
- [ ] `ci.yml` : lint et tests TS + Rust sur chaque push et pull request
- [ ] `release.yml` : `tauri-action` sur tag `v*` (Windows, Linux, macOS)
- [ ] Tests sur Windows et macOS (via la CI)
