# ROADMAP

Avancement de Velin. Légende : [x] fait, [ ] à faire, [~] partiel.
Toute fonctionnalité du cahier des charges initial figure ici et ne doit pas être retirée.

## Niveaux de validation

Quatre niveaux, présentés séparément dans chaque bilan et dans `HANDOVER.md`, jamais
confondus. Une compilation réussie ne valide pas le fonctionnement. Une phase n'est
« validée » qu'après la recette manuelle d'EsyrisX (étiquette `phase-N-validated` pour
les phases 1 à 7 ; depuis, une version est publiée par l'étiquette `v<X.Y.Z>`).

| Niveau                                       | Ce qu'il prouve                                                       |
| -------------------------------------------- | --------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | Le comportement testé est correct sous Linux                          |
| Tests automatisés (CI Linux, Windows, macOS) | Idem sur les trois systèmes (`.github/workflows/ci.yml`)              |
| Compilation (CI, 3 systèmes)                 | L'application se compile et s'empaquette, rien de plus                |
| Recette manuelle Windows                     | Le comportement réel, vérifié par EsyrisX (`docs/RECETTE-WINDOWS.md`) |

État actuel : phases 1 à 7 terminées, la 7 validée par la recette Windows du
23/12/2026. **Velin 0.1.0 et 0.1.1 publiées** le 23/12/2026 ; la 0.1.2 est abandonnée
(jamais publiée). **Celvrite 0.2.0 publiée** le 23/12/2026 (renommage ; recette
Windows faite par EsyrisX, étiquette `v0.2.0`, `main` = `5ad5fbb`). **Celvrite 0.3.0
publiée** le 24/12/2026 (export PMD ; recette Windows faite par EsyrisX, cas 30.1 à
30.16 et 31.1 à 31.10 ; étiquette `v0.3.0` ; `main` = `d6a3c6b`). **Celvrite 0.4.0,
0.4.1 et 0.4.2 publiées** (modifier les fichiers PMD, puis deux versions de
maintenance ; `v0.4.2` = `9e0ff43`). **Celvrite 0.5.0 publiée** le 29/12/2026 (export
PDF sur les trois systèmes ; `v0.5.0` = `fb478dd`). **Celvrite 0.5.1 publiée** le
31/12/2026 (mises à jour au lancement, avec accord ; `v0.5.1` = `7139537`). **0.6.0 en
cours** (branche `version/0.6.0` ; étape 1, étude, acceptée ; étape 2, bouton
« Copier », livrée). Dernière version validée (0.5.1) :

| Niveau                                       | Statut                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 (TS, Rust avec `pmd`, clippy Linux et Windows)             |
| Tests automatisés (CI Linux, Windows, macOS) | 0.5.1 : réussi (`9a26521`, CI 52764291955)                                          |
| Compilation (CI, 3 systèmes)                 | 0.5.1 : réussi (essai à blanc 52764290800 ; essai signé 52930510697, 52933108484)   |
| Recette manuelle Windows                     | 0.5.1 : cas 52.1 à 52.12 et 53.1 à 53.13 faits par EsyrisX le 31/12/2026, conformes |

## Recette manuelle

Procédure : [`docs/RECETTE-WINDOWS.md`](docs/RECETTE-WINDOWS.md) (rédigée par la
supervision, exécutée par EsyrisX sur Windows avec l'installateur de la CI).

| Phase                | Date       | Résultat                                                                                                                                                                                                                                   |
| -------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Phase 1              | 14/12/2026 | cas 1.1 à 1.17 OK (exécutés avec la recette de la phase 2)                                                                                                                                                                                 |
| Phase 2              | 14/12/2026 | Windows 11 Pro 26H2 (build 26300) ; premier passage : tout OK sauf 2.11 (curseur à l'intérieur des blocs), corrigé en D1 puis E1 ; 2.14 : 15,4 Mo (processus principal seul) ; recette finale : tout OK, `phase-2-validated` sur `8b017ec` |
| Phase 3, étape 1     | 14/12/2026 | cas 3.1 à 3.13 OK (barre de mise en forme, 3.1 à 3.4)                                                                                                                                                                                      |
| Phase 3, étape 2     | 15/12/2026 | cas 3.14 à 3.28 OK (insertions, raccourcis, zoom) ; défauts relevés pendant la recette : lignes vides écrites en `<br />` (F1) et Maj+Entrée dans un titre ou une cellule (F2), corrigés à l'étape F                                       |
| Phase 3, étape F     | 15/12/2026 | cas 3.29 à 3.31 OK (lignes vides, sauts de ligne) ; phase 3 validée, `phase-3-validated` sur `46a4eba`                                                                                                                                     |
| Phase 4, R1          | 15/12/2026 | cas R.1 à R.6 OK (F5, Ctrl+R et variantes sans effet)                                                                                                                                                                                      |
| Phase 4, étape 2     | 16/12/2026 | cas 4.19 à 4.32 OK (barre d'état, rechercher / remplacer, raccourcis) et R.1 à R.6 OK                                                                                                                                                      |
| Phase 4, étape 3     | 16/12/2026 | cas 4.33 à 4.48 OK **sauf 4.42** (mode par défaut « formaté » : `front-matter.md` et `gros.md` ouverts en formaté, sans message ; Windows seulement), corrigé à l'étape G                                                                  |
| Phase 5, H, 1, 1 bis | 17/12/2026 | cas 5.1 à 5.14 (coloration, formules, `\$` de l'auteur, onglet réutilisé) ; étapes validées, `main` = `7affe98`                                                                                                                            |
| Phase 5, étape 2     | 17/12/2026 | cas 5.15 à 5.28 (Mermaid, tableaux) ; étape validée, `main` = `189ac5f`                                                                                                                                                                    |
| Phase 4, étape G     | 16/12/2026 | 4.42 conforme avec des fichiers de test corrects (journal : fichiers abîmés par le Bloc-notes) ; phase 4 validée, `phase-4-validated` sur `dc9195e`                                                                                        |
| 0.5.1, étape 3 (52)  | 31/12/2026 | cas 52.1 à 52.12 OK (question et réglage des mises à jour) : question au premier lancement, « Plus tard », « Ne jamais vérifier », réglage dans les Paramètres, une seule vérification par lancement, échec silencieux, textes anglais     |
| 0.5.1, essai (53)    | 31/12/2026 | cas 53.1 à 53.13 OK sur le dépôt d'essai (clé d'essai) : mise à jour automatique 0.5.1 vers 0.5.2, « Annuler » sans installation, « Me prévenir seulement » sans téléchargement, signature fausse refusée, « Ignorer cette version »       |
| Phase 7, v0.1.0      | 23/12/2026 | cas 7.44 à 7.50 sur les installateurs du brouillon de `release.yml` (sommes SHA-256, page du brouillon, installation, non-régression) ; brouillon publié, `phase-7-validated` et `v0.1.0` sur `2422374`                                    |

Le défaut du collage de Markdown en mode formaté (D2) n'a pas été trouvé par la recette,
mais dans le code, par la supervision.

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

## Phase 2 : mode formaté [x] validée le 14/12/2026 (`phase-2-validated`, `8b017ec`)

- [x] Milkdown (`@milkdown/kit` 7.25, presets CommonMark + GFM, historique, cases à
      cocher des tâches) chargé uniquement au premier passage en mode formaté
      (`import()` dynamique). Vérifié à chaque `pnpm check` par
      `scripts/check-bundle.mjs` : paquet initial 538 Ko inchangé, Milkdown dans un
      fichier séparé (473 Ko JS + son CSS).
- [x] Bascule brut / formaté (bouton + Ctrl+E) [x], indicateur de chargement [x] ;
      mode par défaut configurable : réglage `defaultMode` persisté et appliqué au
      démarrage [x], interface pour le modifier dans le panneau de paramètres (4.14) [x]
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
      contenant le curseur, puis position dans le bloc par une ancre de texte visible,
      D1 ; sinon position relative ; retour sans édition : état CodeMirror intact,
      curseur et historique compris)
- [x] Seuil de taille : 100 Ko de texte (102 400 caractères, fins de ligne comptées pour un caractère) ; la taille sur le disque peut être un peu plus grande (précisé en H2). Mesures dans l'application (WebKitGTK, rendu logiciel,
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
- [x] **C1** Un fichier en lecture seule était écrasé sous Unix (un renommage ignore les
      droits du fichier remplacé) ; sous Windows, refus avec un temporaire peut-être
      laissé sur place. L'écriture vérifie maintenant que la cible est accessible en
      écriture avant de créer le temporaire (`PermissionDenied`, original intact, rien
      en plus dans le dossier). Test sur les trois systèmes.
- [x] **D1** (recette 2.11) Le curseur n'était transmis qu'au niveau des blocs de premier
      niveau (7e élément d'une liste -> 1er élément). `CursorHint` porte une ancre dans
      le bloc : lettres et chiffres visibles avant le curseur (`src/editor/cursor.ts`),
      syntaxe Markdown exclue côté brut ; repli sur le début du bloc. Coût mesuré :
      1,1 ms par bascule sur 100 Ko (jsdom).
- [x] **D2** (trouvé dans le code par la supervision) Le Markdown collé en mode formaté
      devenait du texte ordinaire, échappé à l'enregistrement : module `clipboard` de
      Milkdown activé.
- [x] **E1** (recette 2.11, suite de D1) En fin de mot, de ligne, d'élément de liste ou
      de cellule, le curseur arrivait au début de l'élément suivant : il est maintenant
      placé juste après le dernier caractère retrouvé, sauf en début de mot.
- [x] **E2** (recette) Bouton par défaut de l'avertissement : impossible à changer sans
      inverser l'ordre des boutons, limite documentée ci-dessous.

Après corrections : 203 tests TS passent, plus 1 mesure optionnelle ignorée par défaut,
et 34 tests Rust passent, lint / format / clippy OK.

### Limites connues de la phase 2

- [ ] Après une édition en mode brut, repasser en mode formaté vide l'historique
      d'annulation du mode formaté (les deux modèles diffèrent).
- [ ] Mode brut : le front matter est coloré comme un titre souligné (cosmétique).
- [x] ~~Mode formaté : les images à chemin relatif ne s'affichent pas encore~~ : faites
      en 5.5 ; les images distantes restent bloquées (cadre à leur place).
- [ ] Mode formaté : les raccourcis de mise en forme de Milkdown (Ctrl+B, Ctrl+I...)
      fonctionnent déjà, mais seront formalisés et alignés avec le mode brut en phase 3.
- [ ] Curseur (D1) : quand le texte visible diffère entre les deux modes (entités comme
      `&copy;`, renvois de notes `[^1]`, HTML brut), l'ancre est recherchée par ses
      derniers caractères, puis repli sur le début du bloc. Les blocs eux-mêmes peuvent
      ne pas correspondre un pour un (front matter, définitions de liens).
- [ ] Avertissement avant le mode formaté (E2) : le bouton sélectionné par défaut est
      « Passer en mode formaté » ; Entrée choisit donc l'option risquée (Échap, lui,
      annule et laisse en mode brut). Impossible à changer simplement : le constructeur
      de message de `tauri-plugin-dialog` 2.9 n'a pas d'option de bouton par défaut, et
      `rfd` 0.18 non plus (`MessageDialog` n'a pas ce champ ; sous Windows, la TaskDialog
      est créée avec `nDefaultButton: 0`, c'est-à-dire le premier bouton, celui de
      confirmation ; sous macOS, le premier bouton ajouté est celui par défaut). Seules
      issues : inverser l'ordre des boutons (exclu) ou un dialogue maison.
- [ ] Collage (D2) : un front matter collé en mode formaté est interprété comme du
      Markdown ordinaire, sans avertissement (`tests/fixtures/README.md`).

## Phase 3 : barre d'outils et raccourcis [x] validée le 15/12/2026 (`phase-3-validated`, `46a4eba`)

Découpage validé par EsyrisX le 14/12/2026. Deux livraisons : étape 1 = tâches 3.1 à
3.4 (revue avant de continuer), étape 2 = tâches 3.5 à 3.8.

Découpage en tâches (proposé par la supervision, affiné ici). Chaque tâche a un critère
de validation mesurable et ses dépendances. Rien n'est retiré du cahier des charges :
la liste d'origine est reprise en bas de section, avec la tâche qui couvre chaque point.

- [x] **3.1 Contrat commun de commandes d'édition** (`src/editor/types.ts`).
      Interface pour exécuter une commande (gras, titre N, liste, lien...) et savoir si
      elle est active à la position du curseur, implémentée par les deux éditeurs ; la
      session délègue à l'éditeur actif.
      Critère : tests du contrat avec un faux éditeur ; aucun import de CodeMirror ou de
      Milkdown hors de `src/editor/`. Dépend de : rien.
- [x] **3.2 Implémentation en mode brut** (CodeMirror) : syntaxe Markdown insérée ou
      retirée autour de la sélection (bascule), sur plusieurs lignes pour les listes,
      citations et titres ; état actif déduit de l'arbre syntaxique.
      Critère : tests jsdom pour chaque commande (insertion, retrait, sélection vide,
      sélection multiligne, annulation en un seul Ctrl+Z). Dépend de : 3.1.
- [x] **3.3 Implémentation en mode formaté** (commandes Milkdown).
      Critère : tests jsdom pour chaque commande, Markdown produit vérifié ; une commande
      exécutée puis annulée redonne la source exacte (0 octet modifié). Dépend de : 3.1.
- [x] **3.4 Barre d'outils** : boutons, menu des titres H1 à H6 et paragraphe,
      Annuler / Rétablir, état actif (`aria-pressed`), infobulles avec le raccourci,
      `aria-label` sur tous les boutons, textes dans `src/i18n/fr.ts`.
      Critère : tests de la barre (DOM) : chaque bouton appelle la bonne commande, l'état
      actif suit le curseur dans les deux modes ; navigation au clavier possible.
      Dépend de : 3.2, 3.3.
- [x] **3.5 Lien, image, bloc de code** : dialogue de lien (texte, URL), image depuis une
      URL ou depuis un fichier, bloc de code avec choix du langage.
      Image depuis un fichier (décision du 14/12/2026, dès la phase 3) : commande Rust
      `choose_image(docId)`, qui ouvre le dialogue natif (png, jpg, jpeg, gif, webp, svg)
      et renvoie seulement la chaîne à insérer ; Rust ne lit pas l'image et n'écrit rien ;
      aucune permission `fs` ni `dialog` côté front. Document sans chemin : erreur typée
      (`documentNotSaved`). Dialogue annulé : rien inséré, pas d'erreur. Chemin relatif
      au dossier du document calculé par une fonction pure (`/` même sous Windows, `../`
      autorisé, espaces et parenthèses rendus valides) ; sinon URI `file:///` absolue et
      message d'information.
      Critère : tests des deux modes ; commande ajoutée à `ipc-contract.json` ; tests
      Rust des chemins (simple, sous-dossier, `../`, espaces, accents ; lecteurs
      différents et antislashs en `#[cfg(windows)]`). Dépend de : 3.4.
- [x] **3.6 Tableau** : insertion avec choix lignes / colonnes (les deux modes), puis
      ajout et suppression de lignes et colonnes en mode formaté.
      Critère : tests du Markdown produit (GFM valide, alignements conservés) dans les
      deux modes. Dépend de : 3.4.
- [x] **3.7 Formule et diagramme** : insertion de formule en ligne `$...$` et en bloc
      `$$...$$`, et d'un bloc Mermaid. Insertion seulement : le rendu arrive en phase 5.
      Formules en **mode brut seulement** jusqu'à la phase 5 (décision de l'étape 2) :
      sans plugin de formules, Milkdown écrirait `\$`.
      Critère : tests du texte inséré ; test « aucune commande du mode formaté ne
      produit `\$` ». Dépend de : 3.4.
- [x] **3.8 Raccourcis et zoom** : Ctrl+B, Ctrl+I, Ctrl+K (lien) ; zoom Ctrl+molette,
      Ctrl+plus, Ctrl+moins (taille du texte, sans persistance avant le panneau de
      paramètres de la phase 4).
      Critère : `matchShortcut` testé pour chaque raccourci ; aucun conflit avec les
      raccourcis de Milkdown et de CodeMirror (interception en phase de capture).
      Dépend de : 3.2, 3.3, 3.5.

Décisions d'EsyrisX (14/12/2026) :

- Découpage 3.1 à 3.8 validé.
- Image depuis un fichier : dès la phase 3 (3.5), avec la commande Rust ci-dessus.
- Glisser-déposer d'images : phase 5, avec l'affichage des images locales en mode formaté
  (le point reste dans le cahier des charges, rattaché à la phase 5).

Étape 1 (3.1 à 3.4) livrée et validée le 14/12/2026 (revue de la supervision, CI verte
run 49407654854, recette Windows cas 3.1 à 3.13 OK) : contrat `EditCommand` / `ActiveState`
(`src/editor/types.ts`), commandes du mode brut (`src/editor/raw-commands.ts`) et du
mode formaté (`src/editor/rich-commands.ts`), barre d'outils (`src/ui/format-toolbar.ts`).
Mesures en jsdom sur 100 Ko : état actif et mise à jour de la barre sous 5 ms.

Étape 2 (3.5 à 3.8) livrée le 15/12/2026, revue de la supervision OK (CI run
49421889001), recette Windows du 15/12/2026 cas 3.14 à 3.28 OK :
dialogues d'insertion (`src/ui/dialog.ts`, `src/ui/insert-dialogs.ts`), validation des
saisies (`src/markdown/validate.ts`), commande Rust `choose_image` et chemin relatif
(`src-tauri/src/paths.rs`), zoom (`src/ui/zoom.ts`), raccourcis Ctrl+B / I / K par
`FormatToolbar.trigger`.

Raccourcis par défaut des éditeurs pour ces touches (vérifiés dans leur code), tous
remplacés par l'interception en phase de capture :

| Touche                | CodeMirror (`defaultKeymap`)                           | Milkdown (preset CommonMark)                                    |
| --------------------- | ------------------------------------------------------ | --------------------------------------------------------------- |
| Ctrl+B                | rien                                                   | gras (sa propre commande)                                       |
| Ctrl+I                | « sélectionner le nœud parent » (`selectParentSyntax`) | italique (sa propre commande)                                   |
| Ctrl+K                | rien                                                   | rien                                                            |
| Ctrl+E                | rien                                                   | code en ligne (déjà remplacé en phase 2 par la bascule de mode) |
| Ctrl+plus / moins / 0 | rien                                                   | rien                                                            |

### Corrections de l'étape F (recette de l'étape 2)

- [x] **F1** (P2) En mode formaté, Entrée deux fois créait un paragraphe vide enregistré
      en `<br />` (module `remarkPreserveEmptyLinePlugin` de `@milkdown/preset-commonmark`
      7.25) : HTML dans le fichier, puis avertissement « HTML brut ». Décision de
      EsyrisX : comportement Markdown standard. Module retiré ; paragraphes vides
      retirés avant la sérialisation ; lignes `<br />` seules supprimées après une
      édition (normalisation, fixture 12) ; document non modifié restitué à l'octet près.
- [x] **F2** (P3) Maj+Entrée dans un titre le transformait en titre souligné ; dans une
      cellule de tableau, le saut était perdu. Maj+Entrée y est désormais sans effet ;
      inchangé dans les paragraphes, listes et citations (`\`).

### Limites connues de la phase 3

- [x] ~~Les raccourcis Ctrl+B, Ctrl+I, Ctrl+K ne fonctionnent pas encore en mode brut~~
      : faits en 3.8.
- [x] ~~Bloc de code inséré sans langage~~ : choix du langage fait en 3.5.
- [x] ~~Mode formaté : une nouvelle liste à puces s'écrit avec `*`~~ : marqueur `-`
      depuis l'étape 2 ; les marqueurs existants sont conservés.
- [x] ~~Formules : mode brut seulement jusqu'à la phase 5~~ : commande en mode formaté
      depuis 5.2.
- [ ] Mode brut : une formule en ligne insérée sans sélection s'écrit
      `$$` (curseur entre les deux) : c'est aussi l'ouverture d'une formule en bloc tant
      que rien n'est tapé.
- [ ] Gras (et autres marques) sans sélection en mode brut : la paire vide `****` reste
      dans le document si l'on déplace le curseur sans rien taper. Limite acceptée, non
      corrigée.
- [ ] Italique ou gras sur une ponctuation collée à un mot en mode formaté (le « . » de
      « entier. ») : Milkdown écrit `entie&#x72;*.*`. Rendu correct, source moins
      lisible ; documenté (fixture 11, tableau des normalisations), non corrigé.
- [ ] Lien : le bouton insère un nouveau lien ; modifier l'adresse d'un lien existant
      se fait à la main (pas de dialogue d'édition de lien).
- [x] ~~Image locale : non affichée en mode formaté avant la phase 5~~ : affichée
      depuis 5.5 (document enregistré pour un chemin relatif). Sur un autre lecteur Windows,
      l'URI `file:///` absolue rend le document non portable (message d'information).
- [ ] Tableau en mode brut : pas de commandes de lignes / colonnes (édition au clavier) ;
      en mode formaté, la ligne d'en-tête, la dernière ligne de données et la dernière
      colonne ne se suppriment pas (le Markdown ne serait plus un tableau GFM).
- [x] ~~Zoom : non persisté~~ : zoom par défaut dans les paramètres (4.14).
- [ ] Mode formaté : des lignes vides en trop ne sont pas conservées (comportement
      Markdown standard, F1). Entrée deux fois sans rien taper marque le document comme
      modifié, même si le Markdown enregistré est identique.
- [ ] Mode formaté : pas de saut de ligne possible dans un titre ni dans une cellule de
      tableau (Markdown ne le permet pas ; F2).
- [ ] Mode brut : les commandes agissent sur la sélection principale seulement (pas sur
      les sélections multiples de CodeMirror).
- [ ] Mode formaté, sans sélection : « Gras » (et les autres mises en forme) hors d'un
      mot déjà formaté ne s'applique qu'au texte tapé ensuite (comportement standard
      de ProseMirror) ; en mode brut, une paire de marques vide est insérée.
- [ ] Cosmétique : l'infobulle native du bouton des titres peut chevaucher le menu ouvert.
- [ ] Le paquet initial passe de 538 Ko (phase 2) à 552 Ko (étape 1) puis 565 Ko
      (étape 2 : dialogues, validation, zoom) ; Milkdown reste chargé à la demande
      (`check-bundle`, 481 Ko).

Couverture de la liste d'origine :

- [x] Fonctionne dans les deux modes (syntaxe insérée en brut, mise en forme en formaté) :
      3.1, 3.2, 3.3 ; exception : formules en mode brut seulement jusqu'à la phase 5
- [x] Annuler / Rétablir ; titres H1 à H6 (menu), paragraphe : 3.4
- [x] Gras, italique, barré, code en ligne : 3.2, 3.3, 3.4
- [x] Listes à puces, numérotées, de tâches ; citation ; bloc de code (choix du langage) ;
      ligne horizontale : 3.2, 3.3, 3.4, 3.5
- [x] Lien, image (fichier, URL) : 3.5 ; glisser-déposer : phase 5 (5.6)
- [x] Tableau (insertion lignes / colonnes, ajout / suppression en mode formaté) : 3.6
- [x] Formule (KaTeX en ligne et bloc) : insertion en mode brut [x], en mode formaté
      (5.2) [x] ; diagramme Mermaid (insertion, deux modes) [x] : 3.7
- [x] État actif des boutons selon la position du curseur : 3.4
- [~] Raccourcis : Ctrl+B, Ctrl+I, Ctrl+K, zoom Ctrl+molette / Ctrl+plus / Ctrl+moins /
  Ctrl+0 : 3.8 [x] ; Ctrl+E : fait en phase 2 [x] ; Ctrl+W, Ctrl+Tab, Ctrl+F, Ctrl+H :
  branchés en phase 4 (onglets, rechercher / remplacer) [ ]
- [x] Infobulles avec raccourci, `aria-label` sur tous les boutons : 3.4, 3.8

## Phase 4 : interface [x] validée le 16/12/2026 (`phase-4-validated`, `dc9195e`)

Lancée le 15/12/2026 sur `46a4eba` (`phase-3-validated`). Trois étapes validées par
EsyrisX ; l'étape 1 commence par la conception des onglets (1a, section « Onglets »
de `ARCHITECTURE.md`), relue avant tout code (1b). Conception validée le 15/12/2026 avec
quatre ajustements (identité de fichier recalculée à chaque comparaison, test par
séquences aléatoires, barre utilisable avec 20 onglets à la largeur minimale,
`localStorage` confirmé pour les paramètres).

Décision d'EsyrisX (15/12/2026) : un seul Milkdown partagé ; l'historique
d'annulation du mode formaté est perdu en changeant d'onglet (limite ci-dessous).

Cahier des charges de la phase (repris à l'identique, rien n'est retiré) :

- [x] Onglets multiples, ● par onglet, confirmation à la fermeture d'un onglet modifié :
      4.3 à 4.6
- [x] Fichiers récents (persistés dans le dossier de configuration) : 4.7
- [x] Barre d'état : mots, caractères, ligne / colonne, encodage, fin de ligne, mode : 4.8
- [x] Thèmes : système, clair, sombre : 4.12
- [x] Rechercher / remplacer (casse, regex en mode brut) : 4.9, 4.10
- [x] Mode concentration : 4.13
- [x] Panneau de paramètres persisté (thème, police, taille, mode par défaut, sauvegarde
      auto) : 4.14 ; sauvegarde automatique : phase 6, signalée « à venir » dans le panneau
      (aucun réglage factice)
- [~] Textes centralisés pour traduction future (fait pour l'existant, à maintenir) :
  vérifié à chaque tâche
- [x] Raccourcis Ctrl+W, Ctrl+Tab, Ctrl+F, Ctrl+H (reportés de la phase 3) : 4.11
- [x] Signaler dans la barre d'état la conversion des CR isolés (limite de la phase 1) : 4.8

### Étape 1 : onglets, fichiers récents, deux corrections de sécurité

- [x] **4.0 Conception des onglets** (`ARCHITECTURE.md`) et découpage de la phase.
      Critère : revue de la supervision avant 4.3. Dépend de : rien.
- [x] **4.1 `validateUrl` après décodage.** Le schéma est vérifié après décodage des
      entités HTML (nommées et numériques, décimales et hexadécimales, avec ou sans `;`)
      et des échappements par barre oblique inverse.
      Critère : tests refusant `javascript&colon;alert(1)`, `&#106;avascript:alert(1)`,
      `javascript\:alert(1)` et des variantes (`&#x6A;`, `&#0000106`, `&Tab;`, casse
      mélangée, combinaisons) ; adresses légitimes toujours acceptées (dont `&amp;` dans
      une requête). Décision « l'export HTML nettoie lui-même au rendu » écrite dans
      `ARCHITECTURE.md` (fait en 4.0). Dépend de : rien.
- [x] **4.2 `paths.rs` : préfixes comparés par genre.** `Disk` et `VerbatimDisk` d'une
      même lettre sont le même lecteur (casse ignorée) ; `UNC` et `VerbatimUNC` d'un même
      serveur et partage, le même partage.
      Critère : tests `#[cfg(windows)]` (`\\?\C:\...` et `C:\...` donnent un chemin
      relatif ; `\\?\UNC\srv\p\...` et `\\srv\p\...` aussi ; lecteurs différents :
      URI `file:///`), exécutés par la CI Windows. Dépend de : rien.
- [x] **4.3 Modèle d'onglets** (sans DOM) : `Tab`, `TabManager`, Milkdown partagé et
      prêté à l'onglet actif, référence « enregistré » ramenée au texte au rendu du prêt.
      Critère : tests avec de faux éditeurs puis les vrais (jsdom) : changer d'onglet sans
      édition, en brut comme en formaté, ne modifie aucun octet ; états « modifié »
      indépendants ; `markSaved` appliqué au bon onglet même après un changement d'onglet
      pendant l'écriture ; la révision de l'instance partagée ne fait jamais passer un
      autre onglet pour enregistré. **Ajout de la revue** : séquences aléatoires sur 3
      onglets (changer d'onglet, de mode, taper, annuler, enregistrer, échec simulé,
      fermer, ouvrir), graine fixe et rejouable, comparées après chaque opération à un
      modèle (texte, « modifié », octets d'un onglet non édité) ; au moins 2 000
      opérations ; graine et séquence minimale affichées en cas d'échec.
      Fait : `tests/workspace-random-dom.test.ts`, 4 graines × 500 opérations (~4 s) ;
      sensibilité vérifiée en introduisant volontairement deux défauts dans la session
      (détectés). Dépend de : 4.0.
- [x] **4.4 Fichiers par onglet** : « Nouveau » et « Ouvrir » créent un onglet (sauf
      onglet vide non modifié, réutilisé), verrou d'opération par onglet, dialogues un à
      la fois, `release_document` à la fermeture. Rust : fichier déjà ouvert reconnu par
      identité de fichier, réponse `alreadyOpen(docId)` sans relecture ; contrat IPC mis à
      jour.
      Critère : tests TS des opérations concurrentes (enregistrer A puis activer B,
      fermer A pendant son enregistrement) ; tests Rust : même fichier par deux chemins
      (lien symbolique sous Unix, casse et préfixe `\\?\` en `#[cfg(windows)]`).
      **Ajout de la revue** : l'écriture atomique remplace le fichier, son identité change
      à chaque enregistrement : l'identité n'est jamais mémorisée, elle est recalculée à
      chaque comparaison depuis le chemin de chaque document (fichier disparu : ne
      correspond à rien). Tests : rouvrir après enregistrement atomique → même `docId` ;
      après « Enregistrer sous », l'ancien chemin ne correspond plus.
      Fait, plus : « Enregistrer sous » vers un fichier ouvert dans un autre onglet est
      refusé (erreur `openInAnotherTab`). Dépend de : 4.3.
- [x] **4.5 Fermetures** : onglet modifié (question, « Annuler » garde l'onglet) ;
      fenêtre avec plusieurs onglets modifiés (question unique, « Tout enregistrer » de
      gauche à droite, arrêt au premier échec ou dialogue annulé sans rien fermer).
      Critère : tests de chaque branche, dont échec d'écriture et « Enregistrer sous »
      annulé (fenêtre et onglets restent ouverts, règle n° 5). Dépend de : 4.4.
- [x] **4.6 Barre d'onglets** : `role="tablist"`, flèches, Origine / Fin, ● par onglet,
      bouton de fermeture avec `aria-label`, chemin en infobulle, titre de la fenêtre
      selon l'onglet actif, mode et ancre du curseur restaurés à l'activation ; textes
      dans `fr.ts`.
      Critère : tests DOM (clavier, ●, fermeture, onglet actif) ; mémoire avec 10 onglets
      mesurée et notée (jsdom, puis recette WebView2). **Ajout de la revue** : avec 20
      onglets et la fenêtre à sa largeur minimale (480 px), la barre reste utilisable
      (défilement, onglet actif toujours visible).
      Fait : tests DOM ; vérifié dans l'application compilée (Linux, Xvfb) avec 20
      onglets à 480 × 320. Mémoire (jsdom) : 10 onglets de 29 Ko, tous passés en mode
      formaté, 17,4 Mo de tas JS (jsdom crée toutes les lignes de CodeMirror ; dans
      WebView2, CodeMirror n'affiche que la partie visible : à mesurer en recette).
      Dépend de : 4.3.
- [x] **4.7 Fichiers récents** (Rust `recent.rs`, menu dans la barre). Au plus 10 ; le
      front envoie un identifiant, jamais un chemin ; écriture atomique.
      Critère : tests Rust (ajout en tête, doublons fusionnés, limite 10, fichier de
      configuration absent ou corrompu → liste vide, fichier disparu → erreur typée et
      entrée retirée) ; commande au contrat IPC ; tests TS du menu. Dépend de : 4.4.

### Limites connues de l'étape 1 (phase 4)

- [ ] Changer d'onglet perd l'historique d'annulation du mode formaté de l'onglet quitté
      (un seul Milkdown partagé, décision d'EsyrisX) ; celui du mode brut est gardé.
- [ ] Ctrl+W, Ctrl+Tab : à l'étape 2 (4.11). D'ici là, fermeture par le bouton « × »,
      Suppr sur l'onglet ou clic du milieu ; changement d'onglet à la souris ou ← / →.
- [x] ~~Le premier onglet garde le mode qu'il avait quand un fichier y est ouvert (onglet
      vide réutilisé)~~ : corrigé en H3 (17/12/2026), l'onglet réutilisé prend le mode
      par défaut comme un nouvel onglet (décision sur le contenu avant le chargement).
- [ ] Les identifiants des fichiers récents ne valent que pendant la vie de
      l'application (attribués à la lecture de `recent.json`).
- [ ] Cosmétique : l'infobulle native du bouton « Récents » peut chevaucher le menu
      ouvert (même cas que le menu des titres).
- [ ] Le dialogue natif « Ouvrir » n'a pas pu être piloté sous Xvfb : l'ouverture,
      « déjà ouvert » et les fichiers récents sont vérifiés par les tests Rust et TS,
      pas dans l'application compilée.

### Étape 2 : barre d'état, rechercher et remplacer, raccourcis

Validée le 16/12/2026 : revue de la supervision (seuils de performance, surlignage sans
modification, garde regex, recherche et raccourcis rejoués), CI verte (run
49746888733), recette Windows d'EsyrisX : cas 4.19 à 4.32 et R.1 à R.6 OK.
`main` = `daec0aa`.

- [x] **R1 (P0, prioritaire, livré seul)** : F5 rechargeait la page et perdait les
      documents non enregistrés, sans question (recette Windows, run 49552957816 ;
      Ctrl+R, Ctrl+Maj+R, Ctrl+F5 considérés identiques). Corrigé le 15/12/2026 :
      `browserAcceleratorKeys: false` (WebView2), interception en phase de capture avant
      toute autre logique (`reload-guard.ts`, aussi pendant un dialogue), menu
      contextuel « Actualiser » supprimé hors des zones de saisie. `beforeunload` étudié
      et écarté (raison dans `ARCHITECTURE.md`). Vérifié dans l'application compilée sous
      Linux (Xvfb) : F5, Ctrl+R, Ctrl+Maj+R, Ctrl+F5 sans effet, texte conservé ; menu
      « Reload » absent de la barre, menu d'édition présent dans l'éditeur. **Validé** :
      revue de la supervision (réglage vérifié dans tauri-utils 2.11.1 et wry 0.58.2,
      refus de `beforeunload` approuvé), CI verte (run 49563575332), recette Windows de
      EsyrisX le 15/12/2026, cas R.1 à R.6 OK.

- [x] **4.8 Barre d'état** : mots, caractères, ligne / colonne, encodage (UTF-8, BOM),
      fin de ligne, mode, et avertissement « CR isolés convertis au prochain
      enregistrement » (détecté par Rust à l'ouverture).
      Critère : aucun parcours complet du document à chaque frappe (compteurs différés
      et/ou incrémentaux) ; mesuré sur 1 Mo : frappe sans coût mesurable (< 1 ms), mise à
      jour des compteurs < 30 ms, au plus une par 300 ms ; ligne / colonne immédiates.
      Précisions du 16/12/2026 : encodage « UTF-8 » / « UTF-8 avec BOM » ; fin de ligne
      « LF », « CRLF » ou « mixte » (si le fichier l'était à l'ouverture) ; CR isolés
      détectés par Rust (nouveau champ du résultat d'ouverture, contrat IPC).
      Fait : mesures (jsdom, médianes) sur 1 Mo : frappe 0,0003 ms (programmation
      seule), recalcul 11 ms en brut, 14 ms en formaté, comptage seul 9 ms ; au plus
      un recalcul par 300 ms (testé). « mixte » et l'avertissement des CR isolés
      disparaissent au premier enregistrement réussi. Le contrat IPC couvre désormais
      aussi les résultats (section « results »). Dépend de : 4.3.
- [x] **4.9 Rechercher / remplacer, mode brut** : casse, expression régulière, mot
      entier, suivant / précédent, remplacer, tout remplacer (un seul Ctrl+Z) ; regex
      invalide signalée sans exception. Panneau de l'application, textes dans `fr.ts`.
      Critère : tests jsdom (dont regex invalide, remplacement par groupe `$1`, tout
      remplacer annulable d'un coup). Précision du 16/12/2026 : en mode regex, recherche
      seulement sur Entrée ou « Suivant », avec une limite de résultats surlignés ;
      risque restant documenté. Fait : au plus 10 000 comptés, 1 000 surlignés ; test
      qu'une regex catastrophique n'est jamais lancée à la frappe. Dépend de : 4.3.
- [x] **4.10 Rechercher / remplacer, mode formaté** : casse (sans regex, comme prévu au
      cahier des charges). Un remplacement est une édition : sérialisation et
      normalisations habituelles ; l'avertissement « éléments mal restitués » s'applique
      comme pour toute édition.
      Critère : tests : rechercher seul ne modifie aucun octet ; remplacer produit le
      Markdown attendu ; texte dans un lien, un titre, une cellule. Précision du
      16/12/2026 : surlignage par décorations seulement ; test « rechercher, puis
      bascule et enregistrement sans remplacer = zéro octet ». Fait. Dépend de : 4.9.
- [x] **4.11 Raccourcis Ctrl+W, Ctrl+Tab / Ctrl+Maj+Tab, Ctrl+F, Ctrl+H**, par les mêmes
      commandes que l'interface. Vérifier les raccourcis par défaut de CodeMirror
      (Ctrl+F : son propre panneau), de Milkdown et de WebView2 (Ctrl+F, Ctrl+W, Ctrl+Tab
      du navigateur) ; un seul effet par touche.
      Critère : `matchShortcut` testé ; tableau des raccourcis par défaut documenté ;
      vérification dans l'application compilée. Fait : tableau dans `ARCHITECTURE.md`
      (« Raccourcis clavier ») ; vérifié sous Linux (Xvfb). Dépend de : 4.5, 4.9.

- [x] **P3 (revue) Tests de performance robustes** : un seuil sur une seule mesure a
      échoué une fois en CI Windows (5,10 ms pour 5 ms). Tous les tests de performance
      utilisent `tests/helpers/perf.ts` : échauffement, médiane de plusieurs mesures,
      seuil strict en local, marge en CI (`process.env.CI`, trois fois par défaut),
      mesures dans le message d'échec.

### Limites connues de l'étape 2 (phase 4)

- [ ] Compteurs : en mode brut, sur la source Markdown (la syntaxe compte) ; en mode
      formaté, sur le texte affiché. Les nombres diffèrent donc d'un mode à l'autre.
- [ ] Pas de ligne / colonne en mode formaté (une position de paragraphe ne
      correspondrait pas aux lignes du fichier).
- [ ] Expression régulière catastrophique : ne peut pas être interrompue (voir les
      pièges d'`ARCHITECTURE.md`) ; atténuée, pas supprimée.
- [ ] Après une frappe dans le document, le nombre de résultats affiché n'est mis à jour
      qu'à la recherche suivante (les surlignages, eux, suivent le texte).
- [ ] Mode formaté : pas de correspondance à cheval sur deux blocs ; pas de regex.

### Étape 3 : thème, mode concentration, paramètres

Livrée le 16/12/2026 (dernière étape de la phase 4). Revue correcte (CI verte, run 49790008770) ; recette Windows du 16/12/2026 : cas 4.33 à 4.48 OK, sauf 4.42 (étape G).

- [x] **4.12 Thème manuel** : système / clair / sombre, y compris le mode formaté et
      les dialogues.
      Critère : tests du choix appliqué et persisté ; contraste vérifié (WCAG AA) sur
      les deux thèmes. Dépend de : 4.14 pour la persistance, sinon rien.
      Précisions du 16/12/2026 : appliqué partout (éditeurs, barres, dialogues, panneau
      de recherche, surlignages) ; pas de flash au démarrage ni à l'ouverture ; fond
      natif de la fenêtre ; contraste vérifié par un test.
      Fait : `ui/theme.ts`, `theme-boot.ts` (premier import de `main.ts`),
      `ui/native-window.ts` ; fenêtre créée masquée et affichée par le front une fois
      les fonds natifs (fenêtre et WebView) alignés sur le thème, filet Rust après 3 s ;
      `tests/theme-contrast.test.ts` calcule les rapports depuis `main.css` (texte
      4,5:1, désactivé et focus 3:1). Couleurs ajustées pour passer AA (texte
      secondaire et syntaxe en clair, accent et surlignages en sombre). Flash :
      constats et hypothèses dans « Pièges connus » d'`ARCHITECTURE.md`.
- [x] **4.13 Mode concentration** : interface masquée sauf le texte, sortie par Échap
      ou raccourci, rien de perdu (onglets, curseur).
      Critère : tests DOM d'entrée / sortie et du focus. Dépend de : 4.6, 4.8.
      Précisions du 16/12/2026 : raccourci sans conflit, priorité d'Échap testée
      (dialogue, puis recherche, puis mode concentration), raccourcis actifs, « modifié »
      visible dans le titre.
      Fait : Ctrl+Maj+F (tableau des raccourcis d'`ARCHITECTURE.md`), bouton
      « Concentration », `ui/focus-mode.ts`.
- [x] **4.14 Panneau de paramètres** : thème, police, taille (et zoom par défaut), mode
      par défaut ; sauvegarde automatique absente ou signalée « à venir (phase 6) ».
      Stockage : réglages d'interface sans chemin, donc `localStorage` comme aujourd'hui
      (`settings/index.ts`, lecture tolérante) ; confirmé à la revue du 15/12/2026.
      Critère : lecture d'un stockage absent ou corrompu sans erreur ; test de bout en
      bout : mode par défaut « formaté » puis ouverture d'un gros fichier ou d'un fichier
      à risque → reste en brut sans que Milkdown l'analyse (A2) ; accessibilité clavier
      du panneau. Dépend de : 4.12.
      Fait : `ui/settings-panel.ts` (même composant que les dialogues d'insertion),
      changements appliqués en direct, « Réinitialiser », « Annuler » rétablit ;
      polices système seulement ; taille 12 à 24 px ; zoom par défaut 50 à 300 %
      (Ctrl+0 y revient) ; sauvegarde automatique : mention « à venir (phase 6) ».
      Test A2 de bout en bout avec un espion sur Milkdown.

### Limites connues de l'étape 3 (phase 4)

- [ ] Dialogues natifs (questions d'enregistrement, « Ouvrir », « Enregistrer sous ») :
      ils suivent le thème du système, pas celui choisi dans Velin (dialogues du
      système d'exploitation). La barre de titre, elle, suit le choix (`setTheme`).
- [ ] Le flash constaté en recette de la phase 2 n'a pas pu être reproduit ici (Linux,
      Xvfb) ; les causes probables sont traitées (fond blanc par défaut de WebView2,
      fenêtre affichée avant le premier rendu). À confirmer en recette Windows.
- [ ] Ctrl+Maj+F : touche transmise à la page par WebView2 (pas un raccourci du
      navigateur) ; certains éditeurs de méthode de saisie (IME chinois de Microsoft)
      utilisent aussi Ctrl+Maj+F. À vérifier en recette.
- [ ] Échap avec une sélection non vide en mode brut (par exemple le résultat courant
      d'une recherche) : CodeMirror réduit d'abord la sélection ; il faut un second Échap
      pour fermer le panneau de recherche (vu dans l'application compilée, documenté).
- [ ] Mode concentration : pas de plein écran (la fenêtre garde sa taille et sa barre
      de titre, qui porte l'indicateur ●).
- [ ] Police : trois familles proposées (sans empattement, avec empattement, chasse
      fixe), pas de choix libre d'une police installée.
- [ ] Le paquet initial passe de 565 Ko (fin de la phase 3) à 600 Ko (onglets, barre
      d'état, recherche, thème, paramètres) ; Milkdown reste chargé à la demande.

### Étape G : défaut 4.42 (P1, Windows), journal de diagnostic

Recette 4.42 : mode des nouveaux documents « Formaté », Velin relancé, puis
« Ouvrir » `front-matter.md` et `gros.md` : ouverts en mode formaté, sans message
(attendu : brut et message, critère A2). Non reproduit par la supervision (jsdom,
application complète dans Chrome avec les commandes simulées).

- [x] **G1 Journal de diagnostic** : `tauri-plugin-log` 2.10.2, dossier des journaux
      de l'application (Windows : `%LOCALAPPDATA%\io.github.esyrisx.velin\logs\velin.log`),
      info, 1 Mo par fichier, 3 fichiers gardés. Démarrage (version, réglages), chaque
      décision de mode, ouvertures (onglet réutilisé ou nouveau, déjà ouvert),
      affichage de la fenêtre et filet Rust. Jamais de texte de document (testé).
      Permission `log:default`.
- [x] **G2 Enquête et correction.**
      Enquête : dans le chemin de démarrage et la création de Milkdown, aucune attente
      liée à l'affichage (`requestAnimationFrame`, mesure, focus) ne conditionne la
      décision ; en revanche l'ouverture d'un fichier ATTENDAIT la fin de la bascule
      de démarrage (`while (#running) await`) avant de décider. Essais dans
      l'application compilée sous Linux (Xvfb) avec la version recettée (`976003c`) :
      ouverture par « Récents » au clavier et à la souris (xdotool) 3 s après le
      démarrage et dès l'affichage ; puis par WebDriver (`tauri-driver` 2.2.0 et
      `WebKitWebDriver` 2.52.6), clic 210 à 306 ms après le chargement, fenêtre encore
      masquée. **Résultat correct à chaque fois (brut et message) : défaut non
      reproduit sous Linux.**
      Correction : la décision se prend sur le contenu seul, avant le chargement ;
      charger un document invalide toute bascule vers le formaté commencée avant
      (jeton vérifié par `setMode` juste avant de basculer) ; elle n'est plus attendue.
      Test de régression : Milkdown retenu, fichier ouvert dans l'onglet de départ
      réutilisé (l'ancien code reste bloqué jusqu'au chargement de Milkdown).
- [x] **G3** Fixture des tests alignée sur `main.ts` (fabrique commune
      `state/tab-factory.ts`) ; message d'information retiré quand un autre document
      est chargé ou qu'on change d'onglet ; commentaire de `theme-boot.ts`.

### Limites connues de l'étape G

- [x] ~~Cause du défaut 4.42 non établie~~ : **établie par le journal de la recette
      (17/12/2026) : ce n'était pas un défaut de Velin**, les deux fichiers de test
      étaient faux. `front-matter.md` avait été échappé par le Bloc-notes (première
      ligne `\---`, 38 caractères, `risks=[]`) ; `gros.md` faisait 102 672 octets sur le
      disque mais 99 540 caractères une fois les CRLF convertis (`tooLarge=false`, sous
      le seuil de 102 400 caractères : voir H2). Avec des fichiers corrects créés par
      PowerShell : brut et message pour les deux, formaté pour `simple.md`. La
      correction G2 reste : elle supprime une course réelle (l'ouverture attendait la
      bascule de démarrage), couverte par `tests/startup-open-dom.test.ts`.
- [ ] Journal : chaque ligne du front porte l'emplacement dans le JavaScript compilé
      (ajouté par le plugin, non désactivable).

### Étape H : clôture de la phase 4 (17/12/2026)

- [x] **H1** Défaut 4.42 : cause établie par le journal (fichiers de test abîmés), voir
      « Limites connues de l'étape G ». Docs seulement.
- [x] **H2** Seuil du mode formaté précisé (décision d'EsyrisX, option 1) : 100 Ko
      de texte (102 400 caractères, fins de ligne comptées pour un caractère) ; la
      taille sur le disque peut être un peu plus grande. Code inchangé, message
      précisé, tests TS et Rust (fichier CRLF de 102 661 octets sous le seuil).
- [x] **H3** L'onglet vide réutilisé prend le mode par défaut (même règle que les
      nouveaux onglets : décision sur le contenu avant le chargement). Test de
      régression qui échouait avant. Fichier déjà ouvert : inchangé (voulu).
- [x] **H4** Journal : lignes écrites dans l'ordre (file d'écriture), lettres
      accentuées sans guillemets.

## Phase 5 : contenu riche [x] validée (`phase-5-validated`, `b465b34`)

Feu vert d'EsyrisX le 17/12/2026 pour l'étape H et l'étape 1, puis (étapes H, 1 et
1 bis validées) pour l'étape 2, puis pour l'étape 3. Recette de fin de phase faite.

Cahier des charges de la phase (repris à l'identique, rien n'est retiré) :

- [x] Tableaux avancés : étape 2 (5.4)
- [x] KaTeX, Mermaid, coloration des blocs de code, chargés à la demande ; commande de
      formule en mode formaté (levée de la limite de la phase 3) : KaTeX, coloration et
      commande (étape 1) ; Mermaid (étape 2, 5.3)
- [x] Images par glisser-déposer (cité aussi dans la barre d'outils du cahier des
      charges ; rattaché à la phase 5 par décision du 14/12/2026), avec l'affichage des
      images locales en mode formaté : étape 3 (5.5, 5.6)

### Étape 1 : coloration du code et formules

- [x] **5.1 Coloration des blocs de code en mode formaté**, chargée à la demande
      (lowlight 3.3.0, MIT ; grammaires highlight.js 11.11.2, BSD-3-Clause). Décorations
      ProseMirror (aucun HTML, document jamais modifié) ; une grammaire par fichier,
      chargée seulement pour les langages présents (30 grammaires, alias courants) ;
      info complète du bloc conservée (` ```json title="a.json" `, perdue auparavant) ;
      contraste AA des 9 couleurs dans les deux thèmes ; mode brut inchangé.
- [x] **5.2 Formules KaTeX en mode formaté** (`$...$`, `$$...$$`), chargées à la
      demande (katex 0.19.1, MIT), édition de la source (clic ou Entrée ; Entrée ou
      Ctrl+Entrée valide, Échap annule), commande « Formule » en mode formaté (limite
      de la phase 3 levée), avertissement « formules » retiré de `risks.ts` (prouvé par
      les fixtures 09 et 13). Sécurité : `trust: false`, `throwOnError: false`,
      `maxExpand` 1000, `maxSize` 20 ; CSP inchangée (polices KaTeX servies depuis
      l'application, jamais en `data:`).

Mesures (jsdom, médianes ; KaTeX et grammaires déjà chargés, cas le plus lourd) :

| Mesure                                                             | Résultat                                                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Ouverture en formaté, 100 Ko de texte (référence)                  | 126 ms                                                                                           |
| Ouverture en formaté, 100 Ko avec 200 formules et 50 blocs de code | 114 ms (budget 400 ms, au plus 1,5 fois la référence)                                            |
| Rendu des 200 formules, ensuite, par lots de 8 ms                  | 385 ms au total, 34 lots                                                                         |
| Frappe + `isModified` dans ce document                             | sous 100 ms (budget de la phase 2, inchangé)                                                     |
| Paquet initial                                                     | 603 Ko avant, 604 Ko après (textes)                                                              |
| Fichier du mode formaté                                            | 481 Ko avant, 503 Ko après ; KaTeX 250 Ko à part ; lowlight 22 Ko ; grammaires 0 à 13 Ko chacune |

Vérifié dans l'application compilée (Linux, WebDriver) : formules rendues avec leurs
polices, aucune violation de CSP, coloration en clair et en sombre.

### Limites connues de l'étape 1 (phase 5)

- [ ] Comme Pandoc, deux montants dans la même phrase peuvent former une formule
      (« $10, et 3$ ») : écrire `\$` dans ce cas.
- [ ] Une fausse formule qui s'étend sur plusieurs lignes, ou dont le contenu croise de
      la mise en forme (`*a $ b* c$`), est relue comme du texte littéral.
- [x] ~~`\$` inutile (qui ne formerait pas de formule) : retiré après une édition~~ :
      corrigé à l'étape 1 bis (I1), un `\$` de l'auteur est toujours conservé.
- [ ] Une formule modifiée est regénérée sous la forme `$…$` (ou `$$…$$` si un chiffre
      suit) ; ses espaces intérieurs de début et de fin sont retirés.
- [ ] Formule en ligne qui s'étend sur plusieurs lignes : écriture regénérée après une
      édition (les préfixes de citation empêchent de reprendre la source).
- [ ] Coloration : 30 langages ; les autres restent sans couleurs. Les jetons d'un
      grand bloc sont recalculés à chaque frappe dans ce bloc.
- [ ] Formule dans un tableau : l'édition de la source se fait dans un champ d'une
      ligne ; une barre `|` tapée y est écrite `\|` dans le fichier (obligatoire en GFM).
- [ ] La barre d'outils du mode formaté tient sur deux lignes à 1 000 px (déjà le cas
      avant, avec les boutons de tableau).

### Étape 1 bis : `\$` de l'auteur conservés (revue de l'étape 1)

- [x] **I1 (P2) : ne jamais retirer un `\$` écrit par l'auteur.** Solution A complétée
      par la règle de Pandoc pour les seuls `$` nouveaux. À la lecture, chaque `$` du
      texte porte une marque invisible (`marklite_dollar`) qui retient s'il était
      écrit `\$` (d'après sa position dans la source). À l'écriture, l'écriture de
      l'auteur est gardée ; un `$` tapé n'est écrit `\$` que s'il ouvrirait une
      formule selon Pandoc ou selon la relecture de Velin (ouvrant seulement).
      Les trois constats de la revue, `\$a et b$` et `$\$5$` restent identiques ;
      « 5 $ et 10 $ » et « $5 and $10 and $15 » restent sans `\` ; stable
      (`tests/dollar-escapes-dom.test.ts`, qui échouait sur 12 cas avant). Fixture
      13 : `\$5` conservé.
- [x] **I2 (P3) : normalisations restantes documentées** (`tests/fixtures/README.md`,
      testées) : bloc `$$` non fermé, qui reçoit sa clôture. `$\$5$` et `\$a et b$` ne
      sont plus normalisés (réglés par I1).

### Limites connues de l'étape 1 bis

- [ ] Constat hors I1 (antérieur, même sortie qu'à l'étape 1) : un `$` dans le texte
      d'un lien suivi d'un `$` après le lien (`[$](u) et $x$`) : micromark lit d'abord
      une formule (priorité sur les liens, comme le code en ligne), le lien devient du
      texte (`\[$]\(<u>) et $x$`). Aucun `\$` touché ; sortie figée par un test ; à
      décider.
- [ ] Un `$` dont l'auteur n'avait pas mis de `\` mais qu'une modification ailleurs
      dans le paragraphe ferait lire comme une formule par Velin est alors écrit
      `\$` (nécessaire pour ne pas créer de formule).

### Étape 2 : diagrammes Mermaid et tableaux

- [x] **5.3 Diagrammes Mermaid en mode formaté** (mermaid 13.0.0, MIT ; code repris
      de d3 en BSD-3 et deux composants ISC, à citer avec les autres mentions en phase
      7). Mode brut inchangé.
  - Chargement : `import()` au premier bloc `mermaid` rendu ; ni Mermaid ni
    `mermaid-render.ts` dans le paquet initial ni dans celui du mode formaté
    (`check-bundle`, test des frontières d'import). Au premier diagramme : 277 Ko
    (105 Ko compressés), plus le type de diagramme (organigramme : 209 Ko).
    199 fichiers, 2,5 Mo au total dans l'application (un groupe par type).
  - Sécurité : `securityLevel: "strict"`, `startOnLoad: false`, sans greffon
    d'interactions (directives `click … call` ignorées, liens `javascript:` retirés,
    testé) ; SVG jamais inséré dans la page, affiché par une image `data:` ; CSP
    inchangée ; aucun `eval` ni `new Function` dans Mermaid (vérifié dans le code).
  - Étiquettes : Mermaid 13 n'a plus d'étiquettes HTML (`htmlLabels` retiré : son
    cœur ne dessine que du texte SVG) ; aucun `foreignObject` dans 10 types testés ;
    texte vérifié à l'écran dans l'application compilée sous WebKitGTK (moteur de
    macOS), en clair et en sombre. Couleurs écrites en clair (`cssVariables: false`).
  - Édition : clic ou Entrée ouvre la source ; Ctrl+Entrée valide, Échap annule ;
    la commande « Diagramme » ouvre la source du bloc créé. Erreurs : source et
    message court (ligne, colonne), aucun élément ajouté à la page (testé).
  - Fidélité : bascule et enregistrement sans édition : 0 octet ; après une édition
    ailleurs, source réécrite à l'identique (fixture 15).
  - Thème suivi (nouveau rendu), texte alternatif (`accTitle`, sinon « Diagramme »
    et le type), rendu d'un diagramme par tâche, visibles d'abord, avec cache.
- [x] **5.4 Tableaux** : alignement des colonnes (boutons ⇤ ⇔ ⇥, enfoncés selon la
      colonne ; second clic : aucun alignement) ; raccourcis dans un tableau, mode
      formaté : **Ctrl+Maj+Entrée** ajouter une ligne, **Ctrl+Maj+Retour arrière**
      la supprimer, **Ctrl+Alt+Entrée** ajouter une colonne, **Ctrl+Alt+Retour
      arrière** la supprimer (infobulles des boutons) ; Tab dans la dernière cellule
      crée une ligne ; `\|` conservés (aussi dans du code en ligne), `|` tapé écrit
      `\|` ; fixture 16.
  - Choix des raccourcis : Entrée et Ctrl+Entrée sortent du tableau (Milkdown),
    Ctrl+] / Ctrl+[ changent de cellule, Ctrl+Maj+flèches étendent la sélection par
    mot, Ctrl+Alt+flèches font pivoter l'écran (certains pilotes Windows) et
    Ctrl+Alt+Suppr est réservé au système : écartés. Aucun conflit avec la liste de
    la phase 4 ; l'écouteur global ne les prend pas (testé).
  - **Corrigé** (test qui échouait avant) : taper dans un tableau réduit à son
    en-tête y ajoutait une ligne vide dans le fichier (cellules créées par le
    greffon `tableEditing`). Ligne d'attente : créée avec ses cellules, non écrite
    tant qu'elle est vide (bordure en pointillés).
  - Supprimer la dernière ligne de données : tableau d'en-tête seul (GFM valide).
    Supprimer la dernière colonne : **refusé** (supprimer tout le tableau depuis une
    commande de colonne serait une perte plus grande que demandée ; on supprime un
    tableau en le sélectionnant).

Mesures (jsdom, médianes ; Mermaid déjà chargé) :

| Mesure                                                       | Résultat                               |
| ------------------------------------------------------------ | -------------------------------------- |
| Ouverture en formaté, 120 paragraphes sans diagramme         | 14 à 16 ms                             |
| Même document avec 30 diagrammes (aucun rendu à l'ouverture) | 20 à 23 ms (surcoût sous 50 ms, testé) |
| Rendu des 30 diagrammes ensuite                              | 70 à 80 ms au total, 30 tâches         |
| Plus longue attente imposée à la saisie pendant ce rendu     | 3 ms (budget 50 ms)                    |
| Frappe + `isModified` pendant le rendu                       | sous 100 ms (budget de la phase 2)     |
| Fichier du mode formaté                                      | 503 Ko avant, 516 Ko après             |

### Limites connues de l'étape 2 (phase 5)

- [ ] Mermaid 13.0.0 est sorti le 16/12/2026 (veille de l'intégration) : version
      majeure toute récente, choisie pour son rendu sans DOM (texte SVG, aucun
      élément ajouté à la page) ; selon sa documentation, les versions précédentes
      rendent dans le DOM. La 12.4.1 n'a pas été évaluée ici.
- [ ] Taille de l'application : Mermaid ajoute 2,5 Mo de JavaScript (chargé à la
      demande, mais présent dans l'installateur).
- [ ] Diagramme : la recherche (Ctrl+F) trouve le texte de sa source, mais le
      surlignage n'est pas visible (la source n'est pas affichée) ; le bloc est
      sélectionné.
- [ ] Un en-tête `config: theme:` dans la source l'emporte sur le thème de Velin
      (choix de l'auteur du diagramme).
- [ ] Une source vidée retire le bloc (comme une formule vidée).
- [ ] Clôtures `~~~` et ` ```` ` inutile ramenées à ` ``` ` après une édition (règle
      de tous les blocs de code, `tests/fixtures/README.md`).
- [ ] Tableaux : dans une colonne d'un ou deux caractères, l'alignement s'écrit `:-`
      ou `-:` (largeur de la colonne, GFM valide) ; `:--`, `:-:`, `--:` dès trois.
- [ ] Ligne d'attente : vide, elle n'est pas écrite ; Tab dans sa dernière cellule la
      rend réelle et crée la ligne suivante.
- [ ] Raccourcis de tableau et Tab vérifiés par des événements clavier simulés
      (jsdom), pas dans l'application compilée.

### Étape 3 : images locales et glisser-déposer

- [x] **J1 (P3)** Test de performance des formules : le rapport « formules / texte »
      (1,5) est mesuré par paires entrelacées (`measurePair`,
      `expectRatioWithinBudget` : médiane des rapports par tour, 11 tours, marge en
      CI). Seuil local inchangé. Passe aussi avec les deux cœurs occupés.
- [x] **5.5 Images locales en mode formaté.**
  - Commande Rust `read_image(docId, cible)` : cible relative résolue depuis le
    dossier du document (registre), absolue ou `file:///` (`%20` décodé, `?` et `#`
    ignorés) ; chemins réseau et de périphérique refusés **sans aucun accès** (`\\serveur`,
    `\\?\UNC\`, `\\.\`, `\\?\C:\` écrit dans le document, `//serveur`,
    `file://serveur`, et un document lui-même sur un partage), revérifiés après
    résolution des liens symboliques ; extensions PNG, JPEG, GIF, WebP, BMP, SVG, ICO,
    AVIF ; signature du contenu vérifiée (le type renvoyé est celui du contenu) ;
    20 Mo (20 × 1 024 × 1 024 octets) vérifiés avant la lecture, lecture bornée ;
    réponse binaire (pas de tableau JSON). Erreurs : `imageTooLarge`, `notAnImage`,
    `networkPathRefused`, `imageNotLocal` (plus `notFound`, `permissionDenied`,
    `documentNotSaved`).
  - Front : vue d'image (`rich-image.ts`), URL `blob:` par vue, révoquée quand
    l'image disparaît, que sa cible change, que le document est remplacé ou l'éditeur
    détruit (testé). Cache par document (`state/images.ts`) : une lecture par cible,
    vidé avant chaque nouveau document, au changement de chemin et à la fermeture
    de l'onglet. Images distantes : aucune balise `<img>`, cadre « image distante non
    chargée » (aucune requête, vérifié dans l'application). Cadres d'erreur avec le
    texte alternatif et la raison. SVG seulement dans `<img>` (test et application :
    `<script>` et `onload` sans effet).
  - **CSP** : `blob:` ajouté à `img-src`, rien d'autre (test de chaque directive).
  - **Défauts trouvés par les tests et corrigés avant le commit** : l'éditeur formaté
    est partagé et ProseMirror réutilise une vue d'image dont la cible s'écrit
    pareil ; l'image d'un autre document (même texte dans deux onglets, nouveau
    document, chemin changé) restait affichée. Et à l'ouverture, les images étaient
    demandées avant que l'onglet ne connaisse le `docId` du fichier. Chaque vue
    retient maintenant de quel document vient son image.
- [x] **5.6 Glisser-déposer.**
  - Rust reçoit les chemins (`WindowEvent::DragDrop`), les garde sous des
    identifiants à usage unique (dernier dépôt seulement), n'envoie que des
    identifiants, des noms et des types (`marklite://drop`).
  - Images : insérées au point de dépôt, dans l'ordre, en brut comme en formaté ;
    chaîne calculée comme `choose_image` (relative ; `file:///` sur un autre lecteur
    ou si le document n'a jamais été enregistré, avec un message) après les contrôles
    de `read_image`. `.md` : même chemin que « Ouvrir » (onglet réactivé s'il est
    déjà ouvert). Dossiers et autres fichiers : message d'information.
  - **Garde-fou** (la page n'est jamais remplacée) : `dragDropEnabled: true` (les
    fichiers vont à Rust, pas à la page) ; garde de navigation Rust (seule la page de
    l'application : même une navigation interne `tauri://localhost/autre` est
    refusée, trou trouvé dans l'application compilée et corrigé) ; dépôts non traités
    annulés côté front, installé juste après R1. Vérifié dans l'application
    compilée : navigations forcées vers `file:`, `https:`, `data:`, une page interne
    et un lien relatif refusées, page et état intacts.

### Limites connues de l'étape 3 (phase 5)

- [ ] Glisser-déposer natif non testé dans l'application compilée (impossible sous
      Xvfb) : Rust (registre, classement, garde de navigation) et front (traitement
      d'un dépôt, insertion, ouverture) sont testés séparément ; l'événement a été
      vérifié dans l'application en l'émettant depuis la page. À vérifier en recette.
- [ ] Plusieurs images déposées sont insérées côte à côte, sans espace.
- [ ] Un fichier image d'un dossier réseau monté comme lecteur (`Z:`) n'est pas
      reconnu comme réseau avant d'être ouvert (seul le chemin résolu l'est) ;
      un lien symbolique local vers un partage est résolu par le système avant le
      contrôle. Les cibles écrites dans un document (`\\serveur`, `file://serveur`)
      sont, elles, refusées sans aucun accès.
- [ ] AVIF : affiché seulement si la WebView le lit (macOS 13 et plus, WebKitGTK
      compilé avec libavif, WebView2) ; sinon cadre « format non affiché ».
- [ ] Une même image écrite de deux façons (`a.png`, `./a.png`) est lue deux fois.
- [ ] Le cache garde les images d'un document tant qu'il est ouvert (jusqu'à 20 Mo
      par image) ; les URL `blob:` sont révoquées, les données libérées à la
      fermeture ou au rechargement du document.
- [ ] `//serveur/...` est affiché comme une image distante (c'est ce qu'en ferait un
      navigateur) ; côté Rust, la même cible serait un chemin réseau, refusé.
- [ ] Paquet initial : 604 Ko mesuré à l'étape 1, 610 Ko maintenant (dépôt, cache
      d'images) ; fichier du mode formaté 519 Ko.

### Décisions d'EsyrisX pour l'étape 3 (17/12/2026), appliquées

- **Images distantes** : restent bloquées par la CSP ; un réglage éventuel plus tard.
- **`.md` déposé dans la fenêtre** : ouvert dans un onglet (même mécanisme que la
  phase 6).
- **Image locale** : 20 Mo maximum ; extension et signature vérifiées ; chemins UNC
  refusés ; chemins absolus et `file:///` acceptés avec les mêmes contrôles.
- **CSP** : ajout de `blob:` à `img-src` à l'étape 3 seulement.

## Phase 6 : intégration système et sécurité des données [x] validée le 22/12/2026 (`phase-6-validated`, `39f3645`)

Découpée en trois étapes. Étape 1 validée (recette du 21/12/2026). Étapes 2, 2 bis et
2 ter validées (recette Windows du 22/12/2026, cas 6.15 à 6.40). Feu vert d'EsyrisX
pour l'étape 3 le 22/12/2026 (dernière étape de la phase).

Cahier des charges de la phase (repris à l'identique, rien n'est retiré) :

- [x] Association des extensions `.md` et `.markdown`, ouverture par double-clic
      (le chemin reçu en argument doit être inscrit dans `DocumentRegistry` côté Rust,
      jamais renvoyé par le front) : étape 1 (6.1)
- [x] Instance unique (un fichier ouvert alors que l'app tourne s'ouvre dans un
      onglet) : étape 1 (6.2)
- [x] Surveillance du fichier : proposer de recharger s'il est modifié ailleurs :
      étape 2 (6.7)
- [x] Sauvegarde automatique optionnelle et récupération après plantage : étape 2
      (6.8, 6.9)
- [x] Export HTML autonome et export PDF : étape 3 (6.11 à 6.13)

### Étape 1 : intégration système

- [x] **6.1 Association `.md` / `.markdown` et fichiers reçus du système.**
  - `bundle.fileAssociations` : `ext` `md`, `markdown` ; `name` `Velin.Markdown`
    (classe Windows propre à Velin) ; `description` « Document Markdown » (colonne
    Type de l'Explorateur) ; `mimeType` `text/markdown` (Linux) ; `role` `Editor`,
    `rank` `Default` (macOS).
  - Ce que fait chaque installateur (lu dans les modèles de tauri-bundler 2.11.1,
    utilisé par la CLI 2.13.1) :
    - **NSIS (Windows)** : écrit `Classes\.md` = `Velin.Markdown` (ancienne valeur
      gardée pour le désinstalleur) et la commande `"marklite.exe" "%1"`.
      Velin devient le programme **par défaut seulement si l'utilisateur n'en a
      pas déjà choisi un** : sous Windows 10 et 11, un choix existant (« Toujours
      ouvrir avec ») reste prioritaire ; Windows peut alors proposer Velin au
      prochain double-clic. Désinstallation : ancienne valeur rétablie, classe
      supprimée.
    - **MSI (WiX, Windows)** : `ProgId` `Velin.md` / `Velin.markdown` annoncés,
      verbe « open » `"%1"` ; même règle de priorité du choix de l'utilisateur.
    - **macOS (.app, .dmg)** : `CFBundleDocumentTypes` (extensions, rôle Editor,
      rang Default) : Velin figure dans « Ouvrir avec » ; le Finder ne le prend
      par défaut que si aucune autre application n'a la priorité.
    - **Linux (.deb, .rpm, AppImage)** : `MimeType=text/markdown` et `Exec=marklite %F`
      dans le `.desktop` : proposé dans « Ouvrir avec », par défaut selon le bureau.
  - Rust : `launch.rs` (arguments -> chemins : programme et options ignorés, `file://`
    converti, chemin relatif résolu dans le dossier courant **du lancement** ;
    `LaunchQueue` à identifiants à usage unique, 64 au plus) ; arguments lus au
    démarrage (`args_os`), `RunEvent::Opened` sous macOS ; commandes
    `pending_launch_files` et `open_launched` (même `open_path` que « Ouvrir » :
    garde de taille, UTF-8, BOM, fins de ligne, onglet déjà ouvert, récents).
  - Front : `commands/launch.ts` (écoute puis lit la file ; ouvertures sérialisées),
    `Workspace.openLaunched` (même `#show` que « Ouvrir » : jeton G2, onglet de
    départ réutilisé). Une question de gros fichier attend que la fenêtre soit
    visible. Argument illisible : message habituel avec le chemin, les autres
    fichiers s'ouvrent.
  - Tests : Rust (arguments, file, règles d'ouverture : BOM + CRLF, non UTF-8, gros
    fichier, introuvable, dossier, doublon, récents), `launch-dom.test.ts` (démarrage
    avec Milkdown retenu, sur le modèle de `startup-open-dom`), contrat IPC.
  - Vérifié dans l'application compilée (Linux, WebDriver, D-Bus de session) :
    `marklite a.md b.md absent.md latin1.md` : deux onglets (front matter en brut,
    avec message), deux messages d'erreur clairs avec le chemin.
- [x] **6.2 Instance unique** (`tauri-plugin-single-instance` 2.5.5, la dernière 2.x ;
      la 3.x vise Tauri 3 ; Apache-2.0 OU MIT ; enregistré le premier, exigence du
      greffon ; aucune permission ajoutée). Le second lancement transmet arguments et
      dossier courant, puis se termine sans fenêtre ; même file qu'au démarrage ;
      premier plan. **Fermeture en cours** : le fichier reçu attend que la question
      soit réglée (aucun onglet ajouté ni activé pendant la question) ; « Annuler » :
      il s'ouvre ensuite ; fermeture acceptée : il n'est pas ouvert (journalisé).
      Testé (fenêtre et onglet). Vérifié dans l'application compilée (Linux) : second
      processus `marklite c.md sous/d.md /…/a.md` lancé d'un autre dossier : sortie en
      0,06 s, code 0, `c.md` et `d.md` ouverts dans de nouveaux onglets, `a.md`
      réactivé ; second lancement sans fichier : rien ne change.
- [x] **6.3 Garde de taille avant lecture**, sur tous les chemins d'ouverture
      (dialogue, récents, dépôt, fichiers reçus). Taille lue côté Rust (`metadata`)
      avant tout contenu ; au-delà de **20 Mo**, question « Fichier volumineux » puis
      lecture par jeton à usage unique (`open_large`). Seuil mesuré dans l'application
      compilée (Linux, WebKitGTK, build debug) : 15,4 Mo : 2,2 s et +180 Mo de
      mémoire ; 100 Mo : 15 s et +600 Mo ; 20 Mo = environ 3 s et 250 Mo. Vérifié
      dans l'application (Échap annule, Entrée ouvre, 15 Mo sans question).
- [x] **6.4 Cmd+Q sous macOS** passe par la question de fermeture : l'élément
      prédéfini « Quit » (qui appelle `terminate:` sans `CloseRequested` ni
      `ExitRequested`) est remplacé par un élément ordinaire Cmd+Q qui demande la
      fermeture de la fenêtre. `ExitRequested` n'a pas besoin d'être géré : il ne
      survient qu'après la fermeture de la dernière fenêtre, déjà confirmée.
- [x] **6.5 (P3) `read_image` et `check_image`** refusent les chemins réseau et de
      périphérique (dont `\??\` et `/??/`) dès l'entrée, avant tout accès disque
      (test écrit d'abord, il échouait).
- [x] **6.6 Mermaid 13.0.x** : aucune version corrective publiée (registre npm le
      21/12/2026 : `latest` = 13.0.0, publiée le 16/12/2026). Recommandation : rester
      en 13.0.0 ; revérifier au début de l'étape 2.

### Limites connues de l'étape 1 (phase 6)

- [ ] **macOS non vérifié** (pas de Mac) : `RunEvent::Opened`, Cmd+Q, association
      Finder. Seule la vérification des types est faite (clippy, cible
      `aarch64-apple-darwin`). Le « Quitter » du Dock et la fermeture de session
      appellent encore `terminate:` sans question (tao n'offre pas
      `applicationShouldTerminate`).
- [ ] Association Windows : non vérifiée dans un installateur (recette). Un choix
      « Toujours ouvrir avec » existant n'est pas modifié (voulu : Windows l'interdit).
- [ ] macOS : association par extensions seulement (pas d'UTI `net.daringfireball.markdown`,
      que toutes les versions de macOS ne déclarent pas).
- [ ] Plusieurs fichiers reçus au démarrage : le premier s'ouvre tout de suite, les
      suivants une fois Milkdown chargé (un nouvel onglet attend le mode par défaut).
      Le message « ouvert en brut » d'un fichier est effacé par l'ouverture du
      suivant (règle G3 des messages périmés) ; il reste dans le journal.
- [ ] Second lancement : un argument qui n'est pas de l'Unicode valide est transmis
      avec des U+FFFD par le greffon (fichier alors « introuvable », message clair) ;
      au premier lancement, le chemin exact est gardé (`args_os`).
- [ ] Linux sans bus D-Bus de session : pas d'instance unique (chaque lancement ouvre
      une fenêtre), comportement du greffon.
- [ ] Fichier reçu pendant une fermeture acceptée : il n'est pas ouvert (la fenêtre
      se ferme) ; à relancer.
- [ ] Au plus 64 fichiers en attente ; au-delà, ignorés (journalisé).

### Étape 2 : surveillance du fichier, récupération, sauvegarde automatique

Décisions d'EsyrisX (21/12/2026), selon la proposition de l'étape 1 : rechargement
automatique sans modification locale ; question avec modifications locales, jamais de
rechargement sans réponse ; fichier supprimé ou renommé : texte gardé, onglet
« modifié » ; copies de récupération dans le dossier de données ; sauvegarde
automatique dans le fichier désactivée par défaut.

- [x] **6.7 Surveillance du fichier.**
  - Rust : `notify` 9.0.1 (CC0-1.0 ; inotify, FSEvents, ReadDirectoryChangesW ; 8
    crates dans `Cargo.lock`, dont une partie propre à chaque système ; poids
    dans le binaire de release non mesuré) ; `sha2` 0.11 (déjà dans les
    dépendances de Tauri). On surveille le **dossier** de chaque document (sans
    sous-dossiers), resynchronisé à chaque ouverture, « Enregistrer sous » ou
    fermeture (`DocumentRegistry::set_changed_hook`, fil `marklite-watch`).
  - Comparaison par **empreinte SHA-256 du contenu**, jamais par la date : le registre
    retient l'empreinte de ce que Velin a lu ou écrit. Nos écritures : empreinte
    connue avant d'écrire, rien n'est signalé pendant l'écriture, puis c'est la
    référence (`write_known`) : un événement qui arrive pendant ou après notre
    renommage ne déclenche rien (testé, aussi avec le vrai inotify). Événements
    regroupés : 300 ms de silence, 1 s d'attente au plus. Un état n'est signalé
    qu'une fois ; le front reçoit des identifiants, jamais de chemin.
  - Front (`state/file-watch.ts`) : onglet sans modification : rechargement
    automatique et message, mêmes règles que « Ouvrir » (UTF-8 : sinon texte gardé,
    onglet marqué modifié, message ; 20 Mo : question ; décision de mode avant le
    chargement, G2) ; marqué « enregistré » pour la version relue, et Rust ne change sa
    référence qu'une fois le contenu chargé (`confirm_reload`). Onglet modifié :
    question « Garder ma version » (par défaut) / « Recharger (perdre mes
    modifications) » / « Décider plus tard » (Échap) ; onglet inactif ou fenêtre sans
    le focus : la question attend. Fichier disparu : texte gardé, onglet modifié
    (`DocumentSession.setDiverged`), message ; « Enregistrer » le recrée ; réapparu
    identique : de nouveau « enregistré ».
  - Vérification aussi à l'activation d'un onglet et au retour du focus (lecteurs
    réseau, notifications manquées) ; pas de vérification permanente.
  - Croisements testés : enregistrement en cours, question affichée (pas de seconde
    question), fermeture de la fenêtre en cours (acceptée : rien ; refusée : après),
    frappe pendant un rechargement automatique (rien chargé, question posée).
  - Vérifié dans l'application compilée (Linux, WebDriver, xdotool) : rechargement
    automatique avec message ; onglet modifié : question, Entrée garde la version,
    Échap reporte sans recharger ni reposer la question au retour du focus ;
    suppression : onglet « modifié » et message ; Ctrl+S ensuite : aucune question.
  - **Corrigé avant livraison** (vu dans l'application compilée, `fix(6.7)`) : avec
    deux boutons, Échap choisissait « Recharger » sous GTK (réponse `CANCEL` donnée
    au second bouton par rfd 0.18). Dialogue à trois boutons, le risqué n'est jamais
    donné par Échap (voir `ARCHITECTURE.md`).
- [x] **6.8 Récupération après plantage.** Copies atomiques (`fs_ops`) dans le dossier
      de données (`recovery/`), 2 s après la dernière frappe, au plus une fois toutes
      les 30 s par document, sans titre compris ; texte, nom, chemin (côté Rust),
      fin de ligne, BOM, mode, date, empreinte du fichier d'origine. Jamais dans le
      fichier du document, jamais « enregistré ». Effacées quand le document n'est
      plus modifié (enregistrement réussi...), à la fermeture de l'onglet
      (« Ne pas enregistrer » compris) et à la fermeture normale (`RunEvent::Exit`).
      Plantage reconnu par un verrou de session (`File::try_lock`) qu'aucun processus
      vivant ne tient. Au démarrage : « Récupérer » (par défaut ; onglet marqué
      modifié, associé à son fichier s'il existe encore et n'est pas déjà ouvert ;
      fichier changé depuis la copie : dit dans la question et le message) /
      « Ignorer » (effacée) / « Plus tard » (gardée). Seule l'instance principale la
      traite (le second lancement se termine avant `setup`). **Vrai plantage testé** :
      test Rust qui relance son exécutable, écrit une copie puis `abort()` ; et dans
      l'application compilée (Linux) : frappe, `kill -9`, relance, question,
      Entrée : texte récupéré.
- [x] **6.9 Sauvegarde automatique dans le fichier**, réglage désactivé par défaut
      (panneau de paramètres, remplace « à venir (phase 6) »). 5 s après la dernière
      frappe, par le chemin de Ctrl+S (`saveQuietly`). Jamais sans titre, pendant un
      conflit (y compris « Décider plus tard »), si le fichier a disparu ou n'a pas pu
      être relu, ni pendant une fermeture. Erreur : un seul message, suspendue pour ce
      document jusqu'à un enregistrement manuel réussi.
- [x] **6.10 Mermaid** : toujours aucune version 13.0.x corrective (registre npm le
      21/12/2026 : `latest` = 13.0.0). Rester en 13.0.0.
- [x] `rust-version` passe de 1.77.2 à 1.91 (déjà exigé en pratique par
      `tauri-plugin-single-instance` 1.90 ; `notify` 9 demande 1.91 ; verrou de
      fichier de la bibliothèque standard, 1.89).

### Limites connues de l'étape 2 (phase 6)

- [ ] Rechargement : l'historique d'annulation et la position du curseur de l'onglet
      rechargé sont perdus (le document est remplacé, comme à l'ouverture).
- [ ] Un programme qui écrit le fichier en plusieurs fois, lentement (plus de 300 ms
      entre deux écritures), peut provoquer deux rechargements successifs (le
      second avec le contenu complet).
- [ ] Lecteurs réseau : selon le serveur, les notifications n'arrivent pas ; la
      vérification se fait alors à l'activation de l'onglet et au retour du focus.
      Un dossier qu'on ne peut pas surveiller est journalisé, sans message.
- [ ] Le renommage n'est pas suivi : l'onglet garde le chemin d'origine (décision).
- [ ] Fichier modifié ailleurs puis remis à l'identique pendant que Velin n'a pas
      le focus : aucune question (rien à signaler).
- [ ] Copies de récupération : elles contiennent le texte des documents, en clair,
      dans le dossier de données de l'utilisateur ; un document modifié puis fermé
      par un plantage avant 2 s n'a pas de copie (au plus 32 s de frappe perdues).
- [ ] « Recharger » (clic sur le bouton) n'a pas pu être choisi au clavier sous Xvfb
      (ordre de focus GTK) ; testé par les tests TS, à vérifier en recette.
- [ ] Copie d'un fichier déjà ouvert au démarrage (reçu en argument) : récupérée
      sans chemin (pas de second onglet sur le même fichier).
- [ ] macOS non vérifié (pas de Mac) : FSEvents, dossier de données, dialogue à
      trois boutons (Échap sans effet si aucun bouton ne s'appelle « Cancel »).

### Étape 2 bis : CI rouge après la sortie de Rust 1.100

La CI suivait `stable` (`dtolnay/rust-toolchain@stable`) ; Rust 1.100 a ajouté la
règle clippy `chunks_exact_to_as_chunks`, qui refusait `src-tauri/src/image.rs`, sans
aucun changement du code. Base : `origin/revue` = `d234aef`.

- [x] **K1** : `is_avif` lit les marques compatibles avec `as_chunks::<4>()` (stable
      depuis Rust 1.88 ; `rust-version` 1.91) au lieu de `chunks_exact(4)`. Même
      comportement : groupes entiers de 4 octets alignés, reste ignoré. Test ajouté
      avant le changement et vert avant comme après (marque alignée ou décalée, après
      la fin de la boîte `ftyp`, reste incomplet, marque principale).
- [x] **K2** : `rust-toolchain.toml` à la racine fixe Rust **1.100.1** (stable courante
      au 21/12/2026, `rustup check`), avec `clippy` et `rustfmt` ; rustup l'applique
      aussi dans `src-tauri`. Les deux jobs de la CI installent cette version
      (`rustup toolchain install`, repli `rustup show`) et vérifient `rustc --version`
      au lieu de `@stable`. Test `tests/toolchain.test.ts` (version précise, au moins la
      `rust-version`, aucun `@stable` dans la CI). Changer de Rust devient un choix
      explicite, avec les contrôles clippy Linux et Windows.

### Limites connues de l'étape 2 bis

- [ ] La CI ne vérifie pas encore le changement (pas de push par le développeur) : à
      confirmer au premier run (3 systèmes, deux jobs).
- [ ] Les mises à jour de Rust ne sont plus automatiques : il faut penser à modifier
      `rust-toolchain.toml` de temps en temps (par exemple en début de phase).
- [ ] La CI installe Rust à chaque run (pas de cache de la toolchain) ; le cache des
      dépendances (`Swatinem/rust-cache`) reste en place et tient compte de la version.

### Étape 2 ter : un test Rust échoue sous Windows

CI de `29ed25c` : K1 et K2 fonctionnent (Rust 1.100.1 figé et vérifié ; Linux et macOS
verts). Sous Windows, `fingerprint_file_matches_the_bytes_read_and_reports_missing_files`
échouait (`fs_ops.rs:297`, `PermissionDenied`) : `File::open` sur un dossier échoue sous
Windows, donc le contrôle `is_file()` qui suivait n'était jamais atteint. Base :
`origin/revue` = `29ed25c`.

- [x] **K3** : `fingerprint_file` lit les métadonnées avant d'ouvrir ; dossier ou autre
      fichier non ordinaire : `Ok(None)` (« supprimé »), comme sous Linux ; contrôle après
      ouverture gardé (chemin remplacé entre les deux appels). Conséquences corrigées
      sous Windows : un document remplacé par un dossier du même nom est signalé
      « supprimé » (et non « illisible pour le moment », sans rien signaler) ; une copie
      de récupération dont le fichier est devenu un dossier est récupérée sans chemin
      (avant : onglet associé au dossier).
  - Même revue, deux corrections de même nature, valables sous Linux aussi (tests qui
    échouaient avant) : un chemin dont un élément est devenu un fichier
    (`NotADirectory`) est « supprimé » comme sous Windows (`NotFound`) ; un tube nommé
    (FIFO) n'est jamais ouvert (l'ouverture bloquait le fil de surveillance).
  - Revue des autres ouvertures de la surveillance et de la récupération :
    - `fingerprint_file` sert aussi à `disk_versus_copy` et `restore` (récupération) :
      corrigés par K3 ;
    - `read_document_known` (rechargement, ouverture) : n'est appelé pour un rechargement
      qu'après un état « modifié », donc jamais pour un dossier depuis K3 ; sur un
      dossier (fichier reçu en argument, ou course entre l'état et le rechargement), la
      lecture est refusée sur les deux systèmes, avec un message qui diffère (Linux :
      erreur générique « Is a directory » ; Windows : « accès refusé ») ; aucun risque
      pour les données ;
    - `reload_entry` et `open_path` : `fs::metadata` (taille), sans ouverture : correct ;
    - récupération : `alive_sessions` ouvre les verrous `session-*.lock` (un dossier de
      ce nom : considéré comme non tenu, suppression sans effet), `read_copy` lit les
      copies (un dossier : ignoré), `read_dir` sur le dossier de données : aucun piège ;
    - `write_atomic` sur un chemin devenu dossier : ouverture en écriture refusée sur
      les deux systèmes avant toute écriture.
  - Tests : dossier dans la surveillance (`watch.rs`) et dans la récupération
    (`recovery.rs`), chemin à travers un fichier, FIFO, fichier illisible puis lisible.

### Limites connues de l'étape 2 ter

- [ ] **Fichier verrouillé par un autre programme** (Windows : `PermissionDenied` ou
      violation de partage, os error 32) :
  - pendant le verrou, l'empreinte est une erreur : rien n'est signalé ni retenu
    (journal : « fichier illisible pour le moment ») ;
  - la modification n'est **pas perdue pour la surveillance** : elle est vue à la
    vérification suivante où le fichier est lisible (nouvel événement du dossier,
    activation de l'onglet, retour du focus ; test avec un fichier sans droits de
    lecture sous Linux). Il n'y a pas de nouvelle tentative programmée : si le verrou
    est levé sans nouvel événement et sans activation ni retour du focus, rien n'est vu
    jusque-là ;
  - **risque** : pendant ce délai, un Ctrl+S ou la sauvegarde automatique écrit la
    version de Velin par-dessus la modification extérieure, sans question
    (l'enregistrement ne relit pas le disque ; même fenêtre que les 300 ms de
    regroupement des événements). Sous Windows, si l'autre programme garde le fichier
    ouvert sans partage de suppression, le renommage de l'écriture atomique échoue :
    message d'erreur, rien d'écrasé ;
  - verrou posé entre la vérification et le rechargement : « pas rechargé » (message),
    onglet marqué modifié, sauvegarde automatique bloquée ; la même version du disque
    n'est pas reproposée (seulement si le fichier change encore).
- [ ] Les tests du dossier et du chemin à travers un fichier tournent sur les trois
      systèmes ; ceux du tube nommé et du fichier illisible sont Unix seulement (pas de
      verrou Windows simulé dans les tests).
- [ ] Ouvrir un dossier reçu en argument : message différent selon le système (voir
      plus haut).

### Étape 3 : exports HTML et PDF, base commune d'export, barre d'outils fixe

Décisions d'EsyrisX (22/12/2026) : base d'export prête pour d'autres formats (un futur
export PMD, après la fin du projet, sans aucun code ni dépendance PMD maintenant) ;
avertissement avant l'export si quelque chose est perdu ; PDF par l'impression de la
WebView ; chaque bouton de la barre garde toujours la même place.

- [x] **6.11 Base commune d'export.** Interface `ExportFormat` (`src/export/types.ts` :
      identifiant, extension, filtre et titre du dialogue, `losses(source)`,
      `produce`) ; HTML et PDF sont les deux implémentations ; ajouter un format = une
      implémentation et une ligne dans `src/export/formats.ts` (et, s'il est écrit par
      Velin, une variante de `ExportFormat` dans `src-tauri/src/export.rs`).
  - Contrôleur commun (`src/commands/export.ts`) : texte lu en lecture seule ; la
    liste des pertes (Markdown, plus celles du rendu : image illisible, diagramme
    invalide) est montrée par une question AVANT toute écriture ; « Annuler » : rien
    n'est écrit ; un export à la fois.
  - **L'export ne modifie jamais le document** ni son état « enregistré » : testé avec
    les vrais éditeurs, dans les deux modes, document modifié ou non (contenu,
    « modifié », métadonnées, historique) ; vérifié dans l'application compilée
    (titre inchangé après l'export).
  - Écriture : commande Rust `export_file` : « Exporter sous » ouvert par Rust (dossier
    du document, filtre du format), extension du format ajoutée si le nom n'en a pas
    une acceptée (`notes.md` devient `notes.md.html` : jamais par-dessus un autre
    fichier), écriture atomique (`fs_ops`), refus si le fichier choisi est ouvert dans
    un onglet ; ni registre ni récents modifiés. Contrat IPC.
  - Images locales : `read_image` seulement (même contrôle qu'à l'écran), une lecture
    par cible ; document jamais enregistré : export permis, ses images relatives
    dans les pertes (Rust n'est pas appelé pour elles).
  - Menu « Exporter » (groupe Fichier) : « Exporter en HTML… », « Exporter en PDF
    (imprimer)… ».
- [x] **6.12 Export HTML autonome** (un seul fichier).
  - Rendu chargé au premier export (61 à 63 Ko, plus KaTeX, grammaires et Mermaid selon
    le document) : remark + GFM + règle des formules de Velin ; formules KaTeX
    (`trust: false`, mêmes options qu'à l'écran) avec les seules polices utilisées
    intégrées en `data:` (woff2) ; diagrammes Mermaid comme à l'écran (thème clair,
    image `data:`) ; coloration (lowlight, arbre de jetons) ; images locales en
    `data:`.
  - **Aucune ressource distante** : images distantes remplacées par leur texte
    alternatif (pertes).
  - **HTML brut du Markdown : échappé** (affiché comme du texte, jamais interprété).
    Raisons : même choix que le mode formaté (« fidèle mais non rendu ») ; aucune
    analyse HTML, donc aucun écart possible entre ce que verrait un filtre et ce que
    lirait un navigateur (la source des contournements de listes blanches) ; aucune
    bibliothèque de plus. Listé dans les pertes. (Une liste blanche, par exemple
    `rehype-raw` + `rehype-sanitize`, reste possible plus tard si EsyrisX le demande.)
  - **Sécurité du fichier** (décision 7) : `sanitize.ts` en dernier (liste blanche de
    balises et d'attributs ; `href` vérifié après décodage par `validateUrl` ; `src`
    `data:image` seulement ; aucun `on…`, `iframe`, `script` ; HTML déjà formé gardé
    seulement s'il vient de KaTeX). Lien refusé : texte gardé, sans adresse. CSP dans
    le fichier : `default-src 'none'; img-src data:; style-src 'unsafe-inline';
font-src data:; base-uri 'none'; form-action 'none'`.
  - Thème clair, feuille d'impression. Pages de référence : `tests/fixtures/export/`
    (tout le corpus et un document piégé : `javascript:` sous toutes ses formes,
    entités, `onerror`, `<script>`, `<iframe>`, SVG piégé, `\href` dans une formule,
    `click` Mermaid).
  - Dépendances ajoutées (MIT, versions vérifiées le 22/12/2026) : `remark-parse`
    11.0.0, `remark-gfm` 4.0.1 (déjà présentes par Milkdown), `mdast-util-to-hast`
    13.2.2, `hast-util-to-html` 9.0.7.
  - Vérifié dans l'application compilée (Linux) : vrai dialogue « Exporter sous »,
    fichier de 233 Ko écrit, message ; page imprimée par Chrome (moteur de WebView2)
    correcte (formules, image, diagramme, marges).
- [x] **6.13 Export PDF** par l'impression de la WebView, à partir du même HTML et de sa
      feuille d'impression (marges, sauts évités dans les blocs de code, tableaux,
      formules, diagrammes, citations ; code replié à la ligne ; couleurs gardées).
  - Isolement : page écrite dans un cadre caché (`iframe`), `sandbox="allow-same-origin
allow-modals"` (aucun script ; aucune navigation de la page ; `allow-same-origin`
    sert seulement à écrire la page et appeler `print()`), **sans navigation** (ni
    `src` ni `srcdoc` : la garde 5.6, qui sous WebKitGTK voit aussi les cadres, a
    refusé `about:srcdoc` dans l'application compilée ; elle reste inchangée). CSP de
    l'application héritée plus celle de la page ; polices servies par l'application.
    Cadre retiré après l'impression.
  - Le PDF est écrit par le dialogue d'impression (Windows : « Microsoft Print to
    PDF ») : Velin n'écrit rien. Impression considérée lancée seulement si le cadre
    reçoit `beforeprint` ; sinon, message qui propose l'export HTML.
- [x] **6.14 Barre d'outils à position fixe** (remarque de la recette du 22/12/2026) :
      tous les boutons présents dans les deux modes, par groupes dans un ordre fixe ;
      commande indisponible désactivée (`aria-disabled`, atteignable au clavier,
      explication en infobulle et `aria-describedby`), jamais masquée ; ne s'exécute
      ni au clic ni au raccourci ; bascule de mode et menu des titres de largeur fixe ;
      messages variables dans l'espace extensible. Vérifié dans l'application compilée :
      mêmes boutons aux mêmes positions (au pixel) dans les deux modes.
- [x] **6.15 (P3) Deux points des revues.** Course de `disk_state` : version de ce que
      Velin sait du fichier relevée avant la lecture, comparée sous verrou
      (`compare_at`) ; test qui reproduisait la course (`Changed`). Message masqué :
      « rechargé » et l'explication du passage en brut réunis en un seul message
      (test : deux messages avant).
- [x] **6.16 Mermaid** : toujours aucune version 13.0.x corrective (registre npm le
      22/12/2026 : `latest` = 13.0.0, publiée le 16/12/2026). Rester en 13.0.0 ;
      aucune mise à jour proposée.

### Limites connues de l'étape 3 (phase 6)

- [ ] **PDF selon le système** :
  - **Windows (WebView2)** : impression du cadre par l'aperçu d'impression de WebView2,
    « Microsoft Print to PDF » ou « Enregistrer au format PDF » ; non vérifié ici (pas
    de Windows) : à vérifier en recette (la page imprimée par Chrome, même moteur, est
    correcte).
  - **Linux (WebKitGTK)** : `print()` est sans effet dans la WebView (constaté dans
    l'application compilée, page principale comprise) ; Velin le détecte et propose
    l'export HTML, à imprimer depuis un navigateur.
  - **macOS (WKWebView)** : non vérifié (pas de Mac) ; WKWebView n'imprime pas non
    plus depuis la page : même message attendu.
  - Le dialogue d'impression ne connaît pas le nom du document : l'utilisateur nomme
    le PDF lui-même.
  - Sous Linux, la garde de navigation journalise « navigation refusée : about » à la
    création du cadre (son document vide initial) : sans effet, la page y est écrite
    ensuite.
- [ ] Liens relatifs (`autre.md`) : gardés dans le fichier HTML (relatifs à son dossier),
      sans destination dans un PDF (pertes du PDF).
- [ ] HTML brut : jamais rendu (texte) ; compté par balise dans les pertes (`<i>x</i>`
      compte deux).
- [ ] Taille du fichier HTML : les polices de KaTeX utilisées y sont intégrées (environ
      200 Ko dès qu'il y a une formule), et chaque image locale en `data:` (jusqu'à
      20 Mo par image).
- [ ] Un bloc (code, tableau) plus haut qu'une page est quand même coupé à l'impression.
- [ ] Notes de bas de page : identifiants `user-content-fn-…` (préfixe anti-collision
      de `mdast-util-to-hast`), titre de section « Notes » masqué visuellement.
- [ ] Paquet initial : 610 Ko à la fin de la phase 5, 635 Ko maintenant (phase 6 :
      surveillance, récupération, sauvegarde automatique, groupes de la barre, menu et
      contrôleur d'export) ; le rendu de l'export n'y est pas.
- [ ] Barre d'outils : à 1 000 px, le groupe « Outils et affichage » passe sur une
      seconde ligne (identique dans les deux modes).

## Phase 7 : finitions et publication [x] validée le 23/12/2026 (`phase-7-validated`, `2422374`, release `v0.1.0`)

Feu vert d'EsyrisX le 22/12/2026 pour l'étape 1, puis (étape 1 bis validée par la
recette, `main` = `a277daf`) pour l'étape 2, langue de l'interface, et elle seule. Décision : le projet
s'appelle **Velin** (pack d'identité fourni : logos clair et sombre, symbole, icône 1024 ×
1024). Le dépôt GitHub a été renommé « Velin » par EsyrisX avant la `v0.1.0` (décision
du 22/12/2026, étape 5) : <https://github.com/EsyrisX/Velin> ; l'ancienne adresse
redirige.

Cahier des charges de la phase (repris à l'identique, rien n'est retiré ; le
rattachement aux étapes suit l'ordre décidé par EsyrisX le 22/12/2026, voir 7.4) :

- [x] Réduire la taille du JavaScript initial (431 Ko non compressé, 137 Ko gzip à
      l'étape 4 ; 654 Ko avant ; 540 Ko et 186 Ko gzip à la fin de la phase 2) : étape 4
- [x] Optimisation du démarrage et du binaire : étape 4 (mesuré ; démarrage inchangé à
      la mesure, voir ses limites)
- [x] README complet, capture d'écran, `CONTRIBUTING.md`, `docs/demo.md` : étape 3
- [x] `ci.yml` : lint et tests TS + Rust sur chaque push et pull request (en place depuis
      la phase 2, Rust figé depuis la phase 6)
- [x] `release.yml` : `tauri-action` sur tag `v*` (Windows, Linux, macOS) : étape 5 ;
      exécuté pour la `v0.1.0` (brouillon, recette, publication à la main)
- [x] Tests sur Windows et macOS (via la CI) : en place (`ci.yml`, trois systèmes)
- [x] Nom et identité visuelle (ajout du 22/12/2026) : étape 1
- [x] Langue de l'interface, français et anglais (ajout décidé par EsyrisX le
      22/12/2026) : étape 2

### Étape 1 : Velin (nom, identité visuelle, icônes)

- [x] **7.1 Nom et identifiant.** « Velin » partout où le nom se voit : fenêtre,
      installateurs (`productName`), `package.json`, crate et binaire `velin`
      (bibliothèque `velin_lib`), textes de `fr.ts`, README, documents de suivi,
      `CLAUDE.md` (nom seulement, demande explicite). Identifiant
      `io.github.esyrisx.velin`, classe d'association `Velin.Markdown`, journal
      `velin.log`.
  - Renommé parce que visible ou persisté : clé des réglages `velin.settings`, fichier
    temporaire d'écriture `.velin-tmp`, messages du journal, méta `generator` du HTML
    exporté. Non renommé (interne, « ne pas réécrire ce qui fonctionne ») : préfixe CSS
    `ml-`, événements `marklite://…`, marques et clés ProseMirror, nom du fil de
    surveillance, variable d'environnement d'un test, commentaires du code.
  - **Migration** (`migrate.rs`), au premier lancement, avant toute lecture : copie
    (jamais d'effacement) de `recent.json` et des copies de récupération
    (`copy-*.json`, pas les verrous) depuis les dossiers de `io.github.marklite`, si
    les nouveaux n'en ont pas. Tests ; vérifié dans l'application compilée : copie
    laissée par un vrai arrêt brutal de MarkLite proposée puis récupérée par Velin,
    fichiers récents retrouvés, ancien dossier intact.
  - Réglages (`localStorage`, dossier de la WebView) : repartent de zéro une fois
    (décision d'EsyrisX), écrit dans `CHANGELOG.md`.
- [x] **7.2 Icônes** générées depuis `assets/brand/icon-1024.png` (`pnpm tauri icon`) :
      fenêtre, barre des tâches, `.exe`, NSIS et MSI (`icon.ico` 16 à 256 px), macOS
      (`icon.icns`), Linux (PNG). SVG du pack dans `assets/brand/`, provenance dans le
      README.
- [x] **7.3 Identité dans l'interface.**
  - Couleurs : clair = blanc et gris très clair, texte `#111827`, accent bleu
    électrique `#3044EF` ; sombre = bleu nuit `#0C1930`, barres un peu plus claires,
    texte clair, accent vert menthe `#3DE7AB`. Contraste vérifié (texte 4,5:1,
    indicateurs et focus 3:1), coloration du code, recherche, sélection, messages
    compris ; `WINDOW_BACKGROUND` = fond de chaque thème. Bouton actif : bordure
    d'accent.
  - Diagrammes : couleurs de Velin à l'écran (thème « base » de Mermaid, contrastes
    testés) ; HTML exporté neutre (thème « default » comme avant, ni logo ni couleurs).
  - Symbole et mot « Velin » au début de la barre (décoratifs, largeur fixe ; mêmes
    positions dans les deux modes, vérifié dans l'application compilée).
  - « À propos de Velin » dans les paramètres : logo selon le thème actif, version,
    licence MIT, adresse du dépôt en texte sélectionnable ; aucune permission. Le
    panneau défile quand il dépasse la fenêtre (ses boutons étaient sinon hors de
    l'écran).
  - SVG servis comme fichiers de l'application : CSP inchangée. Paquet initial : 635 Ko
    avant, 636 Ko après.
- [x] **7.4 Plan du reste de la phase** : ci-dessous.

### Limites connues de l'étape 1 (phase 7)

- [ ] Réglages perdus une fois (décision) ; le dossier de l'ancien identifiant
      (`io.github.marklite`) n'est jamais effacé : à supprimer à la main si on veut.
- [x] ~~Migration rejouée à chaque démarrage~~ (B1, revue de l'étape 1) : corrigé à
      l'étape 1 bis, une seule migration par installation (marqueur).
- [ ] Migration : si MarkLite tourne encore pendant le premier lancement de Velin, ses
      copies en cours sont aussi recopiées et proposées par Velin (sans verrou vivant
      côté Velin) ; « Ignorer » ou « Plus tard » suffit.
- [ ] Windows : si MarkLite reste installé, son association (`MarkLite.Markdown`) reste
      enregistrée jusqu'à sa désinstallation ; le choix « Toujours ouvrir avec »
      existant n'est pas changé (règle de Windows).
- [ ] Le mot « Velin » de `logo*.svg` est du texte SVG en police du système (DejaVu
      Sans, sinon Arial) : vérifié sous Linux (DejaVu), à vérifier sous Windows (Arial).
- [ ] Linux (GTK) : les listes déroulantes du panneau de paramètres gardent la couleur
      du thème GTK en mode sombre (déjà le cas avant, non lié à Velin).
- [ ] Sur fond sombre, la partie bleu électrique du symbole est peu visible (symbole
      officiel, décoratif ; comme sur `favicon.svg`).
- [x] ~~Le dépôt s'appelle encore `MarkLite`~~ : renommé `Velin` par EsyrisX avant la
      `v0.1.0` ; adresse de « À propos » et des documents changée à l'étape 5 (R1).

### Étape 1 bis : migration rejouée à chaque démarrage (revue de l'étape 1)

- [x] **B1 (P1)** : `migrate()` recopiait les copies de récupération dès que le dossier
      `recovery` de Velin était vide ; l'ancien dossier n'étant jamais vidé, une copie
      effacée par Velin (« Ignorer », ou récupérée puis enregistrée) revenait au
      lancement suivant, avec le risque d'enregistrer une version ancienne par-dessus un
      fichier plus récent (même mécanisme pour `recent.json`). Corrigé : marqueur
      `migration-marklite.done` dans le dossier de données de Velin, écrit
      (`fs_ops::write_atomic`) seulement après une migration terminée sans erreur ;
      présent, `migrate()` ne fait rien ; en cas d'erreur, pas de marqueur, erreur
      journalisée, nouvel essai au lancement suivant. Ancien dossier toujours intact.
      Tests écrits d'abord (ils échouaient) ; vérifié dans l'application compilée
      (copie ignorée, redémarrage : plus proposée).

### Limites connues de l'étape 1 bis

- [ ] Migration interrompue par une erreur après une partie des copies : au lancement
      suivant, le dossier `recovery` de Velin n'est plus vide, le reste n'est pas copié
      (règle de 7.1 gardée) ; les originaux restent dans l'ancien dossier.
- [ ] Installation qui a déjà lancé la version de l'étape 1 (sans marqueur) : au premier
      lancement de l'étape 1 bis, `recent.json` absent côté Velin serait recopié une
      dernière fois ; les copies ne le sont que si Velin n'en a aucune. Seules les
      installations de revue sont concernées (aucune version publiée).
- [ ] Supprimer le marqueur à la main relance la migration (voulu pour un essai).

### Étape 2 : langue de l'interface (français, anglais)

- [x] **L1 (P2) Éditeur des installateurs.** Sans `publisher`, Tauri prend le 2e
      élément de l'identifiant : les installateurs affichaient « github » (Manufacturer
      MSI, Paramètres > Applications). `bundle.publisher` = « EsyrisX » ; test. Vérifié
      dans un installateur NSIS construit sous Linux (`tauri bundle --bundles nsis
--target x86_64-pc-windows-msvc`, binaire remplacé par un fichier factice) :
      `MANUFACTURER "EsyrisX"` et valeur `Publisher` de la clé de désinstallation
      (« github » sans le réglage, vérifié aussi).
- [x] **L2 Dictionnaire anglais** (`src/i18n/en.ts`, type `Messages` élargi depuis
      `fr.ts` : clé manquante, clé en trop ou paramètres différents refusés par le
      compilateur, vérifié). Termes : « Source mode » (brut), « Formatted mode »
      (formaté). Tests : mêmes clés, aucune chaîne vide, mêmes paramètres utilisés.
- [x] **L3 Choix de la langue.**
  - Réglage « Langue » (premier champ des paramètres) : Comme le système (par défaut),
    Français, English. Système : langue de la WebView (`navigator.languages`) ; `fr*`
    donne le français, toute autre langue l'anglais. Réglage invalide ou absent :
    comme le système.
  - Appliquée au démarrage suivant (`src/i18n/index.ts`, choix à l'évaluation du
    module) ; choisir une autre langue l'annonce dans le panneau, puis après
    l'enregistrement, dans la langue choisie. Pas de changement à chaud (raison dans
    `ARCHITECTURE.md`).
  - `lang` de la page ; l'export reste neutre (ni logo ni couleurs ; seuls ses textes
    ajoutés, notes et images absentes, suivent la langue). Le `lang` posé sur `<html>`
    exporté a été retiré à l'étape 2 bis (M1).
  - Dates et nombres selon la langue (`fr-FR`, `en-US`) : barre d'état, recherche,
    tailles en Mo, date d'une copie de récupération.
  - Tests : choix au démarrage (système fr, en, autre ; réglage forcé ; invalide ;
    stockage illisible) ; aucun texte français visible en anglais (tout le
    dictionnaire, et les composants principaux : barres, onglets, recherche, menus,
    paramètres, dialogue d'insertion, messages) ; dialogues natifs transmis à Rust dans
    les deux langues ; textes de l'export en anglais.
  - Tests existants adaptés (ils supposaient la liste des réglages) :
    `settings-panel-dom` (focus initial, ordre de Tab, liste et valeurs des champs),
    `settings` (JSON enregistré) ; pages de référence de l'export (seule la ligne
    `<html lang="fr">` change). Les tests s'exécutent avec un système en français
    (`tests/helpers/language-setup.ts`).
  - Vérifié dans l'application compilée (Linux, WebDriver) : système français :
    interface et `lang` en français ; « English » choisi : message en anglais, rien ne
    change avant le redémarrage, puis tout en anglais ; « Comme le système » : message
    en français, retour au français au redémarrage ; système anglais et allemand :
    anglais.
- [x] **L4 Installateurs.** NSIS : `languages` = English, French : un seul installateur,
      langue de Windows, anglais sinon (vérifié dans l'installateur construit : les deux
      langues et `French.nsh` de Tauri). MSI : `language` = en-US, fr-FR : **un MSI par
      langue** (limite de Tauri 2 et de WiX : pas de choix selon Windows dans un seul
      MSI) ; non construit ici (WiX demande Windows).

Paquet initial : 636 Ko (217 Ko gzip) avant, 653 Ko (223 Ko gzip) après : les deux
dictionnaires sont dans le paquet initial. Charger à la demande celui qui ne sert pas
gagnerait environ 17 Ko (proposé pour l'étape 4, voir `ARCHITECTURE.md`).

### Limites connues de l'étape 2 (phase 7)

- [ ] Langue appliquée seulement au démarrage suivant (décision).
- [ ] Linux : WebKitGTK annonce la langue de la locale du processus ; si elle n'est pas
      installée (par exemple `fr_FR.UTF-8` absente), la WebView annonce `en-US` et
      « Comme le système » donne l'anglais (constaté ici avant d'installer la locale).
- [ ] Restent en français quelle que soit la langue (une seule valeur possible dans
      Tauri) : description de l'association de fichiers « Document Markdown » (colonne
      Type de l'Explorateur), `shortDescription` et description de `Cargo.toml`
      (« Éditeur Markdown léger », paquets Linux, propriétés du `.exe`). À trancher :
      les passer en anglais à l'étape 3 (README en anglais).
- [ ] MSI : un fichier par langue (suffixes `en-US`, `fr-FR`) ; à trancher pour la
      publication (les deux, ou un seul).
- [ ] Non traduits par Velin : boutons standard des dialogues du système et menu par
      défaut de Tauri sous macOS (Édition, Fenêtre : en anglais, déjà le cas) ; journal
      `velin.log` (diagnostic,
      en français) ; détail d'une erreur venant du système d'exploitation (langue du
      système).
- [x] ~~Le `lang` du HTML exporté suit l'interface~~ : corrigé à l'étape 2 bis (M1).
- [x] ~~Titre initial de la fenêtre en français~~ : « Velin » depuis l'étape 2 bis (M2).
- [ ] Installateur NSIS vérifié par son script et son contenu, construit sous Linux avec
      un binaire factice : pas installé ; MSI non construit. À vérifier sur les
      artefacts de la CI et en recette (éditeur « EsyrisX », langue de l'installateur).

### Étape 2 bis : revue de l'étape 2

- [x] **M1 (P2) Langue du HTML exporté.** Le contenu exporté est le texte de
      l'utilisateur, de langue inconnue : un document français exporté depuis
      l'interface anglaise était annoncé en anglais (lecteurs d'écran, correcteur,
      césure). `<html>` revient sans `lang` ; seuls les textes écrits par Velin portent
      `lang` (langue de l'interface) sur leur propre élément : titre « Notes » des notes,
      lien de retour (son `aria-label`), cadre d'une image absente sans texte
      alternatif, texte alternatif d'un diagramme sans `accTitle`, `<title>` « Sans
      titre ». Test écrit d'abord (il échouait). Pages de référence : revenues à
      `a277daf`, sauf `lang="fr"` sur ces éléments (07-footnotes, 14-code, 15-mermaid,
      trapped).
- [x] **M2 (P3) Titre initial de la fenêtre** : « Velin » (neutre) dans
      `tauri.conf.json` au lieu de « Sans titre - Velin » ; le titre posé par
      l'interface ne change pas. Test de la configuration, et vérifié dans l'application
      compilée : nom de la fenêtre native relevé toutes les 100 ms pendant le démarrage,
      seulement « Sans titre - Velin » (système français) ou « Untitled - Velin »
      (système anglais) ; le titre initial n'est jamais vu (fenêtre masquée jusqu'au
      premier rendu).

### Limites connues de l'étape 2 bis

- [ ] Une image absente avec un texte alternatif garde les crochets de l'export
      (`[photo]`) sans `lang` : le texte est celui de l'utilisateur.
- [ ] Sous Linux, le titre initial n'a jamais été visible (fenêtre masquée) ; non
      vérifié sous Windows et macOS, où la fenêtre est aussi créée masquée.

### Étape 3 : documentation et mentions légales

Feu vert d'EsyrisX le 22/12/2026 (étapes 2 et 2 bis validées par la recette, `main` =
`6f3a94b`). Décisions : README en anglais ; captures faites dans l'application
compilée (Linux, Xvfb), interface en anglais, remplaçables plus tard par des captures
Windows ; nom et logo « Velin » réservés (le code reste sous MIT) ; `v0.1.0` publiée
non signée, puis SignPath.

- [x] **D3 `docs/demo.md`** (anglais) : toute la syntaxe prise en charge (titres, mise
      en forme, liens, citations, listes et tâches, tableau aligné, code coloré,
      formules, Mermaid, image locale `docs/images/landscape.svg`, notes de bas de
      page). Écrit sous la forme canonique du mode formaté. Test
      (`tests/demo-doc.test.ts`) : couverture, ouverture en mode formaté sans
      avertissement, règle 3 (0 octet modifié sans édition), et réécriture identique
      même après une édition. Exclu de Prettier.
- [x] **D4 `THIRD-PARTY-NOTICES.md`**, généré par `pnpm notices`
      (`scripts/third-party-notices.mjs`, sans réseau) : dépendances JS de production
      avec leurs fichiers LICENSE / NOTICE / THIRD_PARTY_NOTICES (Mermaid : d3-sankey,
      d3-array en BSD-3-Clause, parties ISC), polices de KaTeX (OFL 1.1), crates Rust
      de `Cargo.lock` pour Windows, Linux et macOS (dépendances normales) ; chaque
      texte une seule fois. 236 paquets JS, 335 crates, 698 Ko. Inclus dans les
      installateurs (`bundle.resources`, vérifié dans le NSIS construit sous Linux et
      dans le `.deb`) ; ligne dans « À propos » (fr, en). Test : textes exigés,
      dépendances directes présentes.
- [x] **D5 Nom et logo réservés** : `assets/brand/TRADEMARKS.md` (usages permis et
      soumis à autorisation) ; `LICENSE` inchangé (testé) ; mention dans le README.
- [x] **D2 `CONTRIBUTING.md`** (anglais) : lancement, contrôles obligatoires, méthode,
      règles de sécurité des données, conventions, textes dans `src/i18n/` avec les
      deux dictionnaires, anonymat des contributions, tests, pull requests.
- [x] **D1 README** en anglais : présentation, 6 captures (`assets/screenshots/`),
      fonctionnalités, installation par système (`.exe` NSIS selon la langue de
      Windows, deux MSI `en-US` et `fr-FR`, « Windows SmartScreen warning »), langue
      de l'interface, raccourcis, encodage et fins de ligne, limites, compilation,
      identité visuelle, licence. « phase 1 sur 7 » supprimé. Captures : application
      compilée sous Linux (Xvfb, WebDriver), dossier personnel vide créé pour
      l'occasion, page web seule (ni barre de titre ni chemin), aucune notification
      visible ; métadonnées retirées par réencodage (blocs IHDR, IDAT, IEND seulement,
      vérifié par un test). Page exportée : vrai dialogue « Export as HTML », affichée
      par Chrome sans interface.

### Limites connues de l'étape 3 (phase 7)

- [ ] Captures faites sous Linux (polices et rendu de WebKitGTK) : à remplacer par des
      captures Windows d'EsyrisX si souhaité (mêmes noms de fichiers).
- [ ] `THIRD-PARTY-NOTICES.md` n'est pas régénéré automatiquement : `pnpm notices`
      après chaque changement de dépendances (le test vérifie seulement les
      dépendances directes). Il couvre les crates des trois systèmes à la fois (un
      installateur Windows liste aussi des crates propres à macOS ou Linux).
- [ ] 38 crates publiées sans fichier de licence : texte de référence de leur licence
      (MIT ou BSD avec leurs auteurs, Apache-2.0, MPL-2.0), indiqué dans le fichier.
- [ ] Inclusion du fichier vérifiée dans l'installateur NSIS (construit sous Linux) et
      le `.deb` ; MSI, `.rpm`, AppImage et `.dmg` non construits ici (même réglage
      `bundle.resources`).
- [ ] `TRADEMARKS.md` décrit une réservation d'usage, sans marque déposée ; ce n'est
      pas un avis juridique.
- [ ] Toujours à trancher (limite de l'étape 2) : description de l'association de
      fichiers (« Document Markdown ») et descriptions de `tauri.conf.json` et
      `Cargo.toml` (« Éditeur Markdown léger »), en français dans les installateurs et
      les paquets Linux, quelle que soit la langue ; non modifiées ici (hors du
      périmètre de l'étape).
- [ ] Le README annonce des installateurs qui ne seront publiés qu'à l'étape 5
      (`v0.1.0`) ; d'ici là, il renvoie à la compilation.

### Étape 4 : paquet initial et démarrage

Feu vert d'EsyrisX le 22/12/2026 (étape 3 validée par la recette, `main` = `44ffe34`).
Décisions : paquet initial **sous 450 Ko** non compressé (653 Ko à l'étape 3), **sans
aucun changement de comportement** ; accepté : **100 ms au plus à la PREMIÈRE
ouverture** d'un élément chargé à la demande (paramètres, recherche, dialogues
d'insertion, menu d'export) ; **aucune attente** pour la saisie, l'ouverture d'un
fichier ou l'enregistrement.

- [x] **P1 Mesures avant tout changement.** Méthodes reproductibles :
  - composition du paquet initial : `pnpm build && node scripts/measure-bundle.mjs`
    (code de chaque module minifié seul par le minificateur de Vite, puis gzip
    niveau 9 ; regroupé par paquet npm ou fichier de `src/`) ;
  - démarrage et mémoire : `dbus-run-session -- node scripts/measure-startup.mjs
<binaire> --runs 10` sous Xvfb (Linux, 2 cœurs) : du lancement à la fenêtre visible
    (Velin ne l'affiche qu'une fois l'interface rendue et prête à la frappe), puis PSS
    de tous les processus (WebKit compris) 5 s plus tard ; un lancement d'échauffement
    écarté, médiane de 10 ;
  - binaire et paquets : `pnpm tauri build --bundles deb,rpm,appimage` (Linux).
  - Trouvé en mesurant : le rapport de composition (`bundle-modules.json`) était écrit
    dans `dist/.vite/`, donc intégré au binaire (Tauri embarque tout `frontendDist`) ;
    il est désormais écrit dans `build-report/` (ignoré par Git).

Mesures (Linux, binaire de release ; les installateurs Windows se mesurent sur les
artefacts de la CI) :

| Mesure                                                                 | Avant (`44ffe34`)                  | Après (fin d'étape 4)                |
| ---------------------------------------------------------------------- | ---------------------------------- | ------------------------------------ |
| Paquet initial, non compressé                                          | 654 Ko                             | **431 Ko** (objectif : 450 Ko)       |
| Paquet initial, gzip                                                   | 220 Ko                             | **137 Ko**                           |
| Fenêtre utilisable (médiane, min-max)                                  | 509 ms (473-607) ; 2e série 529 ms | 495 ms (427-637) ; 2e série 521 ms   |
| Mémoire au repos, PSS (médiane)                                        | 357 Mo ; 2e série 356 Mo           | 356 Mo ; 2e série 355 Mo             |
| Binaire `velin` (release)                                              | 9 181 408 octets                   | 9 171 808 octets (-9,6 Ko)           |
| Paquet `.deb` / `.rpm`                                                 | 5 594 186 / 5 596 156 octets       | 5 582 862 / 5 584 971 octets         |
| AppImage                                                               | 84 232 696 octets                  | 84 224 504 octets                    |
| Compilation release complète (`cargo`, 2 cœurs)                        | 5 min 47 s                         | 6 min 09 s (bruit : profil inchangé) |
| Première ouverture : recherche / lien / paramètres (release, 3 séries) | 6-7 / 7-9 / 27-38 ms               | 9-18 / 12-21 / 26-30 ms              |
| Export HTML jusqu'au premier dialogue natif                            | 0,13-0,18 s                        | 0,09-0,12 s                          |

Lecture : le paquet initial passe sous l'objectif, mais **le démarrage et la mémoire ne
changent pas de façon mesurable** (écarts dans le bruit des séries, environ ±40 ms) : le
langage du mode brut (P4), la plus grosse part retirée, est toujours chargé avant
l'affichage de la fenêtre, dans un fichier à part. Les premières ouvertures prennent
au plus une dizaine de millisecondes de plus (mesuré dans la page, de l'appui à
l'élément visible), loin des 100 ms acceptées. Binaire : -9,6 Ko (rapport de
composition retiré de `dist/`, P1).

- [x] **P4 CodeMirror.** Chargé au démarrage : `@codemirror/view`, `state`, `commands`,
      `language`, `@lezer/common` et `highlight` (tous utilisés : historique, sélection,
      ligne active, parenthèses, caractères spéciaux, recherche). Inutile au paquet
      initial : `@codemirror/lang-markdown`, qui importe **statiquement**
      `@codemirror/lang-html`, donc les langages CSS et JavaScript, `@lezer/lr` et
      `@codemirror/autocomplete` (227 Ko). Ils servent à analyser le HTML écrit dans le
      Markdown (balises, `<style>`, `<script>`) ; les retirer changerait l'analyse du
      HTML et sa couleur : gardés, mais dans un fichier à part
      (`src/editor/raw-language.ts`), **chargé avant la création des éditeurs**
      (`startInterface` attend `loadRawLanguage`, fenêtre encore masquée) : coloration
      et raccourcis Markdown identiques dès la première frappe. Échec : message, éditeur
      sans coloration mais utilisable. Test : arbre de syntaxe identique à
      `lang-markdown` utilisé directement, HTML et tableaux compris. Constat : les
      jetons CSS et JavaScript n'ont aucune couleur en mode brut (la feuille de
      coloration ne les vise pas) ; seule l'analyse HTML change l'affichage.
- [x] **P2 Chargement à la demande** (`src/ui/lazy.ts`, `src/ui/lazy-ui.ts`) :
      paramètres (premier clic), dialogues d'insertion (premier lien, image, bloc de
      code, tableau, Ctrl+K compris), recherche et remplacement (premier Ctrl+F, Ctrl+H
      ou bouton ; le panneau prend la place réservée au-dessus de l'éditeur),
      contrôleur d'export et cadre d'impression (premier choix d'un format). Pendant un
      chargement, un nouvel appui n'ouvre rien de plus (Ctrl+F puis Ctrl+H : une seule
      ouverture, avec « Remplacer ») ; échec : message (fr, en), journal, application
      utilisable, nouvel essai possible ; boutons de la barre inchangés.
      `check-bundle` : 450 Ko au plus, et liste des parties qui doivent rester à part.
      Restent au démarrage : le menu d'export (1,7 Ko : son bouton garde sa place et
      s'ouvre sans attente) et le second dictionnaire (17 Ko, 6 Ko gzip : il faudrait
      rendre asynchrones tous les textes du démarrage ; l'objectif est atteint sans).
- [x] **P3 Binaire Rust.** Le profil release demandé était déjà en place depuis la
      phase 1 (`lto`, `opt-level = "s"`, `codegen-units = 1`, `strip`). Mesuré sur le
      binaire Linux (compilation complète, 2 cœurs) : profil par défaut 25,6 Mo (495 s),
      profil actuel 9,18 Mo (428 s), `opt-level = "z"` 8,58 Mo (459 s) mais démarrage
      médian 544 ms contre 487 ms : `"s"` gardé. `panic` non modifié (`unwind`).
      **Vérification demandée : le message de plantage n'était PAS dans le journal**
      (seulement sur la sortie d'erreur, inexistante sous Windows sans console) :
      crochet `src-tauri/src/panic_log.rs`, installé au démarrage, qui l'écrit dans
      `velin.log` (message, fil, emplacement ; passages cités entre accents graves
      masqués : jamais de texte de document), puis comportement par défaut. Tests Rust.
- Vérifié dans l'application compilée (release et debug, Linux, WebDriver) : coloration
  du mode brut présente, aucun message ; Ctrl+F, Ctrl+F, Ctrl+H en rafale : un panneau,
  avec « Remplacer » ; Ctrl+K deux fois : un dialogue ; deux clics sur ⚙ : un panneau ;
  export HTML : question des pertes (document avec HTML), puis dialogue « Exporter en
  HTML ».

Composition du paquet initial avant l'étape (45 premiers modules ou paquets) :

| Module ou paquet                  | Modules | Ko (minifié) | Ko (gzip) |
| --------------------------------- | ------: | -----------: | --------: |
| @codemirror/view                  |       1 |        176.8 |      54.1 |
| @lezer/javascript                 |       1 |         77.0 |      30.2 |
| @codemirror/state                 |       1 |         49.3 |      15.2 |
| @lezer/markdown                   |       1 |         39.0 |      12.2 |
| @lezer/common                     |       1 |         29.3 |       9.4 |
| @codemirror/commands              |       1 |         28.0 |       8.2 |
| @lezer/lr                         |       1 |         27.1 |       8.6 |
| @tauri-apps/api                   |       7 |         22.9 |       6.1 |
| @codemirror/language              |       1 |         22.0 |       7.5 |
| src/i18n/fr.ts                    |       1 |         18.4 |       7.0 |
| @lezer/css                        |       1 |         17.7 |       8.1 |
| src/i18n/en.ts                    |       1 |         16.3 |       6.3 |
| @lezer/html                       |       1 |         15.9 |       6.3 |
| @codemirror/lang-html             |       1 |         14.7 |       5.3 |
| @codemirror/lang-css              |       1 |          9.8 |       4.3 |
| @codemirror/lang-markdown         |       1 |          9.5 |       3.7 |
| @codemirror/autocomplete          |       1 |          9.1 |       3.6 |
| src/main.ts                       |       1 |          8.3 |       3.2 |
| src/editor/raw-commands.ts        |       1 |          7.7 |       2.7 |
| @lezer/highlight                  |       1 |          7.7 |       2.7 |
| @codemirror/lang-javascript       |       1 |          7.4 |       2.8 |
| src/ui/format-toolbar.ts          |       1 |          6.6 |       2.4 |
| src/editor/raw.ts                 |       1 |          5.5 |       2.5 |
| src/state/workspace.ts            |       1 |          4.4 |       1.7 |
| src/state/session.ts              |       1 |          4.3 |       1.4 |
| src/ui/dialog.ts                  |       1 |          3.9 |       1.5 |
| src/commands/mode.ts              |       1 |          3.7 |       1.4 |
| src/state/file-watch.ts           |       1 |          3.6 |       1.3 |
| src/ipc/index.ts                  |       1 |          3.1 |       1.2 |
| src/commands/file.ts              |       1 |          3.1 |       1.0 |
| src/ui/find-panel.ts              |       1 |          3.0 |       1.2 |
| src/ui/tab-bar.ts                 |       1 |          2.9 |       1.2 |
| src/ui/settings-panel.ts          |       1 |          2.8 |       1.1 |
| src/editor/raw-search.ts          |       1 |          2.7 |       1.1 |
| @marijn/find-cluster-break        |       1 |          2.6 |       1.3 |
| style-mod                         |       1 |          2.5 |       1.3 |
| src/state/recovery.ts             |       1 |          2.4 |       1.0 |
| src/markdown/validate.ts          |       1 |          2.3 |       1.2 |
| src/ui/recent-menu.ts             |       1 |          2.0 |       0.8 |
| src/ui/insert-dialogs.ts          |       1 |          2.0 |       0.8 |
| src/state/auto-save.ts            |       1 |          1.7 |       0.8 |
| src/ui/export-menu.ts             |       1 |          1.7 |       0.7 |
| w3c-keyname                       |       1 |          1.5 |       0.8 |
| src/commands/export.ts            |       1 |          1.5 |       0.7 |
| src/editor/find.ts                |       1 |          1.4 |       0.7 |
| (39 autres)                       |      39 |         22.5 |      12.4 |
| **Fichier réel (paquet initial)** |         |    **654.5** | **219.8** |

Composition après l'étape (25 premiers) :

| Module ou paquet                  | Modules | Ko (minifié) | Ko (gzip) |
| --------------------------------- | ------: | -----------: | --------: |
| @codemirror/view                  |       1 |        176.8 |      54.1 |
| @codemirror/state                 |       1 |         49.3 |      15.2 |
| @lezer/common                     |       1 |         29.3 |       9.4 |
| @codemirror/commands              |       1 |         27.9 |       8.2 |
| @tauri-apps/api                   |       7 |         22.9 |       6.1 |
| @codemirror/language              |       1 |         21.9 |       7.5 |
| src/i18n/fr.ts                    |       1 |         18.6 |       7.1 |
| src/i18n/en.ts                    |       1 |         16.6 |       6.4 |
| src/main.ts                       |       1 |          9.3 |       3.6 |
| src/editor/raw-commands.ts        |       1 |          7.7 |       2.7 |
| @lezer/highlight                  |       1 |          7.6 |       2.7 |
| src/ui/format-toolbar.ts          |       1 |          6.6 |       2.4 |
| src/editor/raw.ts                 |       1 |          5.4 |       2.5 |
| src/state/workspace.ts            |       1 |          4.4 |       1.7 |
| src/state/session.ts              |       1 |          4.3 |       1.4 |
| src/ui/dialog.ts                  |       1 |          3.9 |       1.5 |
| src/commands/mode.ts              |       1 |          3.7 |       1.4 |
| src/state/file-watch.ts           |       1 |          3.6 |       1.3 |
| src/ipc/index.ts                  |       1 |          3.1 |       1.2 |
| src/commands/file.ts              |       1 |          3.1 |       1.0 |
| src/ui/tab-bar.ts                 |       1 |          2.9 |       1.2 |
| src/editor/raw-search.ts          |       1 |          2.7 |       1.1 |
| @marijn/find-cluster-break        |       1 |          2.6 |       1.3 |
| style-mod                         |       1 |          2.5 |       1.3 |
| src/state/recovery.ts             |       1 |          2.4 |       1.0 |
| (45 autres)                       |      45 |         30.7 |      16.3 |
| **Fichier réel (paquet initial)** |         |    **431.2** | **136.8** |

### Limites connues de l'étape 4 (phase 7)

- [ ] Démarrage et mémoire inchangés à la mesure : le langage du mode brut est retiré
      du paquet initial mais toujours chargé avant l'affichage. Le différer après
      l'affichage changerait la coloration et les raccourcis Markdown pendant les
      premières dizaines de millisecondes : non fait (décision « aucun changement de
      comportement »).
- [ ] Mesures faites sous Linux (Xvfb, WebKitGTK, 2 cœurs), bruit d'environ ±40 ms sur
      le démarrage ; Windows (WebView2) et macOS non mesurés ; tailles des installateurs
      Windows à relever sur les artefacts de la CI.
- [ ] Un plantage avant l'initialisation de Tauri (avant `setup`) n'est pas écrit dans
      le journal (crochet pas encore installé).
- [ ] La toute première ouverture de la recherche, d'un dialogue d'insertion, des
      paramètres ou de l'export attend son fichier (une dizaine de millisecondes
      mesurées ; plus sur un disque lent).

### Étape 5 : publication automatisée, `v0.1.0` non signée

Feu vert d'EsyrisX le 22/12/2026 (étape 4 validée par la recette, `main` = `6435c39`),
pour l'étape 5 seulement.

Décisions d'EsyrisX (22/12/2026) :

- le dépôt est renommé `EsyrisX/MarkLite` → `EsyrisX/Velin` **avant** la `v0.1.0`
  (fait par EsyrisX sur GitHub ; l'ancienne adresse redirige) ;
- **publication en brouillon** : la CI prépare un brouillon de release, EsyrisX fait
  la recette sur ses installateurs puis le publie à la main ;
- **macOS publié** (`.dmg` non signé, non notarisé), marqué « non testé à la main » ;
- **Windows** : le `.exe` (NSIS, recommandé) et les deux MSI (en-US, fr-FR) ;
- l'étiquette `v0.1.0` est posée par EsyrisX (le développeur n'en crée aucune).

Tâches :

- [x] **R1** (`08105dc`) : nouvelle adresse <https://github.com/EsyrisX/Velin> (« À
      propos », README, CONTRIBUTING, TRADEMARKS, `Cargo.toml` `repository` et
      `homepage`, `package.json` `homepage` et `repository`, `tauri.conf.json`
      `bundle.homepage`, documents). Mentions historiques gardées (« anciennement
      MarkLite », `io.github.marklite` de la migration, CHANGELOG passé,
      `docs/RECETTE-WINDOWS.md`). Test : aucune adresse de l'ancien dépôt hors de ces
      exceptions (`tests/repository-url.test.ts`).
- [x] **R2** (`8e13783`) : `.github/workflows/release.yml` (voir `ARCHITECTURE.md`,
      « Phase 7, étape 5 »). Étiquette `v*` poussée ou `workflow_dispatch` (sans
      publication), jamais une pull request ; étiquette = version des trois fichiers
      avant toute compilation ; mêmes tests que `ci.yml` ; tauri-action **v1.0.1**
      (dernière version au 22/12/2026) en construction seule ; liste exacte des
      7 fichiers ; `SHA256SUMS.txt` calculé puis revérifié sur les fichiers joints ;
      brouillon « Velin <version> » créé par `gh release create --draft`. Sécurité :
      `contents: write` pour le seul job `draft`, actions épinglées par empreinte,
      seul `GITHUB_TOKEN`, pas de cache. Tests : `tests/release-workflow.test.ts`.
- [x] **R3** (`da0de25`) : modèle des notes `.github/release-notes.md` (anglais),
      rempli par `scripts/release-notes.mjs` : nouveautés, fichier à télécharger,
      SmartScreen (More info, Run anyway ; SignPath prévu), Gatekeeper, vérification
      SHA-256 (PowerShell, `sha256sum`, `shasum`), mise à jour depuis MarkLite.
      Tests : `tests/release-notes.test.ts`.
- [x] **R4** (`b6dd07c`) : entrée « 0.1.0 - non publiée » du CHANGELOG ; le détail
      par phase passe sous « Historique du développement ». Test :
      `tests/changelog.test.ts`.

Vérifié par le développeur : `actionlint` 1.7.12 (avec `shellcheck`) sans remarque sur
`release.yml` et `ci.yml` ; empreintes des actions relevées avec `git ls-remote`
(étiquettes du dépôt de chaque action) ; noms des fichiers Linux confirmés par une
construction locale (`Velin_0.1.0_amd64.deb`, `Velin-0.1.0-1.x86_64.rpm`,
`Velin_0.1.0_amd64.AppImage`) ; scripts des jobs `assemble` et `draft` (regroupement,
liste, `SHA256SUMS.txt`, `sha256sum --check`, liste des fichiers pour `gh`) simulés
localement ; une étiquette `v0.1.1` refusée.

Pour la publication (EsyrisX) : 1. essai par Actions > Release > Run workflow
(artefact `velin-release`, aucune publication) ; 2. pousser l'étiquette `v0.1.0` ; 3. recette sur les installateurs du brouillon ; 4. poser la date dans `CHANGELOG.md`
(« 0.1.0 - JJ/MM/AAAA ») ; 5. publier le brouillon à la main.

### Limites connues de l'étape 5 (phase 7)

- [x] ~~`release.yml` n'a jamais tourné sur GitHub~~ : exécuté sur l'étiquette `v0.1.0`
      (brouillon avec les 7 installateurs et `SHA256SUMS.txt`, recette 7.44 et 7.45,
      publié par EsyrisX le 23/12/2026). Le nom du `.dmg` universel était donc le bon.
- [ ] Construction macOS universelle réussie, mais le `.dmg` n'a pas été essayé à la
      main (pas de Mac) : annoncé « non testé à la main ».
- [x] ~~Date de la 0.1.0 dans `CHANGELOG.md`~~ : posée à l'étape 1 de la 0.1.1
      (2026-12-23).
- [x] ~~Liens des notes valides seulement une fois l'étiquette poussée~~ : l'étiquette
      `v0.1.0` existe.
- [ ] Paquets Linux construits sur `ubuntu-latest` (glibc récente) alors que les notes
      disaient « any distribution » : traité dans la 0.1.1 (E3).

### 7.4 Plan du reste de la phase 7

Ordre décidé par EsyrisX le 22/12/2026 : étape 2 langue de l'interface (ci-dessus) ;
étape 3 documentation et mentions légales (ci-dessus) ; étape 4 (ci-dessus) paquet initial et démarrage ;
étape 5 (ci-dessus) publication automatisée et `v0.1.0` non signée ; étape 6 demande à SignPath
Foundation. Chaque étape attend la validation d'EsyrisX.

**Étape 5 : publication automatisée, `v0.1.0` non signée.** Faite (ci-dessus) ;
décisions du 22/12/2026 : renommage avant la `v0.1.0`, brouillon relu puis publié à la
main par EsyrisX, macOS publié non signé (« non testé à la main »), `.exe` et deux MSI.
Étiquette `v0.1.0`, recette sur les installateurs du brouillon (cas 7.44 à 7.50) et
publication faites par EsyrisX le 23/12/2026.

**Étape 6 : signature des installateurs (Windows SmartScreen).** Décision : demande à
**SignPath Foundation** (projets open source, gratuit, éditeur affiché « SignPath
Foundation » : le pseudonyme est préservé) ; **aucun certificat au nom d'EsyrisX**
(règle d'anonymat). La demande suppose une publication existante (`v0.1.0`). Rappel :
aucune signature ne supprime l'avertissement SmartScreen tout de suite ; la réputation se
construit avec les téléchargements, y compris en EV depuis 2024. Options étudiées
(référence) :

| Option                                    | Coût indicatif        | Éditeur affiché          | Remarques                                                                                                                                                                                      |
| ----------------------------------------- | --------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pas de signature                          | 0                     | « Éditeur inconnu »      | Avertissement à chaque nouvelle version                                                                                                                                                        |
| SignPath Foundation (projets open source) | gratuit               | « SignPath Foundation »  | Licence OSI (MIT : oui), construction entièrement automatisée en CI, double authentification, une première publication déjà faite, politique de signature publiée ; **préserve le pseudonyme** |
| Azure Artifact Signing                    | environ 10 $ par mois | nom de l'entité vérifiée | Particuliers : seulement aux États-Unis et au Canada selon Microsoft ; identité réelle vérifiée                                                                                                |
| Certificat OV (DigiCert, Sectigo...)      | 150 à 300 $ par an    | nom vérifié du titulaire | Clé sur matériel ou HSM en nuage depuis 2023 ; **affiche un nom réel** : exclu                                                                                                                 |
| Certificat EV                             | 400 $ et plus par an  | nom de l'organisation    | Plus d'avantage SmartScreen depuis 2024 : exclu                                                                                                                                                |

- Une fois acceptée : signature dans la CI selon les règles de SignPath (construction
  entièrement automatisée, politique de signature publiée).
- macOS : signature et notarisation demandent le programme développeur d'Apple (99 $ par
  an) et affichent le nom du titulaire : non proposé.

## Après la v0.1.0

Plan d'EsyrisX (23/12/2026). Une branche par version (voir `CLAUDE.md`, « Règles
Git ») ; `main` est toujours la dernière version publiée.

- [x] **0.1.0** : première publication (23/12/2026). La branche `version/0.1.0` garde
      l'état de cette release.
- [x] **0.1.1 : maintenance**, publiée le 23/12/2026 (branche `version/0.1.1`). Étape 1 :
      règles Git par version (E1), documents après la sortie (E2), paquets Linux
      compatibles avec plus de distributions (E3) ; étape 1 bis : test sauté qui
      plantait sous Windows (F1) ; validées par la revue (`08bed69`, CI et essai à
      blanc de `release.yml` réussis ; glibc mesurée 2.34 pour `.deb` et `.rpm`, 2.35
      pour l'AppImage). Étape 2, préparation de la sortie : version 0.1.1 (S1),
      entrée du CHANGELOG (S2), notes de version génériques avec nouveautés par
      version dans `.github/whats-new/` (S3), configuration Linux minimale exacte
      dans le README et les notes (S4), logo du README selon le thème du visiteur
      (S5). Restent à EsyrisX : étiquette `v0.1.1`, recette sur le brouillon,
      publication ; puis la date dans le CHANGELOG.
- [ ] **0.3.0 : export vers le format PMD existant** (Portable Markdown,
      spécification 0.1 en brouillon), étude d'abord (`docs/PMD-ETUDE.md`) ; prévu
      d'abord en 0.2.0, repoussé par la décision du renommage ; branche `feature/pmd`.
      Celvrite n'invente pas de format : il exporte vers celui de
      <https://portablemarkdown.com>. La base d'export de la phase 6 (`ExportFormat`,
      `src/export/`) est prévue pour ce format. Voir « 0.3.0 : export PMD » plus bas.
      (Correction du 23/12/2026 : il était écrit « spécification du format écrite et
      validée avant tout code », ce qui était inexact.)
- [~] **Site web de Celvrite** (ancien nom prévu : site de Velin) :
  <https://celvrite.github.io>, dépôt `celvrite/celvrite.github.io` de
  l'organisation GitHub « celvrite ». **Partie 1 lancée par EsyrisX le
  23/12/2026** (page d'accueil bilingue), **en ligne depuis le 23/12/2026**, avec un
  chat développeur dédié du même projet Claude ; **partie 2 après la sortie de la
  0.3.0**, pour présenter toutes les fonctionnalités, export PMD compris. (Correction de la revue de l'étape 1 de
  la 0.3.0 : il était écrit « après la 0.3.0 » pour tout le site.)
- [ ] **Demande à SignPath Foundation : plus tard**, une fois que le projet aura un
      peu de visibilité (décision d'EsyrisX du 23/12/2026, qui remplace « après la
      publication de la 0.2.0 ») ; préparation dans `docs/SIGNPATH.md`.
- [x] ~~**0.1.2 : demande de signature Windows à SignPath Foundation**~~ : **abandonnée,
      jamais publiée** (renommage) ; son contenu est repris dans la 0.2.0, et la demande
      se fera après la publication de la 0.2.0, sous le nom Celvrite.
      Historique de la 0.1.2 (étape 6 de la
      phase 7 ; options et raisons dans « 7.4 Plan du reste de la phase 7 »), branche
      `version/0.1.2`. Étape 1, préparation (rien n'est signé) : CHANGELOG (G1),
      section « Code signing policy » du README et des notes de version (G2),
      déclaration « Privacy » vérifiée dans le code (G3), désinstallation (G4),
      `docs/SIGNPATH.md` : conditions, démarches d'EsyrisX et changements futurs de
      `release.yml` (G5). Étape 2 : nom du paquet `.rpm` corrigé (H1), version 0.1.2,
      CHANGELOG, nouveautés de la version (H2). La 0.1.2 est publiée avant la demande,
      pour que la politique soit sur la page d'accueil. Restent à EsyrisX : étiquette
      `v0.1.2`, recette, publication ; puis double authentification GitHub, formulaire
      de demande ; une fois accepté, compte et projet SignPath et intégration dans
      `release.yml`. Point à signaler à SignPath : `notify` sous
      CC0-1.0 seule (licence non approuvée par l'OSI).

## 0.2.0 : Celvrite (renommage)

Décisions d'EsyrisX (23/12/2026) :

- le projet s'appelle **Celvrite** : le nom Velin est déjà utilisé par un autre éditeur
  Markdown (velin.md) ;
- organisation GitHub « celvrite » créée (réservation du nom) ; site prévu sur
  <https://celvrite.github.io> (dépôt `celvrite/celvrite.github.io`, chat développeur
  dédié plus tard) ;
- **0.2.0 = renommage** ; l'export PMD est repoussé en **0.3.0** (branche
  `feature/pmd`, spécification d'abord) ;
- la 0.1.2 est abandonnée (jamais publiée) ; son contenu (politique de signature,
  confidentialité, désinstallation, nom du paquet `.rpm`) est repris ;
- demande à SignPath Foundation **après la publication de la 0.2.0**, sous le nom
  Celvrite (remplacé le 23/12/2026 : **plus tard**, une fois que le projet aura un peu
  de visibilité, voir « Après la v0.1.0 ») ;
- dépôt renommé `EsyrisX/Velin` → `EsyrisX/Celvrite` par EsyrisX **juste avant la
  sortie** (l'ancienne adresse redirige) ; branche `version/0.2.0` créée sur
  `ed879f6`.

### Étape 1 : renommage complet, sauf les images

Feu vert d'EsyrisX le 23/12/2026 (étape 1 seulement).

- [x] **N1** : nom et identifiant (même liste qu'en 7.1) : productName, identifiant
      `io.github.esyrisx.celvrite`, paquet npm et crate `celvrite` / `celvrite_lib`,
      fenêtre, association `Celvrite.Markdown`, journal `celvrite.log`, réglages
      `celvrite.settings`, textes fr / en, installateurs `Celvrite_<version>_…`
      (paquets `.deb` / `.rpm` : `celvrite`), notes de version, README, CONTRIBUTING,
      TRADEMARKS, `docs/SIGNPATH.md`, adresse <https://github.com/EsyrisX/Celvrite>.
      Test `tests/name.test.ts` : ancien nom interdit hors liste blanche commentée.
- [x] **N2** : migration depuis Velin, et toujours depuis MarkLite (liste ordonnée,
      le plus récent qui existe, un marqueur par migration, rien supprimé) ; réglages
      remis à zéro une fois (notes, CHANGELOG). 13 tests Rust.
- [x] **N3** : symbole + nom en texte dans l'interface et le README ; garde-fou de
      publication (`scripts/check-brand-name.mjs`) ; liste du pack ci-dessous.
- [x] **N4** : CHANGELOG (la 0.1.2 devient une partie de la 0.2.0), `CLAUDE.md` (nom,
      bundle `celvrite-<X.Y.Z>-etape-<N>-<hash>.bundle`), ARCHITECTURE, HANDOVER.
      Version toujours 0.1.2 dans les fichiers de version (0.2.0 à l'étape de sortie,
      avec `.github/whats-new/0.1.2.md` renommé en `0.2.0.md`).

### Limites connues de l'étape 1 (0.2.0)

- [x] ~~Images : logos et captures d'écran de l'ancien pack~~ : remplacés à l'étape 2.
- [ ] Liens vers `https://github.com/EsyrisX/Celvrite` invalides tant que le dépôt n'est
      pas renommé (juste avant la sortie).
- [ ] Mise à jour depuis Velin non vérifiée dans une vraie installation (recette) :
      Celvrite s'installe à côté de Velin ; l'association des fichiers de Velin reste
      jusqu'à sa désinstallation.
- [ ] Migration : si Velin tourne encore au premier lancement de Celvrite, ses copies
      en cours sont aussi reprises (sans verrou vivant côté Celvrite), comme au passage
      MarkLite → Velin.

### Étape 2 : pack d'identité de Celvrite, corrections de la revue de l'étape 1

Feu vert d'EsyrisX le 23/12/2026 (étape 2 seulement). Pack fourni (8 fichiers,
vérifié par la supervision, relu ici : mot en tracés, aucun texte, script ni lien
dans les SVG, couleurs inchangées).

- [x] **P1** : `assets/brand/` remplacé par le pack (mêmes noms ; nouveaux :
      `icon.ico`, `icon.icns`, `favicon.ico`) ; TRADEMARKS.md réserve aussi ces
      fichiers.
- [x] **P2** : `pnpm tauri icon assets/brand/icon-1024.png` (CLI 2.13.1) pour les PNG
      de `src-tauri/icons/` ; `icon.ico` et `icon.icns` du pack gardés : comparés au
      rendu direct du dessin vectoriel, plus proches pour 48 px et plus (écart moyen
      0,16 à 0,17 sur 255, contre 0,24 à 0,95 pour ceux générés depuis le PNG), et
      l'ICO du pack a aussi 128 px. Leurs petites tailles (16 à 32 px de l'ICO,
      16@2x de l'ICNS) s'écartent davantage du dessin (environ 9 sur 255 : retouche
      probable pour les petites tailles, à juger à l'œil) ; l'ICNS du pack n'a pas
      d'entrées 16 et 32 en 1x (macOS les dérive des 2x). Favicon de l'interface :
      `favicon.svg`, repli `favicon.ico`.
- [x] **P3** : « À propos » avec le logo du thème actif ; README avec `<picture>`.
- [x] **P4** : le garde-fou de N3 passe (test ; étape du workflow rejouée en local
      pour une étiquette et pour un essai à blanc).
- [x] **P5** : six captures refaites dans l'application compilée (anglais, dossier
      personnel vide, sans métadonnées).
- [x] **F1 (P1 de la revue)** : CI Windows rouge (run 51334605311) : les quatre
      scripts de publication comparaient `import.meta.url` à `file://${argv[1]}`,
      faux sous Windows ; `pathToFileURL`. Test qui les lance en ligne de commande.
- [x] **F2 (P2 de la revue)** : `.github/whats-new/0.1.2.md` supprimé,
      `.github/whats-new/0.2.0.md` avec « Upgrading from Velin », qui remplace alors
      la section générique (encadrée par des commentaires dans le modèle).
- [x] **F3 (P3 de la revue)** : fermer Velin avant le premier lancement de Celvrite
      (notes et README).

### Limites connues de l'étape 2 (0.2.0)

- [x] Essai à blanc de `release.yml` : le job `assemble` échouait tant que les
      fichiers de version disaient 0.1.2 (plus de `.github/whats-new/0.1.2.md`, F2).
      Arrêt attendu, constaté par la revue ; levé par S1 (étape 3), à confirmer par
      un nouvel essai à blanc.
- [ ] F1 non reproductible sous Linux (l'ancien test y passait) : la correction se
      vérifie dans la CI Windows.
- [ ] Icônes macOS (`icon.icns`) non vérifiées sur un Mac ; petites tailles de
      `icon.ico` à juger à l'œil sous Windows (recette).
- [ ] Partie bleue du symbole peu contrastée sur fond sombre (logo officiel ;
      inchangé depuis 7.3).

### Étape 3 : préparation de la sortie

Feu vert d'EsyrisX le 23/12/2026 (étape 3 seulement), après la revue des étapes 1
et 2 (`version/0.2.0` = `9854293`, CI verte sur les trois systèmes, essai à blanc :
7 installateurs `Celvrite_0.1.2_…` construits et vérifiés, arrêt attendu sur les
notes).

- [x] **S1** : version **0.2.0** dans `package.json`, `src-tauri/Cargo.toml`,
      `src-tauri/Cargo.lock` et `src-tauri/tauri.conf.json` (test de concordance ;
      `cargo check --locked` ; `check-release-version.mjs v0.2.0` accepte).
- [x] **S2** : entrée « 0.2.0 (non publiée) » du CHANGELOG relue avec le code et les
      notes. Précisé : installateurs `Celvrite_0.2.0_…`, anciennes adresses du dépôt
      redirigées, Celvrite installé à côté de Velin. Retiré : la correction du nom du
      paquet `.rpm`, qui ne touchait qu'un texte jamais publié. Les changements sans
      effet pour l'utilisateur (scripts sous Windows, garde-fou des images, section
      de mise à jour propre à une version) passent sous « Développement ». Date posée
      après la publication.
- [x] **S3** : notes générées (`node scripts/release-notes.mjs 0.2.0`) relues avec
      `.github/whats-new/0.2.0.md` et le CHANGELOG : cohérentes, texte inchangé.
      Nouveau test : tous les liens visent `github.com/EsyrisX/Celvrite` (les
      `/blob/` à l'étiquette `v0.2.0`), chaque ancre du README citée existe
      (`#code-signing-policy`, `#known-limitations`), chaque fichier cité existe.

### Limites connues de l'étape 3 (0.2.0)

- [ ] Les liens des notes ne marchent qu'une fois le dépôt renommé
      `EsyrisX/Celvrite` (par EsyrisX, juste avant l'étiquette) ; ceux en `/blob/v0.2.0/`
      qu'une fois l'étiquette posée.
- [ ] Essai à blanc de `release.yml` en 0.2.0 non exécuté (job `assemble` attendu
      vert) ; recette Windows de la 0.2.0 à faire sur les installateurs du brouillon.
- [ ] Ligne vide double avant « Known limitations » dans les notes générées (déjà
      présente en 0.1.1 ; sans effet sur l'affichage GitHub).

### Sortie de la 0.2.0

- [x] **Publiée le 23/12/2026** : dépôt renommé `EsyrisX/Celvrite`, étiquette
      `v0.2.0`, recette Windows faite par EsyrisX sur les installateurs du brouillon
      (cas 20.1 à 20.15), brouillon publié ; `main` = `5ad5fbb` ; date posée dans le
      CHANGELOG (étape 1 de la 0.3.0, P2).
- [x] **Problème de la revue : identité des étiquettes.** Des étiquettes annotées
      avaient été posées avec une identité autre qu'EsyrisX ; elles ont été recréées le
      23/12/2026 (mêmes commits, même message). La tâche P3 de l'étape 1 de la 0.3.0
      (`scripts/check-tag-identity.mjs`, travail `version` de `release.yml`) empêche que
      cela se reproduise.

### Pack d'identité attendu pour l'étape 2 (fait, étape 2)

Jusqu'à l'étape 2, l'interface (barre d'outils, « À propos ») et le README montrent le
symbole actuel et le nom « Celvrite » en texte, dans la police de l'application ;
`release.yml` refuse de publier tant qu'une image de `assets/brand/` ou une icône de
`src-tauri/icons/` contient encore l'ancien nom (N3, `scripts/check-brand-name.mjs`).

Fichiers attendus, aux mêmes noms, dans `assets/brand/` :

| Fichier                | Usage                                                       | Remarque                                          |
| ---------------------- | ----------------------------------------------------------- | ------------------------------------------------- |
| `logo.svg`             | logo complet pour fond clair (README, « À propos »)         | le mot **en tracés** de préférence (pas en texte) |
| `logo-dark.svg`        | logo complet pour fond sombre (README, « À propos »)        | idem                                              |
| `icon.svg`             | symbole seul (barre d'outils, en-tête provisoire du README) | sans texte                                        |
| `icon-1024.png`        | source des icônes de l'application (`pnpm tauri icon`)      | 1024 × 1024, fond transparent                     |
| `icon.ico`             | icône Windows (sinon générée depuis `icon-1024.png`)        | 16 à 256 px                                       |
| `icon.icns`            | icône macOS (sinon générée depuis `icon-1024.png`)          |                                                   |
| `favicon.svg`          | petite taille                                               |                                                   |
| `favicon.ico`          | petite taille, ancien format                                | nouveau fichier                                   |
| couleurs (si changées) | `src/styles/main.css`, contrastes testés                    | clair et sombre                                   |

À faire à l'étape 2 avec ce pack : régénérer `src-tauri/icons/`, rétablir dans le
README le bloc `<picture>` de S5 (variante sombre et claire) et le logo de « À
propos », refaire les captures d'écran (`assets/screenshots/`, qui montrent encore
l'ancien nom dans l'interface), retirer les deux logos de la liste blanche de
`tests/name.test.ts`.

## 0.3.0 : export PMD

Décisions d'EsyrisX (23/12/2026) :

- **PMD est un format existant** (Portable Markdown, <https://portablemarkdown.com>,
  spécification 0.1 en brouillon, implémentation de référence `pmd-rs`) : Celvrite
  exporte vers lui, il n'invente pas de format ;
- branche `feature/pmd` créée par la supervision ;
- étape 1 : étude et préparation, **sans code d'export PMD ni dépendance nouvelle** ;
- site web : partie 1 (page d'accueil bilingue) lancée le 23/12/2026, la suite après
  la 0.3.0 ; la demande à SignPath plus tard (voir « Après la v0.1.0 »).

### Étape 1 : étude du format existant et préparation

- [x] **P1** : `docs/PMD-ETUDE.md` : format (structure, méta, corps, styles, pages,
      polices, images, tableaux, brouillon), correspondance avec Celvrite, options
      d'implémentation sans décision, polices, intégration, tests, risques, questions
      pour EsyrisX. Sources : `SPEC.md` et `LAYOUT.md` du dépôt `spec` (commit
      `aad68c6`), `pmd-rs` (commit `d2d8b89`), site ; mesures avec `pmd` compilé depuis
      ce commit.
- [x] **P2** : CHANGELOG (0.2.0 datée), ROADMAP (entrée 0.3.0 corrigée, sortie de la
      0.2.0, décisions, problème des étiquettes).
- [x] **P3** : contrôle de l'identité de l'étiquette dans `release.yml` :
      `scripts/check-tag-identity.mjs` (et `.d.mts`), étape « Étiquette annotée et
      posée par EsyrisX » du travail `version` (push d'étiquette seulement ; objet
      étiquette relu depuis origin ; type et signataire lus par `git cat-file -t` et
      `git for-each-ref`) ; étiquette simple refusée ; signataire exactement EsyrisX ;
      message sans le nom ni l'adresse trouvés, avec la commande pour recréer
      l'étiquette. Tests : `tests/tag-identity.test.ts` (fonction, CLI, étape exécutée
      avec git sur un dépôt local, après une étiquette simple au même nom dans le
      clone).
- [x] **P4** : `CLAUDE.md`, règles Git : étiquettes posées par EsyrisX avec
      l'identité EsyrisX réglée dans le clone, annotées, refusées sinon par
      `release.yml` (demande explicite d'EsyrisX ; rien d'autre ne change).

### Limites connues de l'étape 1 (0.3.0)

- [ ] L'étape P3 n'a pas tourné sur GitHub sur une vraie étiquette : simulée par la
      supervision (4 cas, aucune fuite d'identité) ; le journal montre ce qui est lu.
- [x] ~~Étude PMD : points à vérifier à l'implémentation~~ : vérifiés à l'étape 2 avec
      `pmd` (d2d8b89) : section méta vide acceptée ; emphase sur ponctuation écrite en
      référence de caractère (`entie&#x72;*.*`), lue comme emphase par `pmd` ; profil
      SVG toujours non spécifié (un SVG sans dimensions est une perte).
- [x] ~~Décisions d'EsyrisX attendues avant l'étape 2~~ : prises le 23/12/2026 (voir
      « Décisions d'EsyrisX sur l'étude » ci-dessous).

### Décisions d'EsyrisX sur l'étude (23/12/2026)

Réponses aux 9 questions de `docs/PMD-ETUDE.md` : (1) écrivain TypeScript depuis
l'arbre `mdast` de l'export HTML (option B1) ; garde-fou `pmd-parser` en Rust reporté ;
(2) aucune dépendance `pmd-rs` dans l'application, l'outil `pmd` (commit `d2d8b89`)
pour les tests et la CI seulement ; (3) Noto Serif (quatre faces) et Noto Sans Mono,
sous-ensembles préparés une fois et versionnés, plus larges que ceux de `pmd-rs`, pas
de découpe à l'export, seules les faces utilisées intégrées ; (4) formules et
diagrammes : source gardée en texte, perte annoncée ; (5) GIF, WebP, BMP, ICO, AVIF :
perte annoncée ; (6) notes : perte simple ; (7) section de style minimale obligatoire,
A4 ; (8) libellé « PMD 0.1 (brouillon) » / « PMD 0.1 (draft) » au menu (étape 3) et
avertissement dans les notes ; (9) validation en CI par `pmd check` et `pmd pdf`.

Découpage : étape 2 moteur (rien de visible) ; étape 3 intégration (menu, format Rust
`pmd`, chargement à la demande, textes, CHANGELOG) puis recette ; étape 4 sortie.

### Étape 2 : moteur d'export PMD

- [x] **P1** : polices dans `src/export/fonts/` : Noto Serif (régulier, italique, gras,
      gras italique) et Noto Sans Mono, version 2.015 « unhinted », adresses et SHA-256
      des originaux dans le README du dossier ; OFL 1.1 copiée, crédit dans
      `THIRD-PARTY-NOTICES.md`. Jeu de caractères `charset.txt` (336 : latin de base,
      Latin-1 sauf U+00AD, latin étendu A, espaces fines et insécables, tirets,
      guillemets, apostrophes, points de suspension, puce, euro, U+FFFD). Découpe par
      `scripts/subset-pmd-fonts.mjs` (subset-font 2.10.0, dépendance de développement
      épinglée), vérifiée (TrueType, non variable, jeu complet), empreintes dans
      `SHA256SUMS`, testées ; deux exécutions identiques. Tailles : 54 244, 59 004,
      54 332, 59 040 et 36 884 octets. Grec et cyrillique mesurés, non inclus (README).
- [x] **P2** : `src/export/pmd-writer.ts` (pur, services injectés) : `pmdLosses`,
      `producePmd` ; refus si un caractère n'a pas de glyphe ; nouvelles pertes
      `frontMatterDropped`, `unknownAnchor`, `imageFormat`, `math`, `diagram`,
      `codeColors`, `footnotes` (fr, en) ; `src/export/markdown.ts` (lecture commune,
      sortie de `render.ts`). Pas encore dans `formats.ts`.
- [x] **P3** : `tests/fixtures/pmd/` (16 fixtures, `demo`, `piege` ; `01-basics`
      refusée : émoji et chinois), comparaison octet pour octet, un test par ligne du
      tableau de l'étude, refus des caractères hors police, export sans modification du
      document ; `pmd check` et `pmd pdf` sur chaque référence (sautés sans `pmd`, sauf
      `PMD_REQUIRED=1`).
- [x] **P4** : job CI `pmd` (Linux, `pmd` compilé au commit épinglé, binaire en cache,
      `PMD_REQUIRED=1`) ; `ARCHITECTURE.md`, « Format PMD (0.3.0) » : révisions suivies
      (`aad68c6`, `d2d8b89`) et procédure de mise à jour.
- [x] **P5** : ROADMAP (partie 1 du site lancée) ; commandes de réparation des
      étiquettes une par ligne, valables dans Windows PowerShell 5.1.

Mesures (Linux) :

| Mesure              | Valeur                                                                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Faces (octets)      | 54 244 (régulier), 59 004 (italique), 54 332 (gras), 59 040 (gras italique), 36 884 (mono)                                                                           |
| `.pmd` de référence | 147 384 à 148 204 (régulier + gras), 197 837 à 198 435 (+ mono ou italique), 277 590 à 279 220 (trois ou quatre faces), `demo.pmd` 360 065 (cinq faces et une image) |
| Paquet initial      | 440 743 octets à l'étape 1, 442 461 maintenant : +1 718, uniquement les textes des pertes et du refus (fr, en) ; ni l'écrivain ni les polices                        |

### Limites connues de l'étape 2 (0.3.0)

- [ ] Paquet initial : +1 718 octets de textes (les deux dictionnaires sont au
      démarrage, phase 7) ; le code et les polices de l'export PMD n'y sont pas
      (`check-bundle`).
- [ ] Fichiers lourds : chaque face intégrée pèse 49 à 79 Ko en base64 ; un document
      d'une page avec un titre fait environ 147 Ko (pas de découpe à l'export,
      décision 3).
- [ ] Le trait d'union conditionnel (U+00AD), absent de Noto Sans Mono, fait refuser
      l'export ; grec, cyrillique et émojis aussi (refus avec la liste).
- [ ] Changement visible déjà fait : texte de la perte `relativeLink` (« sans destination
      dans le fichier exporté » au lieu de « dans un PDF ») dans la question des exports
      HTML et PDF ; à citer dans le CHANGELOG de l'étape 3.
- [ ] `THIRD-PARTY-NOTICES.md` annonce les polices « shipped with Celvrite » : vrai à
      partir de l'étape 3 (export PMD dans l'application).
- [x] ~~Le job CI `pmd` n'a pas encore tourné~~ : réussi (run 51394494086) ; la
      validation par `pmd` ne tourne que sous Linux.

### Étape 2 bis : deux fichiers PMD invalides trouvés par la revue

Revue de l'étape 2 : polices reproduites depuis les archives Noto, 18 références
validées par le `pmd` de la supervision, `pnpm check` réussi avec `PMD_REQUIRED=1` ;
sur 26 documents piégés de la supervision, deux donnaient un fichier invalide.

- [x] **Q1 (P1)** : identifiants accentués (`{#été-à-lécole}`, refusé par `pmd` :
      `unknown-id`). L'outil n'accepte dans un identifiant que `[A-Za-z0-9_:-]`
      (`pmd-parser/src/attrs.rs`, `is_name`) ; la spécification ne le dit pas (question
      au projet PMD, `docs/PMD-ETUDE.md`, 6 bis). Identifiants écrits en ASCII
      (`asciiId`), repli `section-<rang>` ou `section-<id>`, doublons `-1`, `-2` ; liens
      reliés par l'identifiant à la GitHub puis réécrits. Tests d'abord ; cas ajoutés au
      document piégé, `piege.pmd` regénéré.
- [x] **Q2 (P2)** : imbrication de plus de 32 niveaux (`too-deep`) : export refusé avant
      toute écriture (`reason: "tooDeep"`), message `pmdTooDeep` (fr, en). Profondeur
      comptée comme `pmd` (`block.rs`, `hold` : citations, éléments de liste,
      directives) ; 32 accepté et validé par `pmd`, 33 refusé. Tests d'abord.

### Limites connues de l'étape 2 bis (0.3.0)

- [ ] Paquet initial : 442 810 octets (+349 depuis l'étape 2, texte du refus
      `pmdTooDeep` en deux langues) ; toujours ni l'écrivain ni les polices.
- [ ] L'imbrication des éléments en ligne (emphase, liens) est aussi bornée à 32 par
      `pmd`, sans erreur : au-delà, ses marques restent du texte (non traité, aucun
      fichier invalide).
- [ ] Un identifiant ASCII peut différer de celui de l'écran (accents retirés) : seuls
      les liens du document sont réécrits ; un lien venant d'ailleurs vers
      `fichier.pmd#été` ne trouverait pas le titre.

### Étape 3 : l'export PMD dans l'application

Revue de l'étape 2 bis acceptée (`a19e76f`, CI run 51433467681) : documents piégés de
la supervision relancés, tous valides (`pmd check`, `pmd pdf`), 32 niveaux acceptés,
33 refusés. Le moteur est validé ; cette étape le branche.

- [x] **R1** : `ExportFormat::Pmd` (`export.rs`) : extension `pmd`, écriture par
      `write_atomic`, octets tels que reçus ; forme du contenu vérifiée avant le
      dialogue et avant l'écriture (`%PMD-0.1\n` au début, `%PMD:end\n` à la fin),
      sinon `InvalidExportContent` (`invalidExportContent` côté TS, message fr / en),
      rien n'est écrit. Tests Rust et TS.
- [x] **R2** : `src/export/pmd.ts` inscrit dans `formats.ts` (écrivain et polices par
      `import()`) ; menu « Exporter en PMD 0.1 (brouillon)… » / « Export as PMD 0.1
      (draft)… » après HTML et PDF ; filtre « PMD 0.1 (brouillon) » / « PMD 0.1
      (draft) » ; refus (glyphes : 5 caractères au plus, `U+XXXX`, « et N autres » ;
      plus de 32 niveaux) affichés avant tout dialogue (`ExportOutput` `refused`) ;
      indicateur « Préparation de l'export… », bouton du menu désactivé
      (`aria-busy`), un seul export à la fois. Tests : document, état « modifié » et
      mode inchangés (vrais éditeurs), ordre pertes → dialogue → écriture, refus,
      erreur d'écriture, attente.
- [x] **R3** : CHANGELOG (entrée 0.3.0 « non publiée »), README (export PMD, format en
      brouillon, lien), ARCHITECTURE, ROADMAP ; test des notes de version adapté à une
      entrée « non publiée » sans notes (étape 4).

Paquet initial (`check-bundle`, octets non compressés) : 443 163 avant R2 (après R1),
443 841 après R2, soit +678 : textes du menu, du dialogue et du filtre (fr et en),
ligne de `formats.ts`, indicateur d'attente ; ni l'écrivain (15 Ko à part) ni les
polices (48 à 77 Ko chacune, à part).

### Limites connues de l'étape 3 (0.3.0)

- [x] Recette Windows de l'export PMD : faite par EsyrisX le 24/12/2026 (cas 30.1 à
      30.16) ; les trois fichiers produits sous Windows validés par la supervision
      avec `pmd` (`check` et `pdf`) ; `demo.pmd` identique octet pour octet à la
      référence des tests, au nom de l'application près.
- [ ] Rust ne vérifie que la forme du fichier (première et dernière lignes) ; la
      validité complète est garantie par les tests et la CI (`pmd check`, `pmd pdf`),
      pas à l'exécution (garde-fou `pmd-parser` reporté, décision 1).
- [ ] Paquet initial : +678 octets (textes et branchement du menu).
- [ ] Pendant la question des pertes et le dialogue, le bouton « Exporter » reste
      désactivé (un seul export à la fois) ; l'indicateur de la barre d'état ne
      s'affiche que pendant la préparation.
- [x] Notes de version de la 0.3.0 et avertissement « brouillon » : étape 4.

### Étape 4 : préparation de la sortie

Revue de l'étape 3 (`679f8a3`) acceptée : CI réussie (run 51451789071), essai à blanc
de `release.yml` complet (run 51451580848, 7 installateurs, sommes correctes). Commits
de la supervision : `74923e8` (recette 30.x), `3cf5c88` (taille attendue au cas 30.3,
environ 147 Ko : deux faces de police) ; branche `version/0.3.0` créée à `3cf5c88`.

- [x] **S1** : version **0.3.0** dans `package.json`, `src-tauri/Cargo.toml`,
      `src-tauri/Cargo.lock` et `src-tauri/tauri.conf.json` ; verrou vérifié par
      `cargo metadata --locked` ; `check-release-version.mjs` accepte `v0.3.0` et le
      lancement manuel, refuse `v0.2.0`.
- [x] **S2** : entrée « 0.3.0 (non publiée) » relue face à la recette ; ajoutés :
      identifiants ASCII et liens internes réécrits, taille des fichiers (environ
      75 Ko par face), contrôle de l'identité des étiquettes. README : taille typique,
      flèches parmi les caractères refusés, `.pmd` pas encore ouverts par Celvrite.
- [x] **S3** : `.github/whats-new/0.3.0.md` (export PMD, brouillon, pertes, refus,
      taille, limites, phrase pour qui utilise encore Velin avec le lien vers les
      notes de la 0.2.0) ; section « Upgrading » générique du modèle conservée ;
      notes générées sans marqueur ; test des notes de la 0.3.0.
- [x] **S4** : ROADMAP (0.3.0 terminée, 0.4.0, site), HANDOVER.

Ordre des commits : S2, S1, S3, S4. Le commit S1 seul fait échouer
`tests/release-notes.test.ts` (la version 0.3.0 exige ses notes, ajoutées par S3) ;
dans l'autre ordre, S3 seul échouerait de même (notes d'une version que le dépôt n'a
pas). Les contrôles passent à partir de S3.

### Limites connues de l'étape 4 (0.3.0)

- [ ] Étape 4 dans la CI : non exécutée.
- [ ] Les liens des notes en `/blob/v0.3.0/` ne marchent qu'une fois l'étiquette
      posée.
- [ ] « One of the first editors to write this format » (notes) : affirmation reprise
      de la demande, plausible (le format a été présenté dans la presse spécialisée
      mi-décembre 2026) mais sans liste des éditeurs qui l'écrivent pour la prouver.

### Sortie de la 0.3.0

- [x] Étiquette annotée `v0.3.0` posée par EsyrisX (identité EsyrisX).
- [x] Recette sur les installateurs du brouillon de release : faite par EsyrisX le
      24/12/2026 (cas 31.1 à 31.10, `d6a3c6b`).
- [x] Publication le 24/12/2026 ; `main` = `d6a3c6b`.
- [x] Date de la 0.3.0 dans le CHANGELOG : posée à l'étape 2 de la 0.4.0 (C6), avec un
      test qui empêche l'oubli de se reproduire.

## 0.4.0 : modifier les fichiers PMD

Décidée par EsyrisX le 24/12/2026. Méthode : **étude d'abord**, sur le modèle de
`docs/PMD-ETUDE.md`, puis décisions d'EsyrisX, puis construction.

Orientation (à confirmer par l'étude) :

- [ ] Ouvrir un `.pmd` et ne permettre de modifier **que le corps**, en **mode brut**
      au départ.
- [ ] Métadonnées, styles, polices, images, commentaires et directives gardés
      **intacts, octet pour octet**.
- [ ] À l'enregistrement, seul le corps est réécrit, et le fichier est vérifié avant
      l'écriture (écriture atomique, comme tout fichier).
- [ ] Lecture fiable, probablement par `pmd-parser` en Rust (le garde-fou C3 de
      l'étude, reporté à la 0.3.0 par la décision 1), avec des tests d'aller-retour
      octet pour octet.
- [ ] À étudier : que faire d'un `.pmd` invalide (refus ou lecture seule).

Ensuite, si l'étude le permet : le mode formaté pour les PMD qui ne contiennent que du
Markdown classique, puis plus tard la syntaxe propre au PMD dans le mode formaté.

### Décisions d'EsyrisX (24/12/2026)

Réponses aux questions de la section 10 de `docs/PMD-EDITION-ETUDE.md`, plus une
décision nouvelle (12) :

1. `pmd-parser` en dépendance git épinglée à `d2d8b89`, le commit de l'outil de la CI.
   Une mise à jour change les deux ensemble.
2. Découpe D3 : D1 pour couper, `pmd-parser` pour vérifier.
3. Section `layout` : **réenregistrée** avec `pmd-layout` quand le corps change. Si le
   réenregistrement échoue, l'enregistrement en PMD est refusé, sans rien perdre.
4. Fichiers avec `comments` ou `signature` : **lecture seule** en 0.4.0 (aperçu et
   mode brut visibles), avec « Enregistrer sous » en `.md` possible.
5. Caractères absents des polices : vérification **exacte** par `pmd-layout` (G3), qui
   remplace l'union des `cmap` (G1).
6. Fichier découpable mais non valide : ouvert avec un bandeau d'erreurs ;
   enregistrement en PMD seulement une fois le fichier valide. Enveloppe illisible,
   autre version ou fichier non UTF-8 : refus.
7. Ligne `%PMD:` tapée dans le corps : refus, avec le numéro de ligne du corps et la
   correction (`\%PMD:`).
8. « Enregistrer sous… » en `.pmd` (même enveloppe) et en `.md` (corps seul, pertes
   annoncées).
9. Dans un PMD ouvert : insertion et dépôt d'images désactivés, export PMD désactivé,
   exports HTML et PDF permis (images `asset:` en pertes), `title` des métadonnées
   jamais modifié.
10. Association `.pmd` dans les installateurs, avec un refus clair d'un `.pmd` qui
    n'est pas du PMD.
11. Mode formaté Milkdown pour les PMD : plus tard (0.5.0 au plus tôt), avec le
    critère de la section 7 de l'étude.
12. **Aperçu fidèle dans la 0.4.0** : pour un `.pmd`, Ctrl+E bascule entre le mode brut
    (modification du corps) et un **aperçu en lecture seule, page par page**, rendu par
    `pmd-layout` en SVG (identique à `pmd svg` et `pmd pdf`). Un `.pmd` ouvert par
    double-clic s'ouvre **en aperçu** ; Celvrite sert aussi de simple visionneuse PMD.
    Liens et champs de formulaire non cliquables au départ. Coût accepté : environ
    1,5 Mo.

Découpage (remplace celui de la section 9 de l'étude) :

| Étape | Contenu                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------ |
| 1     | étude (fait)                                                                                     |
| 2     | cœur en Rust : dépendances, `pmd_file.rs`, sécurité de l'aperçu, fichiers de référence, CI       |
| 3     | ouvrir et voir : aperçu, mode brut en lecture seule, association, récents, dépôt, bandeau, badge |
| 4     | modifier et enregistrer                                                                          |
| 5     | exports, commandes désactivées, documents, préparation de la sortie                              |

### Étape 1 : étude, sans code

Feu vert d'EsyrisX le 24/12/2026 (étude seulement), branche `feature/pmd-edit` créée
par la supervision à `d6a3c6b`.

- [x] **T1** : [`docs/PMD-EDITION-ETUDE.md`](docs/PMD-EDITION-ETUDE.md) : anatomie d'un
      `.pmd`, découpe, fidélité, ce qu'une modification du corps peut casser,
      fichiers invalides, intégration, mode formaté plus tard, tests, découpage en
      cinq étapes, 11 questions avec recommandations.

Constats principaux (essais avec `pmd` `d2d8b89`, hors du dépôt) :

- la découpe de l'enveloppe suffit pour isoler le corps sans toucher au reste :
  prototype jetable sur 54 fichiers, aller-retour identique et tête et queue
  intactes après modification pour tous ; `pmd-parser` sert à vérifier ;
- trois sections ne supportent pas une modification du corps : `layout`
  (`stale-layout` ; la spécification impose de la réenregistrer ou de la retirer),
  `comments` (numéros de ligne du corps : erreur, ou **glissement silencieux** vers un
  autre bloc), `signature` (devient fausse) ;
- une ligne `%PMD:` tapée dans le corps casse l'enveloppe, parfois sans erreur
  (`%PMD:style` dans un fichier sans style) : l'invariant « même tête, même queue »
  le détecte ;
- un caractère absent des polices du fichier passe `pmd check` et n'est refusé qu'à la
  mise en page (`missing-glyph`) ; `pmd-layout` coûterait +1,47 Mo.

### Limites connues de l'étape 1 (0.4.0)

- [x] Décisions d'EsyrisX : reçues le 24/12/2026 (ci-dessus).
- [ ] `pmd-rs` a 22 commits de plus que `d2d8b89` (dont `pmd-parser`) : non relus.
- [x] Poids de `pmd-parser` et de `pmd-layout` dans Celvrite : mesuré à l'étape 2
      (+1 479 808 octets).

### Étape 2 : le cœur en Rust

Revue de l'étape 1 acceptée (`a8259c6`, CI réussie, run 51549909263) ; la supervision a
refait la découpe sur 23 fichiers et confirmé les cas 4.1, 4.8 et 4.14. Rien de visible
dans l'application à cette étape.

- [x] **C1** : `pmd-parser` et `pmd-layout` en dépendances git épinglées à `d2d8b89`
      (10 crates ajoutées au verrou, toutes MIT, Apache-2.0 ou Zlib) ;
      `THIRD-PARTY-NOTICES.md` (licence de `pmd-rs` lue à la racine de son dépôt,
      données HTML en CC BY 4.0 et Unicode en Unicode License v3) ; construction avec
      `--locked`.
- [x] **C2** : `src-tauri/src/pmd_file.rs`, logique pure : découpe D1, assemblage,
      invariant d'enveloppe, lignes du fichier et du corps ; classement à l'ouverture
      (refus, lecture seule, erreurs, valide) ; vérification avant l'écriture et
      réenregistrement de `layout` ; aperçu SVG comme `pmd svg`.
- [x] **C3** : sécurité de l'aperçu (ARCHITECTURE.md) : `pmd-layout` recopie les SVG
      tels quels en `data:` ; affichage en `<img>` seulement, CSP inchangée ; vérifié
      dans Chrome 158 avec un témoin ; test du balisage.
- [x] **C4** : `tests/fixtures/pmd-edit/` (spécification, `pmd compile`, `pmd record`,
      pièges, SVG piégés ; `scripts/pmd-edit-fixtures.mjs`) ; tests Rust (aller-retour,
      classement, corps modifié, cas 4.1 à 4.19, test aléatoire, aperçu identique à
      `pmd svg` sur 36 fichiers).
- [x] **C5** : CI : tests de `pmd_file.rs` sur les trois systèmes, comparaison avec
      `pmd` dans le job `pmd` (`PMD_REQUIRED=1`), `--locked` dans `ci.yml` et
      `release.yml`.
- [x] **C6** : CHANGELOG (0.3.0 datée du 24/12/2026, « Celvrite » dans
      l'introduction, entrée 0.4.0 ouverte, test de la dernière version publiée),
      ROADMAP, ARCHITECTURE, section « Décisions » de l'étude.

Mesures (Linux, release) :

- binaire : 6 527 712 octets avant, 8 007 520 avec le code PMD appelé (+1 479 808,
  +22,7 %) ; sans appel (état de cette étape, rien n'est branché), le LTO retire tout ;
- compilation des 10 crates ajoutées : 52 s cumulées en local (2 cœurs) ; temps réel
  ajouté en CI : à lire sur le prochain run ;
- aperçu : `demo.pmd` (3 pages) en 6 ms ; document de 103 pages en 145 ms, 20 Mo de
  SVG ; mémoire maximale 52,4 Mio (13,8 Mio pour un test témoin).

### Limites connues de l'étape 2 (0.4.0)

- [ ] Rien n'est branché : `pmd_file.rs` n'est appelé que par les tests (étape 3).
- [ ] **Fichier sans police** (`minimal.pmd` de la spécification) : valide pour
      `pmd check`, mais sans mise en page (`no-font`). Avec la décision 5, il s'ouvre
      avec cette erreur, sans aperçu, et ne s'enregistre pas en PMD.
- [ ] Une page SVG fait environ 190 Ko (glyphes en tracés, répétés sur chaque page) :
      l'étape 3 devra envoyer les pages une par une, pas un document entier.
- [ ] Sécurité de l'aperçu vérifiée dans Chrome seulement (WebView2) ; WebKitGTK et
      WKWebView suivent la même règle, non vérifiée ici.
- [ ] `release.yml` avec `--locked` : non essayé à blanc.

### Étape 3 : ouvrir et voir les fichiers PMD

Revue de l'étape 2 acceptée (`70e3b90`, CI réussie, run 51565215123). Découpage
retenu : étape 3 ouvrir et voir ; étape 4 modifier et enregistrer ; étape 5 exports,
commandes désactivées restantes, documents, préparation de la sortie.

- [x] **V1** (Rust) : sorte de document dans `registry.rs` (`PmdDoc` : tête et queue
      gardées côté Rust, le front ne reçoit que le corps ; état valide, ouvrable avec
      erreurs, lecture seule) ; ouverture par le dialogue (filtres Documents,
      Markdown, PMD), l'argument de lancement, l'instance unique, les récents (sorte
      mémorisée) et le glisser-déposer ; garde de taille sur le corps, avant la mise
      en page ; refus `pmdNotPmd`, `pmdUnsupportedVersion`, `pmdUnreadable` (et
      `invalidEncoding` pour le non UTF-8), refus d'écriture `pmdNotSavable`, page
      absente `pmdPageMissing`, testés en Rust et en TS ; commandes `pmd_preview` et
      `pmd_page` (mise en page une fois par version du corps) ; SVG imbriqués
      réécrits par liste blanche (`pmd_svg.rs`, `roxmltree`) ; association `.pmd`.
- [x] **V2** (interface) : aperçu en `<img>` `blob:`, chargé page par page au
      défilement, numéro et texte alternatif « Page 3 sur 12 », zoom, pages blanches
      en thème sombre, phrase sur les liens non cliquables ; CSP inchangée (test) ;
      `Ctrl+E` et le bouton de mode : aperçu ↔ mode brut en lecture seule ; Milkdown
      jamais chargé pour un PMD ; badge PMD (onglet, récents, barre d'état) ; bandeau
      (erreurs avec leur ligne du corps, trois au plus puis « et N autres » ; raisons
      de lecture seule) ; commandes sans objet désactivées avec leur raison
      (enregistrer, enregistrer sous, mise en forme, export PMD, images déposées,
      sauvegarde automatique) ; tous les textes en français et en anglais.
- [x] **V3** : CHANGELOG, ROADMAP, ARCHITECTURE.
- [x] Sécurité des données : test d'empreinte (SHA-256 du fichier) avant et après
      ouverture, aperçu de toutes les pages, rechargement, enregistrement refusé et
      fermeture (`commands::pmd_tests`) ; côté interface, aucune écriture pour
      enregistrer, enregistrer sous ou fermer (`tests/pmd-open-dom.test.ts`).

Mesures :

- paquet initial (`check-bundle`, octets exacts du fichier `index-*.js`) : 443 841
  avant l'étape, 454 383 après (+10 542, +2,4 %). Détail : textes français et
  anglais environ 5 Ko (ils doivent rester dans `fr.ts` et `en.ts`), `main.ts`
  environ 1,5 Ko, le reste réparti en petits ajouts (mode, fichier, IPC, session,
  onglets). L'aperçu lui-même est à part (3 Ko), chargé au premier `.pmd`. C'est
  plus que les « quelques Ko » demandés : à arbitrer par EsyrisX (voir le bilan).
- `roxmltree` : +67 Ko sur le binaire (mesuré sur une sonde). `resvg`, essayé pour
  convertir les SVG en PNG : +1,2 Mo, environ 44 crates, sans rendu du texte sans
  fonctions supplémentaires ; écarté.

### Limites connues de l'étape 3 (0.4.0)

- [ ] La modification du corps et l'enregistrement arrivent à l'étape 4 ; « Enregistrer
      sous » en `.md` aussi.
- [ ] Dans l'aperçu, le texte ne peut pas être sélectionné ni copié (les pages sont des
      images) ; le mode brut permet de lire et de copier le corps.
- [ ] Liens et champs de l'aperçu non cliquables (décision de principe de C3).
- [ ] Une page dont un SVG imbriqué contient des éléments hors liste blanche peut
      différer de `pmd svg` (éléments retirés ; un SVG illisible devient une image
      vide). Les pages sans SVG imbriqué sont identiques.
- [ ] **Fichier sans police** (`minimal.pmd`) : s'ouvre en mode brut avec l'erreur
      `no-font` et sans aperçu ; question ouverte pour EsyrisX (étape 2).
- [ ] Sécurité de l'aperçu vérifiée dans Chrome seulement (étape 2) ; sur WebKitGTK et
      WKWebView, la réécriture côté Rust retire maintenant le contenu actif avant
      l'affichage, ce qui ne dépend plus du navigateur.
- [ ] Recette Windows à faire : double-clic sur un `.pmd`, aperçu, zoom, thème sombre,
      lecteur d'écran.

### Étape 4 : modifier et enregistrer les fichiers PMD

Revue de l'étape 3 acceptée (`2f5beba`), recette 40.1 à 40.18 ajoutée par la
supervision (`f112dfb`, CI réussie, run 51574446603). L'essai à blanc de la
publication (run 51574289919) a trouvé `hypotf@GLIBC_2.35` dans les `.deb` et `.rpm` ;
décision d'EsyrisX : garder glibc 2.34.

- [x] **G1** : `hypotf` en Rust pur (`src-tauri/src/glibc_compat.rs`), cible de
      `-Wl,--wrap=hypotf` (`build.rs`, Linux glibc seulement) ; identique bit pour bit
      à la libm (cas limites, 200 000 couples aléatoires), preuve par `errno` que
      `f32::hypot` passe par elle ; aperçu toujours identique à `pmd svg`. Binaire
      release local : plus aucun `GLIBC` au-delà de 2.34 qui ne soit pas WEAK.
- [x] **E1** : `save_pmd` (vérification complète, écriture atomique, « enregistré »
      après la réussite seulement) ; mode brut modifiable sauf `comments` et
      `signature` ; refus avec la ligne du corps, une phrase par code (repli
      générique) et la correction pour `raw-html`, `relative-link` et `%PMD:` ;
      sortie de secours en `.md` ; aperçu du corps modifié ; mêmes octets sans
      modification.
- [x] **E2** : « Enregistrer sous » en `.pmd` (même tête, même queue) ou en `.md`
      (corps seul, pertes annoncées avant l'écriture, document devenu Markdown).
- [x] **E3** : sauvegarde automatique vérifiée (refus : arrêtée jusqu'à la prochaine
      modification, barre d'état, aucune fenêtre) ; récupération (fichier inchangé :
      PMD ; sinon document sans titre) ; « Garder ma version » avec la tête et la
      queue actuelles du disque, refus s'il ne se découpe pas.
- [x] **E4** : job `pmd` de la CI : fichiers écrits passés à `pmd check` et `pmd pdf`
      (`commands::pmd_save_tests`) ; règles 1, 2, 4 et 5 testées pour un PMD ; test
      aléatoire des corps (tête et queue inchangées, sauf `layout`).
- [x] **E5** : CHANGELOG, ROADMAP, ARCHITECTURE (glibc, flux d'enregistrement),
      HANDOVER.

Mesures :

- paquet initial : 454 383 octets à la fin de l'étape 3 ; 465 056 avec l'étape 4
  avant réduction (au-delà de 450 Ko) ; 459 901 après : code des refus et
  d'« Enregistrer sous » chargé à la demande (`src/pmd/save-as.ts`, 1 Ko), phrases
  par code limitées aux erreurs qu'une modification du corps peut causer (16 codes,
  les autres gardent le message de l'outil), textes resserrés. **Marge : 899 octets
  sous 450 Ko.**
- binaire Linux release (Ubuntu 24.04) : 8 099 568 octets avant G1, 8 173 560 à la
  fin de l'étape ; `objdump -T` : plus haute version GLIBC non WEAK 2.34, aucun
  `hypot` dans la table dynamique (seuls `pidfd_spawnp` et `pidfd_getpid`, WEAK,
  en 2.39, ignorés par `check-glibc.sh` comme avant).

### Limites connues de l'étape 4 (0.4.0)

- [x] **Paquet initial à 899 octets de la limite de 450 Ko** : réglé à l'étape 5
      (X4, décision 14 : dictionnaires à la demande ; environ 406 Ko).
- [ ] Phrases par code : 16 codes de l'outil (ceux d'une modification du corps) ; les
      autres affichent le code et le message anglais de l'outil (repli générique).
- [ ] Un refus de la sauvegarde automatique est levé à toute modification du document
      (aussi une frappe qui ne corrige pas l'erreur : nouvel essai 5 s plus tard).
- [ ] Format d'« Enregistrer sous » choisi d'après l'extension tapée (le dialogue
      natif ne dit pas quel filtre est choisi) : sans extension, `.pmd` est ajouté.
      Étape 5 (X5) : seuls `.md` et `.markdown` donnent du Markdown, tout autre nom
      reste PMD ; un nom complété déjà pris est refusé.
- [ ] Recette Windows à faire : enregistrer, refus et message, Enregistrer sous en
      `.pmd` et `.md`, sauvegarde automatique, récupération, « Garder ma version ».
- [ ] G1 : vérifié sur un binaire construit sous Ubuntu 24.04 (glibc 2.39) ; le
      contrôle de vérité reste `check-glibc.sh` dans un essai à blanc de
      `release.yml` (Ubuntu 22.04).

### Étape 5 : exports, dernières corrections, documents, préparation de la sortie

Validée par EsyrisX le 28/12/2026. Étape 4 et F1 acceptées ; recette Windows 41.1 à
41.19 faite par EsyrisX le 28/12/2026 (41.11 refait après F1). Décisions du
28/12/2026 : **D13** (export PDF d'un PMD = PDF fidèle de `pmd-layout`, identique à
`pmd pdf`) et **D14** (seul le dictionnaire de la langue active au démarrage, limite
de 450 Ko inchangée).

#### X3 : commandes d'un PMD ouvert

| Commande                                        | État pour un PMD                                             | Raison (infobulle ou message)                 |
| ----------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------- |
| Ouvrir, Récents, dépôt d'un `.pmd`, double-clic | actif                                                        | —                                             |
| Enregistrer (Ctrl+S)                            | actif ; désactivé en lecture seule (commentaires, signature) | `pmd.saveReadOnly` (décision 4)               |
| Enregistrer sous                                | actif (PMD ou Markdown)                                      | —                                             |
| Sauvegarde automatique                          | active (même vérification que Ctrl+S)                        | refus : barre d'état (`pmd.autoSaveRefused`)  |
| Bouton de mode, Ctrl+E                          | aperçu ↔ mode brut ; jamais le mode formaté                  | décision 11 (0.5.0)                           |
| Barre de mise en forme, Ctrl+B / I / K          | active en mode brut ; désactivée en aperçu                   | `format.unavailable.pmdPreview` (X3)          |
| Barre de mise en forme (lecture seule)          | désactivée                                                   | `format.unavailable.readOnlyPmd` (décision 4) |
| Lignes et colonnes de tableau, menu formaté     | désactivées (propres au mode formaté)                        | `format.unavailable.richOnlyPmd` (X3)         |
| Insérer une image                               | désactivée                                                   | `format.unavailable.imageInPmd` (décision 9)  |
| Déposer une image                               | refusé, rien n'est inséré                                    | message `pmd.noImages` (décision 9)           |
| Rechercher, Remplacer (Ctrl+F, Ctrl+H)          | actifs ; depuis l'aperçu, passent d'abord en mode brut (X3)  | —                                             |
| Exporter en HTML                                | actif : corps seul, pertes PMD annoncées (X2)                | —                                             |
| Exporter en PDF                                 | actif : PDF fidèle (X1, décision 13)                         | —                                             |
| Exporter en PMD                                 | désactivé                                                    | `pmd.exportDisabled` (décision 9)             |
| Zoom, mode concentration, onglets, thème        | actifs                                                       | —                                             |
| Titre du document (métadonnées)                 | jamais modifié                                               | décision 9                                    |

Corrections trouvées en faisant cette liste (X3) : en aperçu, la barre de mise en
forme, ses raccourcis et Rechercher / Remplacer agissaient sur le corps masqué, sans
que l'utilisateur voie ce qui changeait ; les commandes propres au mode formaté
disaient « Disponible en mode formaté » pour un PMD, qui n'en a pas. Chaque raison
existe en français et en anglais (test).

#### Tâches de l'étape 5

- [x] **X1** Export PDF fidèle d'un PMD ouvert (décision 13) : commande Rust
      `export_pmd_pdf`, corps actuel, même vérification que `save_pmd`, écriture
      atomique ; document, référence, état « modifié » et récents inchangés. Permis en
      lecture seule. Section `layout` à jour : utilisée ; périmée : recalculée en
      mémoire, jamais écrite. Identique octet pour octet à `pmd pdf` pour les 5
      exemples de la spécification, `demo.pmd`, `form-record.pmd` et un corps modifié
      (CI : test obligatoire). Refus d'un glyphe absent : rien d'écrit.
- [x] **X2** Export HTML d'un PMD : pertes propres au PMD dans la même question,
      titre = `title` des métadonnées ; export PMD toujours désactivé.
- [x] **X3** Liste des commandes d'un PMD ouvert (tableau ci-dessus) ; trois
      corrections (barre et recherche en aperçu, raison des commandes du mode
      formaté).
- [x] **X4** Dictionnaire actif seul au démarrage (décision 14), repli sur l'anglais
      journalisé, contrôle `check-bundle`. Paquet initial : 460 397 → 415 140 octets
      (mesuré avant les textes de X1 et X2).
- [x] **X5** Extension ajoutée après le dialogue : jamais de remplacement sans
      question (refus `appendedNameExists`) ; format d'« Enregistrer sous » d'un PMD
      par extension ; `homepage` retiré de `Cargo.toml`.
- [x] **X6** Version 0.4.0 (`package.json`, `Cargo.toml`, `Cargo.lock`,
      `tauri.conf.json`), CHANGELOG, README, notes proposées
      (`.github/whats-new/0.4.0.md`, copie assemblée dans
      `docs/NOTES-VERSION-0.4.0.md`), documents de suivi.

#### Limites connues de l'étape 5 (0.4.0)

- [ ] Recette Windows à faire : export PDF (modifié, non enregistré, lecture seule,
      refus), export HTML et sa question, barre et recherche en aperçu, refus d'un nom
      complété déjà pris, « Enregistrer sous » `rapport.v2`, langue au démarrage.
- [ ] Export PDF fidèle : le PDF est produit en mémoire avant le dialogue (un document
      long prend le temps de sa mise en page, sans indicateur propre).
- [ ] Export HTML d'un PMD : le corps seul, avec le rendu Markdown de Celvrite (pas la
      mise en page PMD) ; images `asset:`, directives, champs, attributs et style
      perdus (annoncés).
- [ ] Nom complété déjà pris : refus clair plutôt qu'une question (pas de second
      dialogue) ; taper le nom complet passe par la confirmation du dialogue.
- [ ] Les notes de version sont une proposition : la section « What's new » est dans
      `.github/whats-new/0.4.0.md` (obligatoire pour `release.yml` et ses tests dès
      que la version du dépôt est 0.4.0) ; `docs/NOTES-VERSION-0.4.0.md` en est la
      copie assemblée, pour relecture, vérifiée par un test.

#### Ce qui reste pour la 0.5.0

- [ ] Mode formaté (Milkdown) pour les PMD qui ne contiennent que du Markdown
      classique (décision 11), puis la syntaxe propre au PMD.
- [ ] Insertion et dépôt d'images dans un PMD (décision 9), export en PMD d'un PMD
      ouvert.
- [ ] Modifier un PMD commenté ou signé (aujourd'hui en lecture seule).
- [ ] Phrases propres pour les autres codes de refus de l'outil (16 aujourd'hui).

## 0.4.1 : maintenance

Validée par EsyrisX le 28/12/2026, une seule étape. Base : `version/0.4.1` à `dee9f9f`
(`v0.4.0` publiée le 28/12/2026, plus deux commits de documentation de la
supervision : README, association `.pmd` sous Windows et captures PMD ; CHANGELOG
0.4.0, « pas encore branché » retiré).

- [x] **M1** : « Enregistrer sous » d'un PMD en Markdown : directives et attributs ne
      sont plus annoncés comme perdus ; deux listes (perdus / gardés comme texte, sans
      effet), une liste vide n'apparaît pas, aucune question si les deux le sont.
      Tests d'abord (report.pmd, chaque combinaison, deux langues). Export HTML d'un
      PMD : déjà juste, inchangé.
- [x] **M2** : version 0.4.1, CHANGELOG « non publiée », notes
      (`.github/whats-new/0.4.1.md` et sa copie testée `docs/NOTES-VERSION-0.4.1.md`),
      ROADMAP, HANDOVER.

### Limites connues de la 0.4.1

- [ ] Recette Windows à faire : « Enregistrer sous » de `report.pmd` en `.md` (deux
      listes), d'un PMD sans directives ni attributs (une liste), d'un PMD sans perte
      (aucune question).
- [ ] La CI n'a pas tourné (pas de push par le développeur).

## 0.4.2 : maintenance

Validée par EsyrisX le 28/12/2026, une seule étape. Base : `version/0.4.2` à `d5e64ca`
(`v0.4.1` publiée le 28/12/2026, plus la correction des numéros de commit cités dans
les documents après la réécriture de l'historique).

- [x] **N1** : anonymat : chemins d'exemple `jo` remplacés par `user` (code, tests,
      HANDOVER) ; Alice, Bob (Mermaid) et Jane Doe (exemple de la spécification PMD,
      recopié octet pour octet) laissés, noms conventionnels.
- [x] **N2** : actions de `ci.yml` épinglées par empreinte (mêmes que `release.yml`) ;
      `scripts/check-pinned-actions.mjs` dans `pnpm check`, test qui introduit la faute.
- [x] **N3** : intitulés de la question des pertes d'un PMD écrits une seule fois.
- [x] **N4** : paquets Linux construits dans un conteneur `ubuntu:22.04` sur un
      exécuteur `ubuntu-24.04` (l'image `ubuntu-22.04` de GitHub est retirée le
      17/04/2027) ; mêmes limites (`.deb` et `.rpm` glibc 2.34, AppImage 2.35),
      `check-glibc.sh` inchangé ; raisons et risques dans `ARCHITECTURE.md`.
- [x] **N5** : version 0.4.2, CHANGELOG « non publiée », notes
      (`.github/whats-new/0.4.2.md` et sa copie testée `docs/NOTES-VERSION-0.4.2.md`),
      ROADMAP, HANDOVER.

### Limites connues de la 0.4.2

- [ ] **N4 non essayé** : aucun Docker utilisable ici ; à valider par un essai à
      blanc complet de `release.yml` (7 installateurs, `check-glibc.sh` sur le `.deb`,
      le `.rpm` et l'AppImage, `container` vide sous Windows et macOS).
- [ ] Image `ubuntu:22.04` désignée par son étiquette (correctifs de Jammy suivis ;
      glibc 2.35, dérive bloquée par `check-glibc.sh`). Ubuntu 22.04 reste maintenue
      jusqu'en avril 2027 (support standard), puis en ESM : à revoir alors.
- [ ] La CI n'a pas tourné (pas de push par le développeur) ; recette Linux des
      paquets construits en conteneur à faire.

## 0.5.0 : export PDF sur les trois systèmes

Objectif principal décidé par EsyrisX le 28/12/2026 : l'export PDF d'un document
Markdown sous Windows, Linux et macOS, sans boîte d'impression, par `pmd-layout`
(comme l'export PDF fidèle d'un PMD). Autres candidats, étudiés plus brièvement :
mode formaté pour les PMD, aperçu avec liens cliquables et texte sélectionnable,
images dans un PMD, polices grecques et cyrilliques. SignPath : plus tard, hors 0.5.0.
Branche `version/0.5.0` créée par la supervision à `9e0ff43` (`v0.4.2`).

### Étape 1 : étude, sans code

Validée par EsyrisX le 28/12/2026.

- [x] **E1** : [`docs/PDF-TROIS-SYSTEMES-ETUDE.md`](docs/PDF-TROIS-SYSTEMES-ETUDE.md) :
      chemin Markdown → PMD en mémoire → PDF, pertes mesurées sur les fixtures et la
      démo (tableau élément par élément face à l'impression actuelle), options
      (remplacer, garder, les deux), mise en page (`@page`, numéros de page essayés),
      `pmd-rs` récent (19 PDF sur 19 identiques), performance (68 pages en 53 à
      57 ms par `pmd-layout`), sécurité des données, découpage en quatre étapes,
      10 décisions avec recommandations, chapitre par autre candidat.

Constats principaux (essais montrés dans l'étude) :

- le chemin fonctionne déjà, morceau par morceau, sans dépendance nouvelle ;
- pertes par rapport à l'impression sous Windows : couleurs du code, formules,
  diagrammes, images GIF, WebP, BMP, ICO, AVIF, notes de bas de page en texte brut,
  documents à caractères hors polices refusés ;
- **trou de la 0.3.0** : une image SVG avec du texte (ou un dégradé) passe l'export
  PMD et `pmd check` sans perte annoncée, mais `pmd pdf` la refuse (décision 6).

### Limites connues de l'étape 1 (0.5.0)

- [ ] Décisions d'EsyrisX attendues (chapitre 7 de l'étude) avant l'étape 2.
- [ ] Impression actuelle mesurée avec Chrome 158 sans interface sous Linux (même
      moteur que WebView2), pas sous Windows ; diagrammes non dessinés sous jsdom.
- [ ] Temps de l'écrivain mesuré sous Node et jsdom, pas dans la WebView ; `long.pmd`
      de la recette 40 absent du dépôt : document long équivalent fabriqué (68 pages).

### Décisions d'EsyrisX (29/12/2026)

Selon les recommandations du chapitre 7 de l'étude :

- **D1** option C : « Exporter en PDF » = nouveau PDF par `pmd-layout` sur les trois
  systèmes ; sous Windows, l'impression reste sous « Imprimer… » ; elle disparaît
  sous Linux et macOS (étape 3).
- **D2** même question des pertes que l'export PMD, titre propre au PDF (étape 3).
- **D3** caractère hors des polices : refus clair, caractères cités, rien d'écrit ;
  sous Windows, le message propose « Imprimer… » (étape 3).
- **D4** A4, marges 25 mm, numéro « n / N » en bas au centre ; réglage A4 / Letter
  dans les Paramètres (moteur : étape 2 ; réglage : étape 3).
- **D5** notes écrites comme `pmd compile`, pour le PDF et l'export PMD.
- **D6** SVG non dessinés par `pmd-layout` : texte alternatif, perte annoncée
  (correction de la 0.3.0).
- **D7** formules et diagrammes en image : plus tard, étude à part.
- **D8** rester à `pmd-rs` `d2d8b89`.
- **D9, D10** polices grecques et cyrilliques dans les cinq faces, dans la 0.5.0 ;
  mode formaté pour les PMD, aperçu cliquable et images dans un PMD : plus tard.
- **D11** (complément du 29/12/2026) : noms de fichiers des installateurs stables,
  sans numéro de version, à partir de la 0.5.0
  (`releases/latest/download/<nom>`) ; prévu pour l'étape 4, intégré à l'étape 2
  (R1, R2) à la demande d'EsyrisX ; notes de version de la 0.5.0 à l'étape 4.

### Étape 2 : moteur du nouvel export PDF

Validée par EsyrisX le 29/12/2026. Pas d'interface (menus, question, réglage :
étape 3).

- [x] **P1** (D6) : `svgDrawable`, même parcours que `drawing.rs` ; SVG non dessiné
      remplacé par son texte alternatif (perte `svgNotDrawn`) ; test qui reproduit le
      défaut, 44 cas comparés à `pmd check` + `pmd pdf` (job `pmd`).
- [x] **P2** (D5) : notes de bas de page comme `pmd compile`, en fin de document ;
      références `07-footnotes.pmd`, `demo.pmd`, `piege.pmd` régénérées.
- [x] **P3** (D9, D10) : grec et cyrillique dans les cinq faces (713 caractères) ;
      tailles dans `src/export/fonts/README.md` ; 18 références et 8 fichiers de
      `pmd-edit` régénérés ; paquet initial inchangé.
- [x] **P4** (D4) : `PmdPage`, `PDF_PAGE.a4` / `PDF_PAGE.letter` (numéros n / N) ; page
      de l'export PMD inchangée ; validé par `pmd pdf` dans les deux formats.
- [x] **P5** : commande `export_markdown_pdf` (`markdown_pdf_entry`, `write_pdf`) ; PDF
      identique à `pmd pdf` pour 18 références × 3 pages ; refus d'un caractère
      manquant et d'un SVG non dessiné ; document long (66 pages A4 numérotées) en 56 à
      61 ms ; `tauriMarkdownPdfApi` dans `src/ipc/` (contrat), pas encore appelé.
- [x] **R1** (D11) : `release.yml` renomme les fichiers de Tauri en 7 noms stables
      dans le job `build` (`release-files.mjs stable`), refus d'un fichier manquant, en
      double ou inattendu (tests qui introduisent chaque faute) ; glibc, liste exacte,
      `SHA256SUMS.txt` et modèle de notes avec ces noms. Essai à blanc : supervision (R3).
- [x] **R2** (D11) : README (tableau, lien `releases/latest/download`, version dans
      « About Celvrite », vérification SHA-256) et `docs/RECETTE-WINDOWS.md` (cas 50.x).

### Limites connues de l'étape 2 (0.5.0)

- [x] Rien n'est branché dans l'interface (étape 3) : fait à l'étape 3.
- [ ] Les fichiers PMD exportés grossissent (environ 342 Ko au lieu de 147 Ko pour un
      document court avec un titre) ; binaire réel (interface intégrée) : +173 440
      octets pour les polices.
- [ ] `svgDrawable` suit `drawing.rs` de `d2d8b89` : à relire à toute mise à jour de
      `pmd-rs` (le test de comparaison avec l'outil le signalerait sur ses cas).
- [ ] Le `[` du début d'une note est écrit `\[1]` (règle de mdast-util-to-markdown),
      `pmd compile` écrit `[1]` : même rendu.
- [ ] Écriture de droite à gauche : `pmd-layout` répond `not-implemented` ; l'écrivain
      refuse ces caractères avant (absents des polices).

### Étape 3 : interface du nouvel export PDF

Étape 2 acceptée et poussée (`origin/version/0.5.0` = `23ba1fb` ; essai à blanc
52509690058 réussi, 7 noms stables vérifiés). Décisions D1 à D4 appliquées.

- [x] **I1** (D1) : « Exporter en PDF… » = nouveau PDF (`src/export/pdf.ts`) sur les
      trois systèmes ; « Imprimer… » (`src/export/print.ts`, ancienne impression) sous
      Windows seulement (`src/platform.ts`, identification de la WebView) ; aucun
      raccourci d'impression ; refusé pour un PMD ouvert. Commande Rust
      `check_markdown_pdf` (mise en page vérifiée sans dialogue ni écriture).
- [x] **I2** (D2) : refus, puis question des pertes (liste de l'export PMD, titre
      propre au PDF), puis « Exporter sous », puis écriture ; « Annuler » à chaque
      étape n'écrit rien ; document, « modifié », historique et récents intacts dans
      les deux modes.
- [x] **I3** (D4) : réglage « Page du PDF » (A4 par défaut, Letter), enregistré,
      relu à chaque export, deux langues.
- [x] **I4** (D3) : refus clairs (caractères cités, « et N autres » ; droite à gauche
      sans parler de police ; imbrication ; mise en page) ; sous Windows, la question
      propose « Imprimer… », qui ouvre l'impression actuelle.
- [x] **I5** : le PDF fidèle d'un PMD ouvert (`export_pmd_pdf`) ne change pas.
- [x] **I6** : textes en français et en anglais ; paquet initial 416 824 → 417 821
      octets (+997 : plateforme, libellés, réglage) ; `pdf.ts` et `print.ts` à part
      (1 Ko chacun, `MUST_BE_LAZY`).

### Limites connues de l'étape 3 (0.5.0)

- [ ] Système lu dans l'identification de la WebView : un texte inconnu donne Linux
      (« Imprimer… » non proposé). Seuls les menus en dépendent.
- [ ] La mise en page est faite deux fois (vérification, puis écriture) : environ
      60 ms de plus pour 66 pages. Le PDF n'est pas gardé en mémoire entre les deux.
- [x] Recette Windows de l'étape 3 : cas 51.1 à 51.14 écrits par la supervision
      (`690ab3f`) et faits par EsyrisX le 29/12/2026, tout OK.
- [ ] Formules, diagrammes et couleurs du code : en texte dans le PDF (D7 : images
      plus tard). Notes de bas de page en fin de document.

### Étape 4 : version, documents et préparation de la sortie

Étape 3 acceptée et poussée ; base `690ab3f` (recette 51 comprise).

- [x] **V1** : version 0.5.0 (`package.json`, `Cargo.toml`, `Cargo.lock`,
      `tauri.conf.json`).
- [x] **V2** : entrée 0.5.0 du CHANGELOG, complète, « non publiée », écrite pour
      l'utilisateur (signets, liens et texte sélectionnable vérifiés sur un PDF de
      `pmd-layout` : `/Outlines`, `/Link`, `/ToUnicode`, `pdftotext`).
- [x] **V3** : notes proposées, `.github/whats-new/0.5.0.md` et
      `docs/NOTES-VERSION-0.5.0.md` (copie testée), avec une phrase pour la 0.4.x.
      **À relire par EsyrisX.**
- [x] **V4** : README (export PDF, « Print… » sous Windows, pertes et refus, réglage
      de page ; limites connues ; polices).
- [x] **V5** : `release.yml`, conteneur Linux : `rustup-init` 1.29.4 vérifié par son
      SHA-256 avant exécution, au lieu du script `sh.rustup.rs`.
- [x] **S1** (complément, demande d'EsyrisX) : style du nouveau PDF et de l'export PMD
      dans les limites de `LAYOUT.md` (aad68c6) : cadre des tableaux, en-tête grisé
      avec filet, une ligne sur deux grisée (PDF seulement : classe `{.alt}` dans le
      document PMD en mémoire), blocs de code grisés, filet à gauche des citations.
      Références régénérées ; références du PDF dans `tests/fixtures/pmd-pdf/`.
- [x] **S2** (complément, D7) : sous Windows, la question des pertes du PDF rappelle
      que « Imprimer… » garde formules, diagrammes et couleurs du code.
- [x] **V6** : ROADMAP, ARCHITECTURE, HANDOVER.
- [ ] **Sortie** (supervision et EsyrisX) : essai à blanc de `release.yml` (V5 compris),
      étiquette `v0.5.0` posée par EsyrisX, brouillon, recette des installateurs,
      publication ; puis date de l'entrée du CHANGELOG.

## 0.5.1 : mises à jour au lancement, avec accord

Validée par EsyrisX le 29/12/2026. Branche `version/0.5.1` (= `v0.5.0`, `fb478dd`).

Décisions d'EsyrisX :

- **U1** : rien n'est envoyé sans accord ; une question au premier lancement de la
  0.5.1 (« Mettre à jour automatiquement » / « Me prévenir seulement » / « Ne jamais
  vérifier »), avec une phrase qui dit exactement ce qui est envoyé ; modifiable dans
  les Paramètres ; sans réponse, rien n'est envoyé.
- **U2** : une vérification par lancement, en fond, après l'affichage de la fenêtre,
  délai court, aucune nouvelle tentative ; hors ligne ou erreur : journal seulement.
- **U3** : « Me prévenir seulement » : bandeau, lien vers la release, « Ignorer cette
  version ».
- **U4** : « Mettre à jour automatiquement » : téléchargement en fond, signature
  vérifiée, bandeau « Mettre à jour et redémarrer » ; jamais de redémarrage sans clic ;
  documents non enregistrés : question habituelle de fermeture (règle 5).
- **U5** : `.deb` et `.rpm` : comme « Me prévenir seulement », et la question le dit.

### Étape 1 : étude, sans code

- [x] **U-E1** : [`docs/MISES-A-JOUR-ETUDE.md`](docs/MISES-A-JOUR-ETUDE.md) :
      `tauri-plugin-updater` 2.14.1 (formats, fonctionnement, permissions, +1 879 072
      octets, glibc 2.34), clés (génération, secrets, perte ou vol, procédure pour
      EsyrisX), `release.yml` (signatures, `latest.json`, contrôles, brouillon), ce qui
      est envoyé à GitHub, premier saut à la main et essai avant la 0.6.0 (dépôt et clé
      d'essai), découpage en six étapes, 13 décisions avec recommandations. Essais
      réels hors du dépôt : module contre un serveur local (signature vérifiée,
      falsification et version mentie refusées), paquets Linux signés par
      `tauri build`, redirections de GitHub.

### Décisions d'EsyrisX (30/12/2026)

- Les 13 recommandations du chapitre 7 de l'étude, toutes acceptées.
- Texte de la question du premier lancement (décision 9), version courte : « Celvrite
  peut chercher une nouvelle version à chaque lancement. Il interroge alors GitHub,
  qui voit votre adresse IP ; rien d'autre n'est envoyé. En mise à jour automatique,
  la nouvelle version est téléchargée depuis GitHub et sa signature est vérifiée. »
  (étape 3 ; le README et la page Vie privée gardent les détails du chapitre 4).
- Ajout de la supervision : distribution par winget (`setup.exe` : mise à jour
  automatique possible) et par AUR (`celvrite-bin`, fait à partir du `.deb` :
  prévenir seulement).

### Étape 2 : cœur Rust, rien de visible

- [x] **UP1** : `tauri-plugin-updater` `=2.14.1`, rustls sous Linux et TLS du système
      ailleurs (décision 2) ; enregistré sans aucune permission front (décision 3) ;
      configuration (adresse de `latest.json`, `requireSignedVersion`, installation
      passive sous Windows) ; **clé publique d'essai**, dont la clé privée a été
      détruite, jusqu'à la vraie clé d'EsyrisX ; licences régénérées ; garde G3
      (`tests/privacy.test.ts`) adaptée : seule exception permise, épinglée.
- [x] **UP2** : `src-tauri/src/update.rs` et commandes `update_check`,
      `update_install` : une vérification par lancement (15 s au plus, aucune nouvelle
      tentative, erreurs en journal), téléchargement gardé seulement si la signature
      est valide et liée à la version, installation puis redémarrage, session de
      récupération close avant l'arrêt. Format installé : NSIS (et winget), AppImage
      et macOS se mettent à jour ; `.deb`, `.rpm`, pacman (et AUR `celvrite-bin`), MSI
      et binaire non empaqueté préviennent seulement. API typée dans `src/ipc/`.
      Tests avec serveurs locaux et clé créée pendant le test (trouvé, prévenir
      seulement, falsifié, version mentie, même version, hors ligne, délai, une seule
      vérification, requêtes minimales). Garde : la section Privacy du README devra
      décrire la vérification dès que l'interface l'appelle.
- [x] **UP3** : mesures (binaire Linux 11 526 520 → 13 466 264 octets ; glibc 2.34),
      CHANGELOG, ROADMAP, ARCHITECTURE, HANDOVER.

### Étape 3 : interface

Textes de la question validés par EsyrisX le 30/12/2026 (français et anglais).

- [x] **UF1** : `update_open_page` : Rust ouvre dans le navigateur la page de la
      release annoncée à ce lancement (bandeaux, échec d'installation, décision 11).
      Le front n'envoie aucune adresse ; adresse vérifiée par Rust ; aucune permission
      front, aucun greffon `opener` ou `shell`.
- [x] **UF2** : réglage `updates` (`null` tant que rien n'est choisi), version ignorée
      gardée à part (décision 12) ; question HTML à trois réponses, aucune
      présélectionnée, « Plus tard » ou Échap = aucune réponse ; même choix et même
      texte dans les Paramètres (« Réinitialiser » ne le change pas).
- [x] **UF3** : contrôleur (`src/state/updates.ts`) : question après celles de la
      récupération, aucun appel sans choix ni pour « Ne jamais vérifier », vérification
      5 s après l'affichage, un seul appel par lancement, `failed` au journal
      seulement ; bandeaux « disponible » (raison : paquet système, MSI, inconnu) et
      « prête » ; « Mettre à jour et redémarrer » après les questions de fermeture
      habituelles (annulation : rien d'installé ; échec : message, fenêtre rouverte,
      page de la release). README : Privacy réécrite, mises à jour selon le format,
      réglage pour les désactiver.
- [x] **UF4** : CHANGELOG, ROADMAP (Distribution, Pour la suite), ARCHITECTURE,
      HANDOVER.

### Étape 4 : release signée, `latest.json`, dépôt d'essai

Clés générées par EsyrisX, secrets posés par lui dans l'environnement « release »
(étiquettes v* seulement) de chaque dépôt ; aucune clé privée ne passe par nous.

- [x] **UR1** : correction : un MSI (et un format inconnu) est prévenu même sans entrée
      à lui dans `latest.json` (`notify_target`) ; test qui reproduit d'abord le bug.
- [x] **UR2** : vraie clé publique (`78C56F0C01FE2BBB`), `createUpdaterArtifacts`,
      version 0.5.1 (package.json, Cargo, conf) ; `tauri.unsigned.json` pour construire
      sans clé (CI, essai à blanc, local) ; nouveautés de la 0.5.1.
- [x] **UR3** : `scripts/update-manifest.mjs` (latest.json, signatures vérifiées contre
      la clé, version signée, adresses à l'étiquette, MSI absent) ; liste exacte signée
      (`release-files.mjs --signed` : archive de macOS, latest.json, SHA256SUMS.txt) ;
      tests qui introduisent chaque faute.
- [x] **UR4** : `release.yml` : publication signée pour une étiquette seulement (clé
      absente = échec), essai à blanc sans secrets ni signature ni latest.json, dit
      dans le résumé du run ; droits et actions inchangés.
- [x] **Dépôt d'essai** `EsyrisX/celvrite-essai-maj` (bundle à part) : README,
      LICENSE, workflow (Windows NSIS, Linux AppImage/.deb/.rpm, macOS), version,
      adresse et clé d'essai seulement.
- [x] **UR5** : CHANGELOG, ROADMAP, ARCHITECTURE, HANDOVER, README et CONTRIBUTING
      (construction locale).

### Étape 4 bis

- [x] **UR6** : l'essai à blanc échouait sur macOS (run 52744956199) : tauri-action
      1.0.1 compresse lui-même le `.app` en `Celvrite.app.tar.gz` non signé quand
      `createUpdaterArtifacts` est désactivé. Cette archive est laissée de côté en essai
      à blanc (ni renommée ni livrée) ; publication signée inchangée (archive et `.sig`
      obligatoires). Dépôt d'essai vérifié : pas ce défaut.

### Étape 5 : finalisation avant publication

Aucun changement de code.

- [x] **Dépôt d'essai** : v0.5.1 (run 52930510697) et v0.5.2 (run 52933108484)
      construites et signées avec la clé d'essai ; signatures vérifiées par la
      supervision avec la clé d'essai (acceptées) et avec la vraie clé (refusées).
- [x] **Recette de l'essai** (53.1 à 53.13) faite par EsyrisX le 31/12/2026 sous
      Windows, tout conforme.
- [x] **Recette de l'étape 3** (52.1 à 52.12, question et réglage) faite par EsyrisX
      le 31/12/2026 sous Windows, tout conforme.
- [x] **Documents** : CHANGELOG (entrée complète ; une 0.5.0 se met à jour à la main
      une dernière fois), ROADMAP, HANDOVER.
- [x] **Publication** : date du CHANGELOG (supervision, `7139537`) et étiquette
      `v0.5.1` (EsyrisX), le 31/12/2026.

### Limites connues de l'étape 4 (0.5.1)

- [x] Signatures et environnement « release » : vérifiés par le dépôt d'essai (runs
      52930510697 et 52933108484, Windows, Linux, macOS signés).
- [x] Nom d'environnement vide pour l'essai à blanc : accepté (essai à blanc
      52764290800 vert sur les trois systèmes).
- [x] Essai de bout en bout (chapitre 5) : fait le 31/12/2026 (recette 53).
- [ ] Le macOS d'essai n'a pas été installé à la main (Windows seulement).

### Limites connues de l'étape 3 (0.5.1)

- [ ] Aucune mise à jour réelle possible avant la vraie clé et `latest.json`
      (étape 4) ; essai de bout en bout à l'étape 5 (dépôt d'essai).
- [ ] En mise à jour automatique, une version ignorée est quand même téléchargée
      (Rust télécharge avant que l'interface lise la version ignorée) ; seul le
      bandeau est retenu.
- [ ] Ouverture du navigateur depuis l'AppImage (variables de l'AppImage retirées pour
      `xdg-open`) et sous macOS : non essayée à la main ; l'adresse est affichée si le
      navigateur ne s'ouvre pas.
- [ ] Si un autre dialogue de l'application est ouvert au moment de la question, elle
      n'est pas posée (aucune réponse) et revient au lancement suivant.

### Limites connues de l'étape 2 (0.5.1)

- [ ] Rien n'appelle encore la vérification : interface, question du premier
      lancement, réglage et bandeaux à l'étape 3 ; README (Privacy) à mettre à jour
      avec elle (test qui l'impose).
- [ ] `update_install` n'est testé que sans mise à jour prête : une vraie installation
      remplacerait le binaire du test. Essai réel à l'étape de bout en bout.
- [ ] Clé publique d'essai : aucune mise à jour ne peut être installée tant que la
      vraie clé n'est pas posée (étape 4).
- [ ] La version annoncée en « prévenir seulement » vient du manifeste, non signé
      (rien n'est téléchargé) : le bandeau renvoie à la page de la release.

### Limites connues de l'étape 1 (0.5.1)

- [ ] Signatures Windows (`setup.exe.sig`, `.msi.sig`) et `.app.tar.gz` de macOS :
      d'après le code du bundler, non produits ici (pas de Windows ni de macOS).
- [ ] Installation réelle (NSIS, AppImage, macOS) et redémarrage : non essayés ;
      prévus à l'étape d'essai de bout en bout (dépôt d'essai).
- [ ] Le module ajoute `ring` (C) : le contrôle Windows local ne passe qu'avec
      `native-tls` sous Windows et macOS (décision 2).

## 0.6.0 : PDF exporté au rendu d'« Imprimer… » (en cours)

Décision d'EsyrisX du 29/12/2026, objectif précisé le 31/12/2026. Branche
`version/0.6.0`, créée depuis `main` après la publication de la 0.5.1.

- [ ] **Objectif** : le PDF exporté (chaîne PMD, `pmd-layout`) a le même rendu que le
      PDF d'« Imprimer… » (impression de la WebView2 sous Windows), en restant plus
      léger, sans fenêtre d'impression, sur les trois systèmes. Manques connus :
      diagrammes Mermaid, formules KaTeX, couleurs, code coloré ; et la copie du code
      depuis le PDF, qui perd l'indentation.
- [ ] **« Imprimer… » reste disponible** (Windows) ; son rôle et ce qu'en dit la
      documentation sont décidés après l'étude (section 7 de l'étude).
- [x] **Bouton « Copier » sur les blocs de code** : en mode formaté (survol et
      clavier, accessible, code exact sans les clôtures ni le langage, document et
      « modifié » intacts, retour « Copié » visible) et dans l'export HTML (petit
      script compatible avec la CSP du fichier ; sans JavaScript, page complète et
      aucun bouton). Fait à l'étape 2 (décision 13 : dans la 0.6.0, en premier).

### Étape 1 : étude, sans code

- [x] **R-E1** : `docs/PDF-RENDU-ETUDE.md`, avec le document de référence, les
      captures et les PDF d'essai de copie dans `docs/pdf-rendu/`. Mesures réelles
      (Chrome 158, `pmd` `d2d8b89`, spécification PMD `aad68c6`, Mermaid 13.0.0,
      KaTeX 0.19.1) : inventaire des écarts, diagrammes et formules (PNG ou formes
      vectorielles), couleurs, copie depuis le PDF (poppler, PDFium, MuPDF, pdf.js),
      poids, reproductibilité, limites, rôle d'« Imprimer… », effets sur la taille,
      les tests et la CI, bouton « Copier ». Aucun code de production, aucune
      dépendance.
- Résultat principal : la proposition (thème de l'impression, Noto Sans, formules et
  diagrammes en formes vectorielles) reste **2,0 à 4,0 fois plus légère**
  qu'« Imprimer… » sur les documents de texte (1,17 fois sur le README, fait de
  captures d'écran). Mesure de l'impression faite sous Linux : à confirmer par un vrai
  PDF d'« Imprimer… » sous Windows (décision 14).
- [x] **Décisions 1 à 14 d'EsyrisX** (section 8.5 de l'étude) : reçues le 31/12/2026,
      ci-dessous.

### Décisions d'EsyrisX (31/12/2026)

- Décisions 1 à 5 et 7 à 14 de la section 8.5 : **acceptées comme recommandé**
  (Noto Sans aussi pour l'export PMD ; thème de l'impression ; front matter en
  encadré ; face de secours des flèches ; diagrammes en formes vectorielles ; formules
  en ligne remontées de 4 à 7 pt ; ombres en copie translucide ; propositions aux
  auteurs de PMD ; objectif de copie avec Firefox hors d'atteinte ; bouton
  « Copier » sans permission Tauri, script de l'export par empreinte, dans la 0.6.0 en
  premier ; vrai PDF d'« Imprimer… » sous Windows).
- **Décision 6 (formules) : à trancher avant l'étape des formules**, après une
  comparaison de deux voies : formes à partir de KaTeX (relevé du DOM, TTF de KaTeX)
  et **MathJax en sortie SVG** (dessins sans texte ; nouvelle dépendance, chargée à
  l'export seulement).
- Propositions aux auteurs de PMD (8.3) : **rédigées par la supervision, publiées par
  EsyrisX** (pas par le développeur).

Découpage (section 8.4 de l'étude, bouton « Copier » avancé en premier et
comparaison des formules ajoutée) :

| Étape     | Contenu                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1         | étude (faite)                                                                                                                                     |
| 2         | bouton « Copier » (mode formaté, export HTML) : faite, ci-dessous                                                                                 |
| 3         | thème et police : Noto Sans, couleurs et filets de l'impression, marges, front matter montré, face de secours des flèches ; références regénérées |
| 4         | diagrammes en formes : police embarquée pour Mermaid à l'export, texte en contours, ombres translucides, pertes si échec                          |
| 5         | comparaison des formules, sans code de production : KaTeX en formes (relevé du DOM, TTF) contre MathJax en SVG ; puis décision 6 d'EsyrisX        |
| 6         | formules selon la décision 6                                                                                                                      |
| plus tard | copie depuis le PDF, quand `pmd-rs` aura la correction (mise à jour du commit épinglé, avec ses vérifications)                                    |

Chaque étape avec sa recette Windows ; documentation d'« Imprimer… » à l'étape 3.

### Étape 2 : bouton « Copier » sur les blocs de code

Décisions 11, 12 et 13. Base : `version/0.6.0` = `f5560d1` (étude acceptée).

- [x] **C1** (mode formaté) : bouton dans la vue de chaque bloc de code
      (`src/editor/rich-copy.ts`, `rich-mermaid.ts`), hors du contenu modifiable
      (`contenteditable="false"`, hors de `contentDOM`, `stopEvent` et
      `ignoreMutation`), `<pre>` inchangé dans un conteneur `div.ml-code` ; visible au
      survol, dans le bloc du curseur (décoration `ml-code--active`), au focus et
      pendant « Copié » ; focalisable (Tab). Commande « Copier le bloc de code »,
      **Ctrl+Maj+C** (libre dans CodeMirror, Milkdown, ProseMirror et WebView2 ; Ctrl+C
      inchangé ; ignorée dans un champ de saisie). Copie `node.textContent` : code
      exact, source pour un diagramme (pas de bouton pour un diagramme vide ni
      pendant l'édition de sa source). **Aucune transaction** (règles 3 et 4,
      `tests/code-copy-dom.test.ts`, test qui échoue sans `ignoreMutation`).
      `navigator.clipboard.writeText` au clic, sans permission Tauri ; absent ou
      refusé : message clair et raison au journal (`copie.échec`), rien d'autre.
      « Copié » 1,5 s sur le bouton, annoncé par une zone `aria-live` polie. Textes
      dans `fr.ts` et `en.ts` (`codeCopy`).
- [x] **C2** (export HTML) : script de l'étude (`src/export/copy-script.ts`), intégré
      seulement s'il y a un bloc de code (`<pre>` sans classe), autorisé par son
      empreinte (`script-src 'sha256-…'`) ; empreinte constante par langue,
      **contrôlée** par `tests/export-copy.test.ts` contre le script réellement écrit
      (échoue si l'un change sans l'autre) ; sans JavaScript aucun bouton ; `@media
print` les masque ; « Imprimer… » n'a jamais le script. Pages de référence de
      `tests/fixtures/export/` inchangées (rendu sans boutons).
- [x] **C3** : README (fonctions, raccourci, export HTML, Privacy), CHANGELOG (0.6.0
      non publiée), ROADMAP, ARCHITECTURE, HANDOVER.

Mesures : script de l'export 494 octets en français (un peu plus que les 465 de
l'étude : textes en constantes et `lang` des boutons), style 386 octets. Vérifié hors
du dépôt :

- **Chrome 158** (HTML réellement exporté de `docs/pdf-rendu/reference.md`, CSP
  appliquée) : 6 boutons, 6 copies identiques au code (tabulations comprises), aucun
  refus de la CSP ni erreur, 0 bouton sans JavaScript, aucun « Copier » dans le PDF
  imprimé ;
- **application compilée sous Linux (WebKitGTK, WebDriver, Xvfb)** : page en contexte
  sûr, `writeText` présent ; bouton visible au survol, vrai clic : presse-papiers X
  identique au bloc (tabulation et ligne vide), « Copied » affiché et annoncé, titre
  sans ● ; bouton du diagramme : source copiée, champ de source non ouvert ;
  Ctrl+Maj+C (vraies touches) : bloc du curseur copié ; Tab : focus sur le bouton
  (visible), Espace : copie.

### Limites connues de l'étape 2 (0.6.0)

- [ ] **macOS (WKWebView) non vérifié** : présence de `navigator.clipboard` et contexte
      sûr du schéma de Tauri ; en cas d'échec, message et journal (`copie.échec`).
      Windows (WebView2) : à la recette.
- [ ] Si le presse-papiers est refusé, aucun autre moyen n'est essayé (greffon
      `clipboard-manager` seulement sur décision, section 9.1 de l'étude).
- [ ] Mode brut : pas de commande (le code y est visible et sélectionnable) ; Ctrl+Maj+C
      y affiche le message « placez le curseur dans un bloc de code, en mode formaté ».
- [ ] Le bouton prend une place dans l'ordre de Tab de l'éditeur (un arrêt par bloc de
      code), comme demandé (focalisable).
- [ ] Export HTML : un échec du presse-papiers dans le navigateur du lecteur ne montre
      rien (script minimal) ; ouvert depuis le disque, vérifié dans Chrome seulement
      (Firefox, Edge, Safari : à la recette).
- [ ] Empreinte du script : constante par langue (Web Crypto non utilisé). Changer un
      texte `codeCopy` ou le script demande de mettre à jour `COPY_SCRIPT_HASHES` (le
      test donne la valeur).

### Distribution

- [ ] **winget** (`EsyrisX.Celvrite`, installateur `setup.exe` : mise à jour
      automatique possible) et **AUR** (`celvrite-bin`, fait à partir du `.deb` :
      prévenir seulement), après la 0.6.0, envoyés par EsyrisX. Le classement de ces
      deux cas est vérifié par les tests de `update.rs` (0.5.1, étape 2).
- [ ] **Flathub** : seulement sur demande.

### Pour la suite (après la 0.6.0)

- [ ] **Revue complète d'optimisation** (performances, mémoire, taille, code et
      dépendances) : commencée par une étude avec mesures avant / après, sans code ;
      aucune réécriture sans gain mesuré.

- [ ] **Mode formaté pour les PMD** (décision 11 de la 0.4.0, D10).
- [ ] **Aperçu avec liens cliquables et texte sélectionnable** : étude à part.
- [ ] **Images dans un PMD** : insertion et dépôt (décision 9 de la 0.4.0, D10).
- [ ] **Écriture de droite à gauche** (hébreu, arabe) : attend `pmd-layout`
      (`not-implemented`, `unsupported-script` à d2d8b89).
- [ ] **Émojis et écritures chinoise, japonaise, coréenne** : polices bien plus
      lourdes ; à étudier (taille des fichiers PMD, sous-ensembles par document).
- [ ] Plus tard : demande à SignPath Foundation (`docs/SIGNPATH.md`).
