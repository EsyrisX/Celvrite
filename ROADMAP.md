# ROADMAP

Avancement de MarkLite. Légende : [x] fait, [ ] à faire, [~] partiel.
Toute fonctionnalité du cahier des charges initial figure ici et ne doit pas être retirée.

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
- [ ] **P3** Faire évoluer `EditorAdapter` et le suivi « modifié » pour deux éditeurs
      (référence enregistrée commune, remplacement du contenu sans marquer enregistré,
      plusieurs abonnés). Prérequis direct de la phase 2.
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

## Phase 2 : mode formaté [ ] en attente de validation

- [ ] Milkdown (`@milkdown/kit`, plugins CommonMark + GFM) chargé uniquement au premier
      passage en mode formaté (`import()` dynamique)
- [ ] Bascule brut / formaté (bouton + Ctrl+E), mode par défaut configurable
- [ ] Bascule sans édition : Markdown restitué à l'octet près
- [ ] Bascule avec édition : sérialisation, normalisations connues et documentées
- [ ] Avertissement avant le mode formaté si le document contient des éléments qu'il ne
      sait pas restituer (front matter, HTML brut, notes, liens de référence...)
- [ ] Conserver au mieux la position du curseur et du défilement
- [ ] Seuil de taille au-delà duquel le mode formaté est déconseillé (à mesurer)
- [ ] Tests d'aller-retour sur un corpus couvrant toute la syntaxe (`tests/fixtures/`)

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
