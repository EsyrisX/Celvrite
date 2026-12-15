# ARCHITECTURE

Organisation technique de MarkLite. Les éléments marqués **(prévu)** n'existent pas
encore dans le code : ils décrivent la cible validée pour les phases suivantes.

## Vue d'ensemble

```
┌──────────────────────────── WebView (TypeScript) ─────────────────────────────┐
│  main.ts ──► FileController ──► ipc (seul point d'appel invoke)               │
│     │   └──► ModeController ──► risks (analyse pure), dialogue ask_confirm     │
│     │              │                                                          │
│     │              ▼                                                          │
│     │        DocumentSession (référence « enregistré » commune)               │
│     │          ├──► EditorAdapter raw  : CodeMirror (toujours présent)        │
│     │          └──► EditorAdapter rich : Milkdown (import() au 1er Ctrl+E)    │
│     │        DocumentStore (métadonnées, pas le texte)                        │
│     └── ui/ (titre, notifications)  i18n/ (textes)  settings/ (réglages)      │
└──────────────────────────────────────┬────────────────────────────────────────┘
                                       │ invoke (JSON)
┌──────────────────────────────────────▼──────────────────── Rust (Tauri 2) ────┐
│  commands.rs ──► fs_ops.rs ──► document.rs (pur)     error.rs                 │
│      └──► registry.rs (DocId -> chemin, état Tauri)                           │
│  dialogues natifs (tauri-plugin-dialog), aucun accès disque côté JS           │
└───────────────────────────────────────────────────────────────────────────────┘
```

## Arborescence

```
src/
  main.ts              assemblage : interface, raccourcis, titre, fermeture
  editor/types.ts      contrats DocumentContent, EditorAdapter, EditCommand, ActiveState
  editor/raw-commands.ts   commandes d'édition du mode brut (fonctions pures)
  editor/rich-commands.ts  commandes d'édition du mode formaté (chargé avec rich.ts)
  editor/empty-lines.ts    lignes vides du mode formaté : paragraphes vides, `<br />` (F1)
  editor/cursor.ts     ancre du curseur dans un bloc (texte visible), commune aux éditeurs
  editor/raw.ts        mode brut (CodeMirror 6)
  editor/rich.ts       mode formaté (Milkdown), chargé UNIQUEMENT par import()
  editor/rich.css      styles du mode formaté (chargés avec rich.ts)
  state/document.ts    DocumentStore : docId, chemin affiché, fin de ligne, BOM, modifié, mode
  state/session.ts     DocumentSession : deux éditeurs, bascule, référence enregistrée
  commands/file.ts     FileController : nouveau, ouvrir, enregistrer, confirmation
  commands/mode.ts     ModeController : bascule, avertissements, seuil de taille
  commands/shortcuts.ts  correspondance touches -> commandes
  markdown/risks.ts    éléments mal restitués par le mode formaté (analyse pure)
  markdown/validate.ts validation des saisies : URL, langage de code, taille de tableau (pur)
  settings/index.ts    réglages persistés (mode par défaut), lecture tolérante
  ipc/index.ts         types et appels des commandes Rust (FileApi)
  ui/                  titre de fenêtre, messages d'erreur, bandeau de notification
  ui/format-toolbar.ts barre de mise en forme (ne connaît que CommandTarget)
  ui/dialog.ts         petit dialogue modal accessible (champs, aide, erreur, bouton en plus)
  ui/insert-dialogs.ts dialogues lien, image, bloc de code, tableau -> EditCommand
  ui/zoom.ts           zoom du texte de l'éditeur (bornes, molette)
  i18n/fr.ts           tous les textes de l'interface
  styles/main.css      variables de thème et mise en page
src-tauri/src/
  lib.rs               construction de l'application, enregistrement des commandes
  commands.rs          commandes exposées au front (+ test du contrat IPC)
  registry.rs          DocumentRegistry : identifiant de document -> chemin
  paths.rs             chemin d'une image relatif au document, ou URI file:/// (sans E/S)
  fs_ops.rs            lecture, écriture atomique
  document.rs          décodage UTF-8, BOM, fins de ligne (sans E/S)
  error.rs             AppError, sérialisé en { kind, path, detail? }
src-tauri/ipc-contract.json  contrat des commandes (noms, arguments), vérifié TS + Rust
scripts/check-bundle.mjs  vérifie que le paquet initial ne contient pas Milkdown
tests/                 tests Vitest (Node ; jsdom pour les fichiers *-dom et fixtures)
tests/fixtures/        corpus Markdown + sorties attendues du mode formaté (.rich.md)
```

## Responsabilités

| Module            | Rôle                                                                             | Ne doit pas                             |
| ----------------- | -------------------------------------------------------------------------------- | --------------------------------------- |
| `document.rs`     | Octets <-> texte, BOM, LF / CRLF                                                 | Faire des E/S                           |
| `fs_ops.rs`       | Lire, écrire de façon atomique                                                   | Connaître Tauri                         |
| `commands.rs`     | Dialogues natifs, validation, délégation                                         | Contenir de la logique métier           |
| `registry.rs`     | Associer un `DocId` aux chemins obtenus par Rust                                 | Accepter un chemin venant du front      |
| `ipc/`            | Typage et appel des commandes Rust                                               | Être contourné par un `invoke` ailleurs |
| `FileController`  | Enchaînement des opérations fichier, confirmations, verrou anti double opération | Connaître CodeMirror ou Milkdown        |
| `ModeController`  | Bascule de mode, avertissements (risques, taille), indicateur de chargement      | Toucher au contenu du document          |
| `DocumentSession` | Coordonner les deux éditeurs, référence « enregistré » commune                   | Importer Milkdown (reçu par injection)  |
| `EditorAdapter`   | Contenu, historique, révision, curseur d'un éditeur                              | Faire des appels IPC                    |
| `DocumentStore`   | Métadonnées observables du document                                              | Stocker le texte complet                |

## Flux principaux

**Ouvrir** : `FileController.open` -> confirmation si modifié -> `open_file_dialog`
(Rust affiche le dialogue, lit, décode, inscrit le chemin dans le registre, renvoie un
`docId`, le chemin pour affichage, le contenu normalisé en `\n`, la fin de ligne et le
BOM) -> `beforeDocumentLoad` (`ModeController.prepareForContent` : en mode formaté, si
le nouveau contenu le déconseille, retour en brut AVANT le chargement, A2) ->
`editor.load` (nouvel historique, considéré comme enregistré) -> store ->
`release_document` sur l'ancien `docId` -> `onDocumentLoaded`
(`ModeController.documentLoaded` : message d'information, nouvelle génération, A1).

**Enregistrer** : `editor.snapshot()` renvoie `{ content, marker }` -> `save_file(docId)`
-> Rust retrouve le chemin dans le registre (sinon `unknownDocument`), réencode (fin de ligne + BOM d'origine) et écrit de façon atomique ->
`editor.markSaved(marker)`. Si l'utilisateur a tapé pendant l'écriture, le document
reste marqué modifié. Sans `docId` (jamais enregistré) : `save_file_as`, qui n'associe le
chemin au document qu'après une écriture réussie et conserve l'identifiant existant.

**Basculer** (Ctrl+E ou bouton) : `ModeController.toggle` -> vers le formaté :
`detectRichModeRisks` + taille, dialogue `ask_confirm` si besoin (une fois par
document) -> premier passage : `import("./editor/rich")` avec indicateur ->
`DocumentSession.setMode`. La session ne transmet le contenu à l'autre éditeur que si
l'éditeur quitté a changé depuis la dernière synchronisation (révisions) : sinon rien
n'est touché. Vers le formaté : `setMarkdown(md, { resetHistory: true })`. Vers le
brut : remplacement minimal (préfixe / suffixe communs), annulable d'un Ctrl+Z.
L'éditeur quitté est masqué, jamais détruit. Position du curseur transmise par
`CursorHint` : bloc de premier niveau, puis ancre dans le bloc (nombre de lettres et
chiffres visibles avant le curseur et derniers d'entre eux, `editor/cursor.ts`), sinon
position relative.

**État « modifié »** : `DocumentSession.isModified()` compare l'éditeur actif à la
référence enregistrée `{ markdown, éditeur, révision }` : même éditeur et même
révision, sinon `matches(markdown)` (comparaison de contenu rapide : `Text` CodeMirror,
ou document ProseMirror en mémoire en ignorant les attributs calculés comme l'`id` des
titres). Ctrl+Z jusqu'à la version enregistrée redonne « non modifié » dans les deux modes.

**Fermer** : `onCloseRequested` -> `FileController.canClose` -> si une opération est en
cours, attente de sa fin -> dialogue à trois choix côté Rust. Plusieurs demandes
rapprochées partagent la même réponse. Toute erreur refuse la fermeture.

**Commande d'édition** (barre d'outils, raccourcis Ctrl+B / I / K par `trigger` ; pour
un lien, une image, un tableau ou un langage de code, dialogue d'abord) : bouton -> `EditCommand`
(`{ id, paramètres }`) -> `DocumentSession.execute` -> éditeur actif, seulement s'il
déclare la commande dans `commands` -> une transaction isolée dans l'historique
(`isolateHistory` en brut, `closeHistory` en formaté). Après chaque changement de
sélection, de contenu ou de mode, la session notifie `onSelectionChange` ; la barre relit
`getActiveState()` (au plus une fois par image) : calcul local autour du curseur, qui ne
modifie jamais le document.

## Contrat des commandes d'édition (phase 3)

- `EditCommand` : union discriminée sur `id`, avec des paramètres typés (`heading` +
  `level`, `codeBlock` + `language`, `link` + `href` / `text`, `table` + `rows` /
  `columns`...). Couvre toute la phase 3 dès 3.1 ; le compilateur refuse une commande
  incomplète.
- `EditorAdapter.commands` : commandes réellement implémentées. La barre masque les
  autres (aucun bouton factice) ; `execute` renvoie `false` pour une commande absente.
- `ActiveState` : un seul objet par déplacement du curseur (`active`, `headingLevel`,
  `canUndo`, `canRedo`, `inTable`), lu par tous les boutons via `isCommandActive`.
- Commandes à paramètres saisis (lien, image, tableau, langage d'un bloc de code) : la
  barre demande la commande complète à `InsertDialogs` (injecté par `main.ts`), puis
  l'exécute. Les valeurs sont validées avant (`markdown/validate.ts`) : un éditeur ne
  reçoit jamais une adresse `javascript:`.
- Raccourcis Ctrl+B, Ctrl+I, Ctrl+K : `FormatToolbar.trigger`, même chemin qu'un clic.
- Commandes propres à un mode : `math` en brut seulement (jusqu'à la phase 5), lignes et
  colonnes de tableau (`tableAdd*`, `tableDelete*`) en formaté seulement.
- Image depuis un fichier : `choose_image(docId)` côté Rust ouvre le dialogue natif et
  renvoie `{ markdownPath, absolute }`, calculé par `paths.rs` à partir du chemin du
  document lu dans `DocumentRegistry` (jamais envoyé par le front). Rust ne lit pas
  l'image. Document sans chemin : `documentNotSaved`.
- `CommandTarget` : ce que la barre attend (implémenté par `DocumentSession`), sans
  rien savoir de CodeMirror ni de Milkdown.

## Décisions techniques

1. **Le front n'a aucun accès au disque.** Les dialogues sont ouverts par Rust, qui
   choisit le chemin. Le front ne manipule que des identifiants de document (`DocId`) :
   Rust n'écrit que dans des chemins qu'il a lui-même obtenus (correction P1).
2. **Le texte n'est pas copié dans l'état à chaque frappe.** L'éditeur reste la source
   de vérité. Mesure sur 5,7 Mo : 0,3 ms par frappe pour l'état « modifié », 31 ms pour
   extraire le texte à l'enregistrement.
3. **Fins de ligne normalisées en `\n` dans l'éditeur**, style d'origine restitué à
   l'écriture. Exceptions documentées : fichiers mélangés (style majoritaire) et CR isolés
   (convertis en LF).
4. **Écriture atomique** : temporaire au nom aléatoire créé de façon exclusive
   (`tempfile`) dans le même dossier, `sync_all`, droits d'origine, renommage
   (`persist`), synchronisation du dossier sous Unix. Supprimé automatiquement en cas
   d'erreur (correction P2).
5. **Contrat IPC unique** : `src-tauri/ipc-contract.json` décrit chaque commande et ses
   arguments ; un test TS et un test Rust le vérifient, chacun de son côté.
6. **Erreurs typées** : Rust envoie un code, le TS écrit le message.

## Phase 2 : décisions (réalisé)

- **Milkdown kit, pas Crepe** : Crepe apporte sa propre barre d'outils ; la nôtre
  (phase 3) doit piloter les deux modes de la même façon.
- **Le mode formaté ne sérialise qu'après une édition.** `rich.ts` garde la source
  reçue et le document ProseMirror correspondant une fois stabilisé ; tant que le
  document est identique (y compris après Ctrl+Z), `getMarkdown()` renvoie la source.
- **Normalisations automatiques de Milkdown** (identifiants de titres, numéros de
  liste) : leurs transactions sont marquées `addToHistory: false`, le compteur
  `revision` les ignore, elles ne comptent donc pas comme une édition.
- **Deux instances vivantes** : CodeMirror n'est que masqué en mode formaté. Si rien
  n'a changé en mode formaté, le retour en brut retrouve l'état exact (texte,
  historique d'annulation, curseur).
- **Avertissements fondés sur des mesures** : `tests/fixtures/README.md` liste ce qui
  est normalisé (sans perte) et ce qui est réellement perdu après une édition.
- **Seuil de taille** : 100 Ko (mesures dans `ROADMAP.md`), simple avertissement.
- **Chargement différé vérifié** : un plugin Vite écrit la composition de chaque
  fichier produit, `scripts/check-bundle.mjs` échoue si Milkdown, ProseMirror ou
  remark apparaissent dans le paquet initial (inclus dans `pnpm check`).

## Pièges connus

Une ligne par piège, avec le fichier à lire avant d'y toucher.

- `load()` marque le document comme enregistré ; les bascules de mode utilisent
  `setMarkdown()`, qui ne le fait pas. Les confondre efface l'indicateur « modifié ».
  (`src/editor/types.ts`, `src/state/session.ts`)
- Milkdown ajoute des identifiants aux titres et renumérote les listes après chaque
  chargement : ce n'est pas une édition (transactions `addToHistory: false` ignorées par
  le compteur, attribut `id` ignoré par `sameContent`). (`src/editor/rich.ts`)
- Milkdown associe Ctrl+E au code en ligne : le raccourci global est intercepté en phase
  de capture avec `stopPropagation`. (`src/main.ts`)
- Les CR isolés (ancien format Mac) sont convertis en LF au premier enregistrement.
  (`src-tauri/src/document.rs`)
- Les fins de ligne mélangées sont réenregistrées avec le style majoritaire.
  (`src-tauri/src/document.rs`)
- Un renommage remplace un fichier en lecture seule sous Unix (seuls comptent les droits
  du dossier) : vérifier l'écriture avant. `write_atomic` ouvre la cible en écriture sans
  la tronquer avant de créer le temporaire (C1). (`src-tauri/src/fs_ops.rs`)
- Les tests du dossier et du fichier en lecture seule sont sautés quand on est root (les droits ne
  s'appliquent pas) ; la CI vérifie dans son journal qu'ils s'exécutent. (`src-tauri/src/fs_ops.rs`,
  `.github/workflows/ci.yml`)
- Le seuil de 100 Ko du mode formaté a été mesuré sous WebKitGTK (Linux) ; il reste à
  confirmer sous WebView2 (Windows, recette 2.9). (`src/commands/mode.ts`)
- Tout ajout ou changement de commande IPC passe par `src-tauri/ipc-contract.json`,
  vérifié côté TS et côté Rust. (`src/ipc/index.ts`, `src-tauri/src/commands.rs`)
- Bascules pendant un chargement asynchrone : le premier passage en mode formaté attend
  Milkdown ; un document peut être ouvert pendant ce temps. `ModeController` compte les
  documents chargés (génération) et revérifie à la fin de la bascule (A1) ; à
  l'ouverture, le mode est décidé avant de charger le contenu (A2). (`src/commands/mode.ts`)
- Fins de ligne du dépôt : `.gitattributes` force LF et laisse `tests/fixtures/` intact ;
  sans cela, Git convertit en CRLF sur Windows et les tests octet par octet échouent.
- `docs/RECETTE-WINDOWS.md` et `tests/fixtures/` sont exclus de Prettier : leur contenu
  exact compte. (`.prettierignore`)
- Collage en mode formaté : sans le module `clipboard` de Milkdown, le Markdown collé
  devient du texte ordinaire, échappé à l'enregistrement (`\# Titre`). Le module est
  activé (D2) ; l'avertissement « éléments mal restitués » ne s'applique qu'au document
  ouvert, pas à ce qu'on colle. (`src/editor/rich.ts`, `tests/fixtures/README.md`)
- Ancre du curseur (D1) : côté brut, tout nœud de syntaxe qui contient des lettres ou des
  chiffres non affichés en mode formaté doit figurer dans `HIDDEN_SYNTAX` (sinon le
  compte se décale et le curseur tombe à côté). (`src/editor/raw.ts`, `src/editor/cursor.ts`)
- Commande d'édition et historique : sans `isolateHistory` (CodeMirror) ou `closeHistory`
  (ProseMirror), une commande exécutée moins de 500 ms après une frappe est fusionnée avec
  elle dans le même pas d'annulation. (`src/editor/raw.ts`, `src/editor/rich-commands.ts`)
- Mode formaté : `toggleMark` sans sélection ne change que le texte tapé ensuite ; pour
  retirer le gras d'un mot avec le curseur dedans, `removeMarkAroundCursor` retire la
  marque sur toute l'étendue continue. (`src/editor/rich-commands.ts`)
- Mode brut : `---` directement sous une ligne de texte en fait un titre souligné ;
  l'insertion d'une ligne horizontale garantit une ligne vide avant.
  (`src/editor/raw-commands.ts`)
- État actif : doit rester local (remontée depuis le nœud du curseur, jamais de parcours
  du document) ; mesuré sous 5 ms sur 100 Ko. (`raw-commands.ts`, `rich-commands.ts`)
- La barre d'outils ne doit importer ni CodeMirror ni Milkdown (elle passe par
  `CommandTarget`) ; `check-bundle` échouerait si Milkdown entrait dans le paquet
  initial. (`src/ui/format-toolbar.ts`)
- Ajouter une commande : l'ajouter à `EditCommand`, à l'ensemble `commands` de chaque
  éditeur qui l'implémente, à la barre, aux textes (`src/i18n/fr.ts`) et aux tests ;
  sans l'ensemble `commands`, la barre ne l'affiche pas. (`src/editor/types.ts`)
- Adresses de lien et d'image : les navigateurs ignorent tabulations, retours à la ligne
  et espaces dans un schéma (`java\tscript:` s'exécute). `validateUrl` les retire avant
  de lire le schéma, et refuse tout schéma inconnu plutôt que de lister les dangereux
  seulement. (`src/markdown/validate.ts`)
- Une URI `file:` n'est acceptée que si elle vient de `choose_image` (autre lecteur
  Windows), jamais saisie à la main. (`src/ui/insert-dialogs.ts`)
- Chemin d'image relatif : `/` même sous Windows, comparaison des dossiers insensible à
  la casse sous Windows seulement, `%20` et `%28` / `%29` plutôt que `<...>` (lu partout,
  réutilisable tel quel dans le `src` de l'export HTML). Les tests Windows sont en
  `#[cfg(windows)]` : exécutés seulement par la CI Windows. (`src-tauri/src/paths.rs`)
- Mode formaté, tableau : `insertTableCommand` de Milkdown coupe le paragraphe du curseur
  en deux et donne aux cellules l'alignement par défaut du schéma (`:-`) ; MarkLite
  construit le tableau lui-même, l'insère après le bloc et met `alignment: null`. Même
  chose pour l'ajout de colonne (`addColumn` puis alignement retiré). Le schéma exige
  une ligne de données : la dernière ne se supprime pas. (`src/editor/rich-commands.ts`)
- Mode formaté, formules : sans plugin de formules, Milkdown échappe `$` en `\$` ; la
  commande `math` est donc absente de `RICH_COMMANDS` jusqu'à la phase 5 (test qui
  vérifie qu'aucune commande du mode formaté ne produit `\$`). (`src/editor/rich-commands.ts`)
- Marqueur des nouvelles listes : réglé par `remarkStringifyOptionsCtx` (`bullet: "-"`) ;
  les listes lues gardent leur marqueur grâce au greffon de Milkdown qui le mémorise.
  (`src/editor/rich.ts`)
- Raccourcis par défaut des éditeurs : Milkdown a Ctrl+B, Ctrl+I et Ctrl+E ; CodeMirror
  a Ctrl+I (sélection du nœud parent). L'écouteur global en phase de capture avec
  `stopPropagation` les remplace ; il ignore les touches pendant un dialogue
  d'insertion (`isDialogOpen`). (`src/main.ts`)
- Zoom : l'écouteur `wheel` doit être posé avec `passive: false`, sinon `preventDefault`
  est ignoré et toute la page zoome. Le zoom natif de WebView2 est coupé par
  `zoomHotkeysEnabled: false` (`tauri.conf.json`, testé). Après un changement de taille,
  un événement `resize` fait remesurer les lignes à CodeMirror. (`src/ui/zoom.ts`,
  `src/main.ts`)
- Milkdown écrit les paragraphes vides en `<br />` par défaut
  (`remarkPreserveEmptyLinePlugin`, preset-commonmark 7.25) : module retiré (ses deux
  éléments, options et greffon, filtrés hors du tableau `commonmark`). Le sérialiseur de
  Milkdown n'exécute PAS les transformations remark (seule l'analyse le fait) : les
  paragraphes vides sont donc retirés du document ProseMirror avant `serializerCtx`
  (`dropEmptyParagraphs`), et les lignes `<br />` seules à l'analyse (`dropEmptyLines`).
  À revérifier à chaque mise à jour de Milkdown. (`src/editor/rich.ts`,
  `src/editor/empty-lines.ts`, `tests/empty-lines-dom.test.ts`)
- Maj+Entrée (`hardbreak`) n'a pas d'équivalent Markdown dans un titre ni une cellule de
  tableau ; Milkdown en faisait un titre souligné ou perdait le saut. Un écouteur en
  phase de capture sur le conteneur de l'éditeur l'ignore dans ces deux éléments
  (`hardBreakForbidden`). (`src/editor/rich.ts`)
