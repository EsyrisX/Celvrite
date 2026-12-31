# ARCHITECTURE

Organisation technique de Celvrite. Les éléments marqués **(prévu)** n'existent pas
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
  theme-boot.ts        PREMIER import de main.ts : thème, police, taille avant l'interface (4.12)
  main.ts              assemblage : interface, raccourcis, titre, fermeture
  editor/types.ts      contrats DocumentContent, EditorAdapter, EditCommand, ActiveState
  editor/raw-commands.ts   commandes d'édition du mode brut (fonctions pures)
  editor/rich-commands.ts  commandes d'édition du mode formaté (chargé avec rich.ts)
  editor/empty-lines.ts    lignes vides du mode formaté : paragraphes vides, `<br />` (F1)
  editor/cursor.ts     ancre du curseur dans un bloc (texte visible), commune aux éditeurs
  editor/raw.ts        mode brut (CodeMirror 6)
  editor/raw-language.ts  P4 : langage Markdown du mode brut (lang-markdown + HTML, CSS, JS), fichier à part
  editor/raw-language-loader.ts  P4 : chargement de ce langage (attendu par main.ts avant les éditeurs)
  ui/lazy.ts           P2 : lazyModule (chargement unique, échec signalé, nouvel essai)
  ui/lazy-ui.ts        P2 : recherche et dialogues d'insertion à la demande (même interface)
  editor/rich.ts       mode formaté (Milkdown), chargé UNIQUEMENT par import()
  editor/rich.css      styles du mode formaté (chargés avec rich.ts)
  editor/math-markdown.ts  formules : analyse et écriture Markdown, règle commune (5.2)
  editor/rich-math.ts  formules : schéma, rendu KaTeX à la demande, édition, commande (5.2)
  editor/dollar-text.ts  `$` du texte : échappements de l'auteur conservés, `$` tapés (I1)
  editor/rich-mermaid.ts  diagrammes : vue des blocs `mermaid`, file de rendu, édition (5.3) ; vue de tous les blocs de code
  editor/rich-copy.ts  0.6.0 : bouton « Copier » des blocs de code, commande Ctrl+Maj+C, bloc du curseur
  editor/mermaid-render.ts  rendu Mermaid (SVG → image data:), import() seulement (5.3)
  editor/rich-table.ts  tableaux : alignement, lignes / colonnes, Tab, ligne d'attente (5.4)
  editor/rich-image.ts  images : URL blob: par vue, cadres (distante, erreur), jamais de SVG inséré (5.5)
  state/images.ts      cache d'images d'un document (une lecture par cible), raisons d'erreur (5.5)
  commands/drop.ts     dépôt : images insérées, .md ouverts, autres ignorés (5.6)
  commands/drop-guard.ts  5.6 : un dépôt non traité est annulé (la page n'est jamais remplacée)
  commands/launch.ts   6.1 / 6.2 : fichiers reçus du système, file lue au démarrage puis à chaque signal
  state/file-watch.ts  6.7 : fichier modifié / supprimé ailleurs : rechargement, question, onglet « modifié »
  state/recovery.ts    6.8 : copies de récupération (écriture, effacement), question au démarrage
  state/auto-save.ts   6.9 : sauvegarde automatique dans le fichier (réglage, désactivée par défaut)
  state/updates.ts     UF3 (0.5.1) : mises à jour au lancement (accord, une vérification, bandeaux, installation)
  commands/export.ts   6.11 : commande « Exporter » commune à tous les formats (question des pertes)
  export/types.ts      6.11 : interface ExportFormat, pertes (dans le paquet initial : types seulement)
  export/formats.ts    6.11 : formats proposés (libellés + import() par format)
  export/render.ts     6.12 : Markdown → page HTML autonome (import() seulement, avec ce qui suit)
  export/sanitize.ts   6.12 : liste blanche finale (balises, attributs, adresses après décodage)
  export/styles.ts     6.12 : feuille de la page (thème clair), feuille d'impression, CSS de KaTeX utile
  export/katex-fonts.ts  6.12 / 6.13 : polices de KaTeX (data: pour le fichier, adresses pour l'impression)
  export/html.ts       6.12 : export HTML autonome
  export/copy-script.ts  0.6.0 : script des boutons « Copier » de l'export HTML, empreintes par langue, style
  export/print.ts      6.13 puis I1 (0.5.0) : « Imprimer… » (ancien export PDF par impression), Windows seulement
  export/pdf.ts        I1 (0.5.0) : nouvel export PDF (document PMD en mémoire, vérifié puis écrit par Rust)
  platform.ts          I1 (0.5.0) : système de la WebView (menus seulement : « Imprimer… » sous Windows)
  export/print-frame.ts  6.13 : impression dans un cadre isolé (sandbox, sans navigation)
  export/markdown.ts   P2 (0.3.0) : lecture du Markdown commune aux exports (HTML, PDF, PMD)
  export/pmd-writer.ts P2 (0.3.0) : écrivain PMD (pur, services injectés)
  export/pmd.ts        R2 (0.3.0) : format d'export PMD (ExportFormat), chargé au premier export PMD
  export/pmd-fonts.ts  P1 (0.3.0) : faces intégrables, chargées par import() ?inline
  pmd/view.ts          V2 (0.4.0) : aperçu d'un PMD (pages en <img> blob:, au défilement) et bandeau, import() seulement
  pmd/save-as.ts       E1, E2 (0.4.0) : refus (message, sortie en .md) et « Enregistrer sous » d'un PMD, import() seulement
  ui/pmd-refusal.ts    E1 (0.4.0) : phrase d'une erreur de PMD (ligne du corps, correction) ; note de la sauvegarde auto
  export/sfnt.ts       P1 (0.3.0) : lecture des polices (tables, cmap) sans dépendance
  export/svg-drawable.ts  P1 (0.5.0) : un SVG que pmd-layout dessine (même parcours que drawing.rs)
  export/fonts/        P1 (0.3.0) : sous-ensembles de Noto 2.015, jeu de caractères, OFL, SHA256SUMS
  ui/export-menu.ts    6.11 : menu « Exporter »
  ui/brand.ts          7.3 : symbole de la barre, « À propos de Celvrite », version (package.json)
  ui/update-consent.ts UF2 (0.5.1) : question des mises à jour (trois réponses, aucune présélectionnée)
  ui/update-banner.ts  UF3 (0.5.1) : bandeau « disponible », « prête », « installation impossible »
  markdown/image-target.ts  nature d'une cible d'image (distante, locale...), partagée mode formaté / export
  editor/katex-options.ts   options de KaTeX (sécurité), partagées mode formaté / export
  editor/rich-code.ts  coloration des blocs de code (décorations), bloc avec info complète (5.1)
  editor/code-languages.ts  grammaires disponibles et alias, une par import() (5.1)
  editor/lowlight-core.ts   noyau lowlight sans grammaires groupées (import() seulement)
  state/document.ts    DocumentStore : docId, chemin affiché, fin de ligne, BOM, modifié, mode
  state/session.ts     DocumentSession (un onglet) : bascule, référence enregistrée ;
                       SharedRich : le Milkdown unique prêté à l'onglet actif
  state/workspace.ts   Workspace : onglets, onglet actif, Nouveau / Ouvrir / Récents, fermetures
  state/tab-factory.ts fabrication d'un onglet : UN câblage pour main.ts et les tests (G3)
  state/active-tab.ts  CommandTarget et état du document « de l'onglet actif » (barre, titre)
  commands/file.ts     FileController (un onglet) : charger, enregistrer, confirmation
  commands/mode.ts     ModeController : bascule, avertissements, seuil de taille
  commands/shortcuts.ts  correspondance touches -> commandes (tableau : « Raccourcis clavier »)
  commands/reload-guard.ts  R1 : F5 / Ctrl+R ne rechargent jamais la page
  markdown/risks.ts    éléments mal restitués par le mode formaté (analyse pure)
  markdown/validate.ts validation des saisies : URL, langage de code, taille de tableau (pur)
  settings/index.ts    réglages persistés (mode, thème, police, taille, zoom, sauvegarde auto), lecture tolérante
  ipc/index.ts         types et appels des commandes Rust (FileApi, RecentApi...)
  ipc/log.ts           journal de diagnostic (G1) : Logger injectable, jamais de texte de document
  ipc/queue.ts         dialogues natifs un à la fois (DialogQueue)
  ui/                  titre de fenêtre, messages d'erreur, bandeau de notification
  ui/format-toolbar.ts barre de mise en forme (ne connaît que CommandTarget)
  ui/dialog.ts         petit dialogue modal accessible (champs, aide, erreur, bouton en plus)
  ui/insert-dialogs.ts dialogues lien, image, bloc de code, tableau -> EditCommand
  ui/zoom.ts           zoom du texte de l'éditeur (bornes, molette)
  ui/tab-bar.ts        barre d'onglets (tablist accessible, défilement)
  ui/recent-menu.ts    menu « Récents »
  ui/status-bar.ts     barre d'état de l'onglet actif (4.8)
  ui/theme.ts          thème choisi / résolu, suivi du système (4.12)
  ui/native-window.ts  fonds natifs, barre de titre, affichage de la fenêtre masquée (4.12)
  ui/focus-mode.ts     mode concentration et priorité d'Échap (4.13)
  ui/appearance.ts     police et taille des éditeurs (variables CSS de la racine, 4.14)
  ui/settings-panel.ts panneau de paramètres (4.14)
  ui/find-panel.ts     panneau Rechercher / remplacer (4.9, 4.10)
  editor/find.ts       recherche pure, commune aux deux modes
  editor/raw-search.ts, editor/rich-search.ts  recherche dans chaque éditeur
  markdown/stats.ts    compteurs de mots et caractères
  editor/empty-lines.ts  lignes vides du mode formaté (F1)
  i18n/fr.ts           tous les textes de l'interface (dictionnaire de référence, type Messages)
  i18n/en.ts           L2 : les mêmes textes en anglais (type Messages)
  i18n/language.ts     L3 : choix de la langue (pur) : système, réglage, locale
  i18n/index.ts        L3 : dictionnaire actif `t`, choisi une fois au démarrage
  styles/main.css      variables de thème et mise en page
src-tauri/src/
  lib.rs               construction de l'application, enregistrement des commandes
  commands.rs          commandes exposées au front (+ test du contrat IPC)
  registry.rs          DocumentRegistry : identifiant de document -> chemin
  paths.rs             chemin d'une image relatif au document, ou URI file:/// ; cible d'image (sans E/S)
  image.rs             images : extensions, signatures, 20 Mo (sans E/S, 5.5)
  drop.rs              dépôts (identifiants à usage unique), garde de navigation (5.6)
  large.rs             6.3 : seuil de 20 Mo, ouvertures en attente de confirmation (jetons)
  launch.rs            6.1 / 6.2 : arguments -> chemins (pur), file des fichiers reçus (identifiants)
  menu.rs              6.4 : menu macOS, « Quitter » (Cmd+Q) demande la fermeture de la fenêtre
  watch.rs             6.7 : surveillance des dossiers (notify), regroupement, état du disque
  recovery.rs          6.8 : copies de récupération, verrou de session, plantage reconnu
  panic_log.rs         P3 : message de plantage écrit dans le journal (crochet de panic)
  recent.rs            fichiers récents (10 au plus), recent.json du dossier de configuration
  export.rs            6.11 : formats écrits par Rust, extension, écriture d'un export (jamais le document)
  migrate.rs           7.1, N2 : premier lancement : copie depuis l'ancien identifiant le plus récent (Velin, sinon MarkLite)
  fs_ops.rs            lecture, écriture atomique
  document.rs          décodage UTF-8, BOM, fins de ligne (sans E/S)
  pmd_file.rs          0.4.0 : fichiers PMD : découpe, vérification, layout réenregistrée, aperçu SVG (sans E/S)
  pmd_svg.rs           V1 (0.4.0) : SVG imbriqués des pages réécrits par liste blanche (roxmltree, sans E/S)
  glibc_compat.rs      G1 (0.4.0) : hypotf en Rust pur (cible de --wrap, Linux glibc) : paquets compatibles glibc 2.34
  update.rs            UP2 (0.5.1) : mises à jour au lancement (vérification, téléchargement vérifié, installation)
  error.rs             AppError, sérialisé en { kind, path, detail? }
src-tauri/ipc-contract.json  contrat des commandes (noms, arguments), vérifié TS + Rust
assets/brand/          7.2 : pack d'identité (SVG, icon-1024.png, source des icônes de src-tauri/icons) ;
                       TRADEMARKS.md (D5 : nom et logo réservés, hors MIT)
assets/screenshots/    D1 : captures du README (interface anglaise, sans métadonnées)
docs/demo.md           D3 : document de démonstration (toute la syntaxe, forme canonique)
docs/images/           D3 : image locale du document de démonstration
docs/SIGNPATH.md       G5 (0.1.2) : conditions de SignPath Foundation, démarches, changements prévus
scripts/check-bundle.mjs  vérifie que le paquet initial ne contient pas Milkdown
scripts/third-party-notices.mjs  D4 : génère THIRD-PARTY-NOTICES.md (pnpm notices)
scripts/pmd-edit-fixtures.mjs  C4 (0.4.0) : fichiers de référence de tests/fixtures/pmd-edit/
scripts/measure-bundle.mjs  P1 : composition du paquet initial, module par module
scripts/measure-startup.mjs  P1 : temps jusqu'à la fenêtre utilisable, mémoire au repos (Linux)
build-report/          P1 : rapport de composition écrit par vite.config.ts (hors de dist/, ignoré)
scripts/licenses/      D4 : textes de référence (Apache-2.0, MPL-2.0, OFL-1.1)
scripts/check-release-version.mjs  R2 : étiquette = version des trois fichiers (release.yml)
scripts/release-files.mjs  R2, R1 (0.5.0) : noms stables, liste exacte des fichiers publiés, SHA256SUMS.txt
scripts/release-notes.mjs  R3, S3 : notes = modèle + what's-new de la version ({{WHATS_NEW}}, {{VERSION}})
scripts/check-glibc.sh     E3 : glibc minimale des paquets Linux (release.yml)
scripts/check-brand-name.mjs N3 : images d'identité sans l'ancien nom (release.yml)
scripts/check-tag-identity.mjs P3 (0.3.0) : étiquette annotée, posée par EsyrisX (release.yml)
scripts/subset-pmd-fonts.mjs P1 (0.3.0) : sous-ensembles des polices des fichiers PMD (une fois, relançable)
.github/workflows/ci.yml       tests (3 systèmes) et compilation, à chaque push et pull request
.github/workflows/release.yml  R2 : brouillon de publication sur étiquette v* (jamais publié seul)
.github/release-notes.md       R3 : modèle des notes de version (anglais), commun à toutes les versions
.github/whats-new/<X.Y.Z>.md   S3 : section « What's new » de chaque version (anglais), obligatoire
THIRD-PARTY-NOTICES.md D4 : licences des composants tiers, installé avec Celvrite (bundle.resources)
tests/                 tests Vitest (Node ; jsdom pour les fichiers *-dom et fixtures)
tests/fixtures/        corpus Markdown + sorties attendues du mode formaté (.rich.md)
tests/fixtures/pmd-edit/  0.4.0 : fichiers PMD de référence de pmd_file.rs (provenance : README.md)
tests/fixtures/pmd-pdf/   S1 (0.5.0) : documents PMD du nouvel export PDF (tableaux, code, citations)
```

## Responsabilités

| Module             | Rôle                                                                        | Ne doit pas                             |
| ------------------ | --------------------------------------------------------------------------- | --------------------------------------- |
| `document.rs`      | Octets <-> texte, BOM, LF / CRLF                                            | Faire des E/S                           |
| `pmd_file.rs`      | Fichiers PMD : découper, classer, vérifier, réenregistrer `layout`, aperçu  | Faire des E/S, réécrire hors du corps   |
| `pmd_svg.rs`       | Retirer le contenu actif des SVG imbriqués d'une page d'aperçu              | Laisser passer un élément non listé     |
| `fs_ops.rs`        | Lire, écrire de façon atomique                                              | Connaître Tauri                         |
| `commands.rs`      | Dialogues natifs, validation, délégation                                    | Contenir de la logique métier           |
| `registry.rs`      | Associer un `DocId` aux chemins obtenus par Rust                            | Accepter un chemin venant du front      |
| `ipc/`             | Typage et appel des commandes Rust                                          | Être contourné par un `invoke` ailleurs |
| `Workspace`        | Onglets, onglet actif, ouverture, fermetures (onglet, fenêtre)              | Comparer ou renvoyer un chemin          |
| `FileController`   | Opérations fichier d'un onglet, confirmations, verrou par onglet            | Connaître CodeMirror ou Milkdown        |
| `ModeController`   | Bascule de mode, avertissements (risques, taille), indicateur de chargement | Toucher au contenu du document          |
| `DocumentSession`  | Coordonner les deux éditeurs, référence « enregistré » commune              | Importer Milkdown (reçu par injection)  |
| `EditorAdapter`    | Contenu, historique, révision, curseur d'un éditeur                         | Faire des appels IPC                    |
| `DocumentStore`    | Métadonnées observables du document                                         | Stocker le texte complet                |
| `ExportController` | Exporter (tous formats) : pertes, question, écriture ou impression          | Modifier le document ou son état        |
| `src/export/`      | Rendu d'un format (HTML, PDF), nettoyage, polices                           | Importer CodeMirror ou Milkdown         |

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
- `EditorAdapter.commands` : commandes réellement implémentées ; `execute` renvoie
  `false` pour une commande absente. **6.14 (remplace la règle de la phase 3 « la
  barre masque les commandes absentes »)** : chaque bouton garde toujours la même
  place. Tous les boutons sont présents dans les deux modes, par groupes dans un
  ordre fixe (fichier ; annuler / rétablir ; titres ; mise en forme du texte ; listes
  et blocs ; insertions ; tableau ; formule et diagramme ; outils et affichage). Une
  commande indisponible est désactivée (`aria-disabled`, pas `disabled` : atteignable
  au clavier), avec son explication en infobulle et en `aria-describedby`
  (« Disponible en mode formaté », « Placez le curseur dans un tableau »...) ; elle ne
  s'exécute ni au clic ni au raccourci (`trigger` relit l'état). Seuls les boutons à
  dialogue sont masqués quand la configuration n'a pas de dialogues (indépendant du
  mode). Largeurs constantes (menu des titres, bascule de mode, pas de gras sur les
  bascules enfoncées), messages variables dans l'espace extensible : le passage à la
  ligne est le même dans les deux modes.
- `ActiveState` : un seul objet par déplacement du curseur (`active`, `headingLevel`,
  `canUndo`, `canRedo`, `inTable`), lu par tous les boutons via `isCommandActive`.
- Commandes à paramètres saisis (lien, image, tableau, langage d'un bloc de code) : la
  barre demande la commande complète à `InsertDialogs` (injecté par `main.ts`), puis
  l'exécute. Les valeurs sont validées avant (`markdown/validate.ts`) : un éditeur ne
  reçoit jamais une adresse `javascript:`.
- Raccourcis Ctrl+B, Ctrl+I, Ctrl+K : `FormatToolbar.trigger`, même chemin qu'un clic.
- Commandes propres à un mode : lignes et colonnes de tableau (`tableAdd*`,
  `tableDelete*`) en formaté seulement. `math` existe dans les deux modes depuis 5.2.
- Image depuis un fichier : `choose_image(docId)` côté Rust ouvre le dialogue natif et
  renvoie `{ markdownPath, absolute }`, calculé par `paths.rs` à partir du chemin du
  document lu dans `DocumentRegistry` (jamais envoyé par le front). Rust ne lit pas
  l'image. Document sans chemin : `documentNotSaved`.
- `CommandTarget` : ce que la barre attend (implémenté par `DocumentSession`), sans
  rien savoir de CodeMirror ni de Milkdown.

## Onglets (phase 4)

Conception validée le 15/12/2026 (avec les ajustements ci-dessous), réalisée à l'étape
1b. Mesures de la conception : tas JS sous jsdom, document de 29 Ko, 10 instances
(jsdom alourdit le DOM : ordres de grandeur). Mesure de l'étape 1b : 10 onglets de
29 Ko, tous passés en mode formaté, 17,4 Mo (jsdom crée toutes les lignes de
CodeMirror, que WebView2 n'affiche qu'en partie).

Réalisation : `Workspace` (`state/workspace.ts`) tient les onglets ; chaque `Tab` a sa
`DocumentSession`, son `DocumentStore`, son `FileController` et son `ModeController`.
`SharedRich` (`state/session.ts`) prête l'unique Milkdown : prêter à un onglet fait
d'abord rendre l'instance au précédent (`surrender`, synchrone).

**Contenu d'un onglet** (`Tab`, une instance par document ouvert) : sa `DocumentSession`
(éditeur brut, mode courant, référence « enregistré », révisions), son `DocumentStore`
(`docId`, chemin affiché, fin de ligne, BOM, modifié, mode), l'avertissement du mode
formaté déjà accepté, la génération (A1), l'opération fichier en cours, et l'ancre du
curseur s'il est en mode formaté. Tout ce qui décrit le fichier sur disque ou ce qui
doit survivre à un changement d'onglet est dans l'onglet ; rien n'est global sauf
l'onglet actif, les dialogues natifs (un à la fois) et l'éditeur formaté partagé.

**Éditeurs.** Une instance CodeMirror par onglet, masquée quand l'onglet est inactif :
environ 0,6 Mo par onglet mesuré, et elle garde d'elle-même texte, curseur, défilement
et historique d'annulation. **Une seule instance Milkdown, partagée**, créée au premier
passage en mode formaté (comme aujourd'hui) et prêtée à l'onglet actif : environ 3,4 Mo
l'instance, donc 10 onglets ≈ 6 Mo + 3,4 Mo, contre ≈ 40 Mo avec un Milkdown par
onglet. Contrepartie acceptée : l'historique d'annulation du mode formaté est perdu en
changeant d'onglet (déjà le cas en changeant de mode, limite de la phase 2). Mesure de
contrôle prévue dans la recette (processus WebView2 avec 10 onglets).

**Sécurité des données, onglet par onglet.**

- `snapshot` / `markSaved` : le marqueur appartient à l'onglet enregistré, pas à l'onglet
  actif. Changer d'onglet pendant l'écriture ne change rien ; ce qui a été tapé entre-temps
  reste « modifié ».
- Prêt de Milkdown : quand un onglet en mode formaté devient inactif, son contenu n'est
  recopié dans son CodeMirror **que s'il a été édité** (même règle que la bascule de mode) ;
  sinon rien n'est sérialisé et le fichier reste identique à l'octet près. Sa référence
  « enregistré », si elle désignait Milkdown, est ramenée à son seul texte : la révision
  de l'instance partagée continue d'avancer pour les autres onglets et ne doit jamais
  faire croire qu'un onglet est enregistré. À la réactivation : `setMarkdown` avec
  nouvel historique, puis restauration du curseur (ancre D1).
- Fermeture : toute erreur (écriture, dialogue) laisse l'onglet ouvert. `release_document`
  n'est appelé qu'une fois l'onglet réellement fermé.

**Fermer un onglet modifié** : la question actuelle (Enregistrer / Ne pas enregistrer /
Annuler) pour cet onglet, activé d'abord pour que l'utilisateur voie ce qu'il ferme.
« Annuler » ou un échec d'enregistrement : l'onglet reste. **Fermer la fenêtre** : un seul
onglet modifié, même question ; plusieurs, une seule question qui les nomme (« Tout
enregistrer / Ne rien enregistrer / Annuler »). « Tout enregistrer » enregistre de gauche
à droite (un dialogue « Enregistrer sous » pour chaque document sans titre) ; le moindre
échec ou dialogue annulé arrête la fermeture, sans fermer aucun onglet (ceux déjà
enregistrés le restent). « Annuler » : rien ne change. Pourquoi pas une question par
onglet : avec 8 onglets, 8 dialogues successifs, et « Annuler » au 5e serait ambigu.

**Même fichier ouvert deux fois.** Rust compare, après le dialogue, le fichier choisi à
ceux du registre par **identité de fichier** (volume + numéro de fichier sous Windows,
périphérique + inode ailleurs ; crate `same-file` 1.0.6), **recalculée à chaque
comparaison** depuis le chemin de chaque document (ajustement de la revue : l'écriture
atomique remplace le fichier, son identité change à chaque enregistrement), et
non par texte : casse (Windows, macOS), liens symboliques, préfixes `\\?\` sont ainsi
couverts. Si le fichier est déjà ouvert, Rust renvoie seulement son `docId` sans relire
le fichier ; le front active l'onglet. Ce que le front ne fait jamais : comparer ou
renvoyer un chemin.

**Opérations concurrentes.** Un verrou d'opération **par onglet** (aujourd'hui un seul,
global) : enregistrer A puis passer à B et l'éditer est permis. Les dialogues natifs
restent un à la fois (file d'attente globale). Fermer un onglet pendant son
enregistrement attend la fin de l'écriture, puis pose la question si l'onglet est
encore modifié (même principe que `canClose` aujourd'hui). « Nouveau » et « Ouvrir »
créent un onglet ; le seul cas de remplacement est un onglet « Sans titre » vide et non
modifié, qui est réutilisé.

**Fichiers récents** (cadrage du 15/12/2026). Module Rust `recent.rs` : au plus 10
entrées, fichier JSON dans le dossier de configuration de l'application, écrit par
l'écriture atomique de `fs_ops.rs`. Le front reçoit `{ id, nom, dossier }` pour
l'affichage et ne renvoie que `id` (`open_recent(id)`), comme pour `docId`. Fichier
disparu : erreur typée, message, entrée retirée. Fichier de configuration absent ou
illisible : liste vide, aucune erreur bloquante. Mise à jour après « Ouvrir » et
« Enregistrer sous » réussis.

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
7. **Adresses dans le HTML exporté (décision pour la phase 6).** La vérification de
   `validateUrl` à l'insertion protège seulement contre une erreur de saisie : le
   fichier peut venir d'ailleurs ou être modifié en mode brut. L'export HTML nettoie
   donc lui-même chaque URL au rendu (après décodage, liste blanche de schémas), sans
   jamais compter sur cette vérification. **Réalisé en 6.12** : `export/sanitize.ts`
   (voir « Phase 6, étape 3 »).
8. **Rechargement de la page interdit (R1).** Dans une WebView, F5 ou Ctrl+R
   rechargent la page : l'application repart de zéro et perd tout ce qui n'est pas
   enregistré, sans question (constaté en recette sous Windows). Trois protections :
   `browserAcceleratorKeys: false` (WebView2), interception de F5, Ctrl+F5, Ctrl+R,
   Ctrl+Maj+R en phase de capture avant toute autre logique (`reload-guard.ts`), et
   menu contextuel de la page (« Actualiser ») supprimé hors des zones de saisie.
   **Pas de filet `beforeunload`**, volontairement : voir « Pièges connus ».
9. **Thème sans flash (4.12).** Le thème est posé par le premier module évalué
   (`theme-boot.ts`), jamais par un script en ligne (CSP). La fenêtre est créée masquée
   (`visible: false`) et le front l'affiche quand les fonds natifs de la fenêtre et de
   la WebView ont la couleur du thème ; Rust l'affiche lui-même après 3 s sinon.
   Permissions ajoutées pour cela : `core:window:allow-show`,
   `core:window:allow-set-background-color`,
   `core:webview:allow-set-webview-background-color`, `core:window:allow-set-theme`.
10. **Paramètres appliqués en direct (4.14).** Le panneau applique chaque valeur
    valide aussitôt (variables CSS de la racine, thème, zoom) ; « Enregistrer »
    persiste, « Annuler » rétablit les valeurs de l'ouverture. Le mode par défaut ne
    vaut que pour les prochains onglets (un onglet ouvert ne change pas de mode).
11. **Mode d'un document ouvert (G2).** Décidé sur son contenu seul, avant le
    chargement, et jamais en fonction d'une bascule en cours ou de l'état d'affichage
    de la fenêtre : charger un document invalide toute bascule vers le formaté
    commencée avant (jeton `#documentToken`, vérifié par `DocumentSession.setMode`
    juste avant de basculer) ; si le formaté était voulu et que le document le
    permet, on y passe après le chargement.
12. **Journal de diagnostic (G1).** `tauri-plugin-log`, dossier des journaux de
    l'application, info, 1 Mo × 3 fichiers. Décisions seulement : jamais de texte de
    document (test). Permission `log:default`.

## Phase 5 : contenu riche, chargement à la demande (étape 1)

```
main.ts ──import()──► rich.ts (Milkdown, syntaxe des formules, greffon de coloration)
                         ├──import()──► katex (JS + CSS + polices)  à la 1re formule affichée
                         ├──import()──► lowlight-core (noyau)        au 1er bloc d'un langage connu
                         └──import()──► highlight.js/lib/languages/<langage>   un par langage présent
```

- **Formules (5.2).** Syntaxe : `micromark-extension-math` + `mdast-util-math`, avec la
  règle de Pandoc appliquée après coup (`math-markdown.ts`), l'écriture d'origine de
  chaque formule gardée tant qu'on ne la modifie pas. `$` du texte (I1,
  `dollar-text.ts`) : chaque `$` lu porte une marque invisible `marklite_dollar`
  (`escaped`) qui retient s'il était écrit `\$` dans la source (alignement texte /
  source par positions) ; à l'écriture, une passe par paragraphe (règle `root`
  enveloppée) garde l'écriture de l'auteur et n'échappe un `$` tapé (sans marque)
  que s'il ouvrirait une formule selon Pandoc ou selon la relecture de Celvrite. Affichage : nœuds atomiques et vues
  (`rich-math.ts`) ; KaTeX construit son DOM lui-même (`katex.render`, aucun HTML
  analysé), `trust: false`, `throwOnError: false`, `maxExpand` 1000, `maxSize` 20 ;
  rendu par lots de 8 ms après l'ouverture.
- **Coloration (5.1).** lowlight renvoie un arbre de jetons ; `rich-code.ts` en fait des
  décorations ProseMirror (classes `hljs-*`). Aucun HTML, aucune modification du
  document. Jetons en cache par nœud.
- **Vérifications** (`scripts/check-bundle.mjs`, à chaque `pnpm check`) : ni KaTeX ni
  le surligneur dans le paquet initial ni dans le fichier du mode formaté ; une
  grammaire par fichier ; aucune police en `data:`. `tests/import-boundaries.test.ts` :
  rien hors de `src/editor/` n'importe CodeMirror, Milkdown, KaTeX ou le surligneur.
- **CSP inchangée.** Les polices KaTeX sont des fichiers de l'application (`'self'`) ;
  Vite les aurait intégrées en `data:` sous 4 Ko (`font-src data:` bloqué) :
  `assetsInlineLimit` l'empêche pour les polices (`vite.config.ts`). Pas de
  `unsafe-eval` (ni KaTeX ni highlight.js n'en ont besoin).

## Phase 5, étape 2 : diagrammes Mermaid et tableaux

```
rich.ts ──► rich-mermaid.ts (vue des blocs `mermaid`, dans le fichier du mode formaté)
               └──import()──► mermaid-render.ts ──► mermaid (cœur)
                                                    └──import()──► un groupe par type
```

- **Chargement (5.3).** `mermaid-render.ts` est le seul module qui importe Mermaid ;
  `rich-mermaid.ts` ne l'importe que par `import()` (types exceptés), au premier
  diagramme à rendre. Vérifié par `check-bundle.mjs` et
  `tests/import-boundaries.test.ts`.
- **Isolation (5.3).** Mermaid 13 dessine sans DOM : `render` renvoie une chaîne SVG
  et ne touche jamais à la page (testé, y compris en erreur). Le SVG est affiché par
  `<img src="data:image/svg+xml,...">` : une image SVG n'exécute aucun script, ne
  charge aucune ressource, ne voit ni le DOM ni le CSS de l'application. Rien d'autre
  dans la CSP que `data:` dans `img-src`, déjà présent. Étiquettes en `<text>` SVG
  (plus de `foreignObject` en v13), couleurs résolues (`output.cssVariables: false`) :
  l'image ne dépend pas de la page. `securityLevel: "strict"`, aucune interaction.
- **Vue (5.3).** Un bloc `mermaid` reste un nœud `code_block` : le Markdown ne change
  pas, la sérialisation est celle des blocs de code. Une vue (`$view` sur
  `codeBlockWithMeta`) affiche l'image à la place du code, sans `contentDOM` ; les
  autres blocs gardent le rendu du schéma. Le texte du bloc n'étant pas dans la page,
  une sélection de texte qui y tomberait devient une sélection du bloc
  (`appendTransaction`). Édition dans un champ à part, comme les formules ; une
  validation sans changement n'envoie aucune transaction qui modifie le document.
- **File de rendu (5.3).** Un diagramme par tâche (`setTimeout`), les visibles d'abord
  (`IntersectionObserver`), puis les autres ; résultats en cache (source et thème,
  64 entrées). Thème : `data-theme` de la racine, observé (`MutationObserver`).
- **Tableaux (5.4).** Schémas `table` et `table_row` étendus (`extendSchema`) et
  remplacés à la même place dans le preset GFM (`markliteGfm`). Ligne d'attente
  (`placeholder`) pour un tableau d'en-tête seul. Raccourcis dans un greffon de clavier
  placé avant celui de Milkdown (`tableKeys`), actifs dans un tableau seulement.

## Phase 5, étape 3 : images locales et glisser-déposer

```
vue d'image (rich-image.ts) ──► ImageSource (main.ts : cache de l'onglet actif)
                                   └──► ImageCache (state/images.ts, une lecture par cible)
                                          └──► read_image(docId, cible)  [Rust]
                                                 paths::resolve_image_target (pur)
                                                 fs_ops::read_image (contrôles, lecture)
                                          ◄── [type][octets] ──► Blob ──► URL blob: (une par vue)

dépôt (OS) ──► WindowEvent::DragDrop [Rust] ──► DropRegistry (identifiants à usage unique)
           └──► marklite://drop {id, nom, type, x, y} ──► commands/drop.ts
                    images : insert_dropped_image(docId, id) ──► commande « image »
                    .md    : open_dropped(id) ──► Workspace (chemin de « Ouvrir »)
```

- **Lecture des images (5.5).** Le front n'envoie que la cible écrite dans le Markdown
  et le `docId` ; Rust résout une cible relative depuis le dossier du document qu'il
  tient du registre, jamais d'un chemin du front. Ordre des contrôles, avant de lire
  le contenu : forme de la cible (réseau ou de périphérique : refus **sans aucun
  accès**, une lecture sous Windows pourrait envoyer l'identité de l'utilisateur au
  serveur), extension, chemin résolu (liens symboliques) de nouveau vérifié, fichier
  ordinaire, 20 Mo ; puis lecture bornée et signature. Le type MIME renvoyé est celui
  du contenu. Réponse binaire (`tauri::ipc::Response`) : un tableau JSON de nombres
  serait plusieurs fois plus lourd.
- **CSP : `blob:` ajouté à `img-src`, et rien d'autre (décision d'EsyrisX).**
  Pourquoi `blob:` : l'image lue par Rust doit être affichée sans ouvrir le disque à
  la page. Alternatives écartées : le protocole `asset:` (il donnerait à la page un
  accès en lecture à des dossiers entiers, hors de nos contrôles) ; `data:` (déjà
  permis, mais une image de 20 Mo deviendrait une chaîne de 27 Mo en base64, copiée
  dans le DOM). Ce que `blob:` permet : afficher des données que la page a déjà en
  mémoire, rien de plus (aucune requête, aucun accès disque). Ni `connect-src`, ni
  `script-src`, ni `unsafe-*` ne changent (`tests/csp.test.ts`).
- **URL `blob:` (5.5).** Le cache d'un document garde des `Blob`, jamais des URL ;
  chaque vue d'image crée la sienne et la révoque à sa destruction ou quand sa cible
  change. Vider le cache (nouveau document, chemin changé, fermeture de l'onglet)
  libère les `Blob`.
- **Dépôt (5.6).** Même principe que `docId` et les fichiers récents : les chemins
  restent côté Rust, le front reçoit des identifiants à usage unique (seul le dernier
  dépôt compte). La chaîne insérée pour une image est calculée comme pour
  `choose_image` (`paths::image_link`), après les contrôles de `read_image`
  (`fs_ops::check_image`, qui ne lit que l'en-tête).
- **La page n'est jamais remplacée (5.6, même famille que R1).** Trois niveaux :
  `dragDropEnabled: true` (les fichiers déposés vont à Rust) ; greffon Rust
  `marklite-navigation` (`on_navigation`) qui n'autorise que la page de
  l'application (`/` ou `/index.html` de `tauri://localhost` ou
  `http(s)://tauri.localhost`, et `devUrl` en développement), même une navigation
  interne étant refusée ; `installDropGuard` (front, juste après R1) qui annule tout
  `dragover` / `drop` que personne n'a traité.

## Phase 6, étape 1 : intégration système

```
double-clic / ligne de commande ──► arguments (args_os)  ─┐
second lancement ──► tauri-plugin-single-instance ────────┤ launch::file_args (dossier courant
macOS (Finder) ──► RunEvent::Opened { urls } ─────────────┘  du lancement, options ignorées)
        └──► LaunchQueue [Rust] (identifiants à usage unique, 64 au plus)
               └──► marklite://launch (sans contenu) ──► commands/launch.ts (sérialisé)
                      pending_launch_files() ──► [{id, nom}]
                      Workspace.openLaunched(id) ──► open_launched(id) ──► open_path (« Ouvrir »)

Ouvrir / Récents / dépôt / fichier reçu ──► open_path ──► taille > 20 Mo ?
        oui : TooLarge {jeton, nom, taille} ──► question ──► open_large(jeton)
        non : lecture (UTF-8, BOM, fins de ligne) ──► registre ──► Opened
```

- **Fichiers reçus (6.1).** Même principe que les dépôts : les chemins restent côté
  Rust, le front reçoit des identifiants et des noms. Le front **tire** la file : il
  écoute `marklite://launch`, puis la lit une fois ; un fichier reçu avant que le
  front écoute (arguments du démarrage, `Opened` de macOS au lancement) attend dans
  la file. L'ouverture passe par `Workspace.#show` : décision de mode avant
  chargement (jeton G2, même avec Milkdown pas encore chargé et la fenêtre masquée),
  onglet de départ réutilisé, onglet réactivé s'il est déjà ouvert, récents. Une
  question (gros fichier) attend que la fenêtre soit visible (`revealed` dans
  `main.ts`). Un argument illisible (introuvable, non UTF-8, dossier) donne le
  message d'erreur habituel, avec le chemin, et les suivants sont ouverts.
- **Fermeture en cours (6.2).** `Workspace.openLaunched` attend la fin de toute
  fermeture (fenêtre ou onglet) avant d'ouvrir : pendant la question « Enregistrer ? »,
  aucun onglet n'est ajouté ni activé. Fermeture refusée : le fichier s'ouvre
  ensuite. Fermeture acceptée : la fenêtre se ferme, le fichier n'est pas ouvert
  (journalisé). Choix : ne jamais changer ce qui est à l'écran pendant une question
  sur ce qui est à l'écran.
- **Instance unique (6.2).** `tauri-plugin-single-instance` 2.5.5 (Apache-2.0 OU
  MIT), enregistré **le premier** (exigence du greffon). Le second processus le
  détecte pendant l'initialisation des greffons, avant la fenêtre (créée masquée de
  toute façon), transmet ses arguments et son dossier courant, et se termine.
  Windows : mutex nommé et `WM_COPYDATA` ; Linux : nom D-Bus de session (sans bus de
  session, l'application démarre normalement, sans instance unique) ; macOS : socket
  Unix dans `/tmp`. L'instance ouverte passe au premier plan si sa fenêtre est
  visible (sinon le front l'affiche après son premier rendu). Aucune permission
  ajoutée côté front.
- **Garde de taille (6.3).** `open_path` lit la taille (`metadata`) avant tout
  contenu, sur tous les chemins d'ouverture ; au-delà de 20 Mo, rien n'est lu ni
  inscrit au registre : un jeton à usage unique (`PendingOpens`, 8 au plus) attend la
  confirmation (`open_large`). Les récents ne changent qu'à une ouverture réelle.
- **Cmd+Q sous macOS (6.4).** L'élément prédéfini « Quit » appelle `terminate:` :
  ni `CloseRequested`, ni `ExitRequested` (tao n'implémente pas
  `applicationShouldTerminate`). Il est remplacé par un élément ordinaire (même
  raccourci) qui appelle `window.close()`, donc la question habituelle. Libellé
  fourni par le front (`install_app_menu`), installé après l'écoute de la fermeture.
- **Association de fichiers (6.1).** `bundle.fileAssociations` : extensions `md` et
  `markdown`, classe Windows `Celvrite.Markdown` (nom propre à Celvrite : le
  désinstalleur NSIS supprime cette classe, un nom générique comme `Markdown`
  pourrait appartenir à un autre éditeur), `text/markdown` (Linux, `Exec=... %F`),
  rôle `Editor` et rang `Default` (macOS, extensions seulement).

## Phase 6, étape 2 : surveillance, récupération, sauvegarde automatique

```
notify (dossier de chaque document) ──► fil marklite-watch : 300 ms de silence (1 s max)
   └──► pour chaque document concerné : empreinte SHA-256 du disque
          comparée à DocumentRegistry.known (ce que Celvrite a lu ou écrit)
          └──► état nouveau ? ──► marklite://file-changed [docId…]
                                    └──► FileWatcher (front) ──► file_status(docId)
activation d'un onglet, retour du focus ───────────────────────┘
same     : rien (onglet « disparu » : redevient normal)
changed  : onglet non modifié ──► reload_file ──► FileController.reload ──► confirm_reload
           onglet modifié ──► ask_choice : Garder (défaut) / Recharger / Plus tard (Échap)
missing  : texte gardé, DocumentSession.setDiverged(true) ──► « modifié »
```

- **Empreinte, jamais la date.** `DocumentRegistry` retient pour chaque document
  l'empreinte SHA-256 de ce que Celvrite a lu (`register_known`, ouverture) ou écrit
  (`write_known` : empreinte posée AVANT l'écriture, `writing` compté pendant,
  référence après une écriture réussie seulement). Pendant une écriture, `compare`
  ne dit rien ; après, notre propre renommage trouve un contenu identique. Une
  écriture échouée ne change pas la référence.
- **Le dossier, pas le fichier.** L'écriture atomique (Celvrite et d'autres éditeurs)
  remplace le fichier : une surveillance du fichier perdrait sa cible. Un événement
  concerne un document si le nom correspond (casse ignorée), si un dossier parent est
  touché, ou si le système a perdu des événements (tout est revérifié).
- **Rechargement en deux temps.** `reload_file` lit et renvoie le contenu et son
  empreinte SANS changer la référence ; le front ne confirme (`confirm_reload`)
  qu'une fois le contenu chargé. Si l'utilisateur a tapé entre-temps,
  `FileController.reload` refuse (vérifié avant et après la décision de mode) : la
  modification extérieure reste signalée, la question est posée, rien n'est perdu.
- **« Modifié » sans changement de texte.** `DocumentSession.setDiverged(true)` :
  fichier disparu, ou modifié ailleurs et pas relu (non UTF-8, gros fichier refusé).
  La fermeture pose alors la question ; `load` et `markSaved` remettent à zéro.
- **Questions à réponse sûre (`ask_choice`).** Trois boutons : sûr (premier, par
  défaut), risqué (clic explicite), « plus tard » (Échap, croix). Le risqué a la
  réponse `NO` de `YesNoCancelCustom`, jamais donnée par Échap. Avec deux boutons
  (`OkCancelCustom`), GTK donne la réponse `CANCEL` au second bouton et Échap
  l'active : vu dans l'application compilée, Échap rechargeait le fichier.
  « Décider plus tard » ne repose pas la question au retour du focus (elle
  reviendrait aussitôt, la fermeture du dialogue rendant le focus) mais à la
  prochaine activation de l'onglet.
- **Croisements.** Une vérification à la fois par onglet (une demande pendant une
  vérification en relance une après) ; on attend la fin de toute fermeture
  (`Workspace.whenNoClosing`) et de toute opération de l'onglet
  (`FileController.whenIdle`) ; une question n'est posée que pour l'onglet actif et
  si la fenêtre a le focus.
- **Copies de récupération (6.8).** Où : dossier de données de l'application,
  sous-dossier `recovery/` (Windows : `%APPDATA%\io.github.esyrisx.celvrite\recovery`,
  Linux : `~/.local/share/io.github.esyrisx.celvrite/recovery`, macOS :
  `~/Library/Application Support/io.github.esyrisx.celvrite/recovery`). Quoi :
  `copy-<session>-<clé d'onglet>.json` avec **le texte du document** (le journal,
  lui, n'en contient jamais), le nom, le chemin (fourni par le registre : le front
  n'envoie que `docId`), fin de ligne, BOM, mode, date, empreinte du fichier
  d'origine. Écrites atomiquement (`fs_ops::write_atomic`). Quand elles disparaissent :
  dès que le document n'est plus modifié (enregistrement réussi, rechargement,
  annulation jusqu'à la version enregistrée), quand l'onglet est fermé (« Ne pas
  enregistrer » compris), à la fermeture normale (`RunEvent::Exit` :
  `end_session`), après « Ignorer ». Après un plantage, elles restent ; « Plus tard »
  les garde pour le démarrage suivant.
- **Plantage reconnu par un verrou.** Chaque instance garde `session-<id>.lock`
  verrouillé (`File::try_lock`, bibliothèque standard) ; le système libère le verrou
  à la mort du processus, même tué. Au démarrage, une copie dont la session n'a pas de
  verrou vivant vient d'une instance arrêtée ; celle d'une instance qui tourne encore
  n'est jamais proposée. Seule l'instance principale ouvre ce dossier (un second
  lancement se termine dans l'initialisation de `tauri-plugin-single-instance`, avant
  `setup`).
- **Copie récupérée.** Chargée dans l'onglet de départ s'il est libre, sinon un
  nouvel onglet ; décision de mode avant le chargement (G2, aussi pour un document
  sans titre : `beforeDocumentLoad` accepte `docId` nul) ; marquée « modifiée »
  (`setDiverged`). Associée à son chemin d'origine (inscrit au registre avec
  l'empreinte ACTUELLE du disque) s'il existe et n'est pas déjà ouvert. Le fichier
  de copie passe à la nouvelle session, sous la clé du nouvel onglet : il reste
  protégé jusqu'à l'enregistrement.
- **Sauvegarde automatique (6.9).** `FileController.saveQuietly` : même chemin que
  Ctrl+S (snapshot, écriture atomique, `markSaved`), sans dialogue ni message ; le
  message unique et la suspension sont dans `AutoSaver`. Bloquée par
  `FileWatcher.blocksAutoSave` (question en attente, « plus tard », fichier disparu,
  illisible, vérification en cours) et par une fermeture en cours.

## Phase 6, étape 3 : export (6.11 à 6.13), barre fixe (6.14)

**Base commune (6.11).** Un format = une implémentation de `ExportFormat`
(`src/export/types.ts`) : `id`, `extension`, `filterLabel`, `dialogTitle`,
`losses(source)` (analyse pure du Markdown) et `produce(source, services)` (résultat
et pertes du rendu). Trois sortes de résultat : `file` (contenu écrit par Rust dans un
format qu'il connaît, `WrittenFormatId`), `print` (page à imprimer) ou, depuis R2 de
la 0.3.0, `refused` (le format refuse : message affiché avant toute question et tout
dialogue, rien n'est écrit). Le contrôleur
(`commands/export.ts`) ne connaît que cette interface :

```
texte de l'onglet (lecture seule) → format.produce → pertes ? question (Annuler = rien)
  → file : export_file (Rust : « Exporter sous », extension, écriture atomique)
  → print : printHtml (cadre isolé) → dialogue d'impression du système
```

- Ajouter un format (par exemple un futur PMD) : une implémentation, une ligne dans
  `formats.ts`, et s'il est écrit par Celvrite une variante de `ExportFormat` dans
  `export.rs` (extension, extensions acceptées). Rien d'autre ne change.
- Rust écrit l'export sans toucher au document : ni registre, ni empreinte connue, ni
  récents. Un nom sans extension acceptée reçoit celle du format (`notes.md` →
  `notes.md.html`) : un export ne remplace jamais un fichier dont on a tapé le nom. Un
  fichier ouvert dans un onglet est refusé (`openInAnotherTab`). Si le nom complété
  existe déjà, l'export est refusé (`appendedNameExists`, X5 de 0.4.0) : le dialogue
  n'a demandé confirmation que pour le nom tapé. Même règle pour « Enregistrer sous »
  d'un Markdown (`.md` ajouté) et d'un PMD (`.pmd` ajouté) :
  `fs_ops::refuse_completed_name_if_taken`.
- Images locales : uniquement `read_image` (contrôles de 5.5), une lecture par cible.

**Rendu HTML (6.12).** `render.ts`, chargé au premier export :

1. front matter (règle de `risks.ts`) mis à part, affiché comme du texte ;
2. analyse : `remark-parse` + `remark-gfm` + `remarkMarkliteMath` (règle des `$` de
   l'écran) ;
3. préparation asynchrone : images (`read_image` → `data:`), diagrammes
   (`renderDiagram(source, "light")`, comme à l'écran), grammaires (lowlight) ;
4. `mdast-util-to-hast` avec nos gestionnaires : HTML brut → texte (bloc : `pre`),
   formules → KaTeX (`renderToString`, `KATEX_OPTIONS`), code → jetons lowlight (ou
   diagramme), images → `data:` ou texte alternatif, liens et liens par référence
   refusés → texte sans adresse ;
5. `sanitize.ts` (liste blanche finale, indépendante des étapes précédentes), puis
   `hast-util-to-html` ; page complète : CSP, `<title>`, feuille de style (thème clair),
   feuille d'impression, CSS de KaTeX avec les `@font-face` des seules familles
   utilisées (une règle compte si toutes ses classes sont présentes dans les formules).

Le seul HTML déjà formé admis est celui de KaTeX, reconnu par l'identité du nœud
(`WeakSet`), jamais par son contenu. Le HTML brut du Markdown n'est jamais analysé :
aucun écart possible entre un filtre et un navigateur.

**PDF (6.13), « Imprimer… » depuis la 0.5.0 (`export/print.ts`, Windows seulement).** Même HTML, polices servies par l'application (la CSP de l'application,
héritée par le cadre, refuse `font-src data:`). Impression dans un `iframe` caché,
`sandbox="allow-same-origin allow-modals"` (pas de scripts, pas de navigation de la
page), dont le document vide initial reçoit la page par `document.open / write /
close` : aucune navigation (la garde 5.6 voit aussi les cadres sous WebKitGTK), et
`<!DOCTYPE html>` donné au document (mode standard, exigé par KaTeX). L'impression
n'est considérée lancée que si le cadre reçoit `beforeprint` ; sinon (WebKitGTK,
WKWebView) message et proposition de l'export HTML.

**Chargement.** Dans le paquet initial : `export/types.ts`, `export/formats.ts`,
`export/print-frame.ts`, le contrôleur et le menu. Tout le rendu par `import()`
(`check-bundle`). Seconde zone d'imports (`tests/import-boundaries.test.ts`) :
`src/export/` peut importer KaTeX, remark, mdast / hast, unified et le surligneur,
jamais CodeMirror ni Milkdown ; son rendu n'est importé statiquement que par
`src/export/`. Vite met le code partagé avec le mode formaté (remark, micromark) dans
un fichier commun : `check-bundle` compte le mode formaté avec ses imports statiques.

**Barre fixe (6.14).** Voir « Contrat des commandes d'édition » : boutons toujours
présents, désactivés avec leur explication, groupes dans un ordre fixe, largeurs
constantes.

**Course de la surveillance (6.15).** Chaque document porte une version (valeur unique
dans le registre), changée à chaque lecture ou écriture de Celvrite (`register_known`,
`rebind_known`, `set_known`, début et fin de `write_known`). `disk_state` la relève
avant de lire le disque ; `compare_at` ne compare, sous verrou, que si elle n'a pas
changé (sinon rien n'est signalé : une vérification suivante tranchera).

<!-- ancien-nom:début (section historique, sous le nom Velin) -->

## Phase 7, étape 1 : Velin (nom, identifiant, identité), historique

Section d'origine (7.1, 7.2, 7.3), écrite sous le nom Velin ; le renommage en
Celvrite (0.2.0) a suivi les mêmes règles : voir « 0.2.0 : Celvrite » ci-dessous.

**Nom et identifiant (7.1).** Produit « Velin », identifiant `io.github.esyrisx.velin`,
binaire `velin`, bibliothèque `velin_lib`. Règle : on renomme ce qui est visible par
l'utilisateur ou persisté (textes, titre, installateurs, association `Velin.Markdown`,
journal `velin.log`, clé de réglages `velin.settings`, fichier temporaire `.velin-tmp`,
méta `generator` de l'export) ; les noms internes restent (`ml-`, `marklite://…`,
`marklite_dollar`, clés ProseMirror, commentaires).

**Migration (`migrate.rs`).** Tauri range la configuration et les données dans un
dossier nommé d'après l'identifiant ; changer d'identifiant « perd » donc tout. Au
premier lancement, dans `setup`, AVANT `RecentFiles::load` et `RecoveryStore::open` :

```
dossier de l'ancien identifiant = même parent, dernier élément « io.github.marklite »
  recent.json      → copié si le nouveau dossier de configuration n'en a pas
  recovery/copy-*  → copiées si le nouveau dossier recovery n'a aucune copie
                     (jamais les verrous session-*.lock : sans verrou vivant, la copie
                     est proposée au démarrage, comme après un plantage)
```

**Une seule fois par installation (B1)** : marqueur `migration-marklite.done` dans le
dossier de données de Velin, écrit (atomique) seulement après une migration sans
erreur ; présent, rien n'est fait ; erreur : pas de marqueur, nouvel essai au lancement
suivant. Sans ce marqueur, l'ancien dossier n'étant jamais vidé, une copie ignorée ou
récupérée par Velin revenait à chaque démarrage. Copie seulement (l'ancien dossier
n'est jamais modifié), écriture atomique, erreurs journalisées sans bloquer le
démarrage. Windows et macOS : configuration et données
dans le même dossier, même règle. Non migrés : les réglages (`localStorage`, dans le
dossier de la WebView, propre à l'identifiant : décision d'EsyrisX, ils repartent de
zéro une fois) et l'ancien journal.

**Identité (7.2, 7.3).**

- Icônes : toutes générées depuis `assets/brand/icon-1024.png` (`pnpm tauri icon`).
- Couleurs : variables de `main.css` (voir son en-tête), mesurées par
  `theme-contrast.test.ts` ; accent bleu électrique en clair, vert menthe en sombre,
  jamais l'inverse. `WINDOW_BACKGROUND` = `--ml-bg` de chaque thème.
- Diagrammes : `DiagramTheme` = `light` / `dark` (couleurs de Celvrite,
  `BRAND_DIAGRAM_COLORS`, thème « base » de Mermaid, contrastes testés) ou `neutral`
  (« default » de Mermaid, réservé à l'export).
- Le HTML exporté est le document de l'utilisateur : ni logo ni couleurs de Celvrite
  (testé : `src/export/` ne contient aucune couleur de Celvrite).
- SVG de l'interface importés en `?url&no-inline` : fichiers servis par l'application
  (`img-src 'self'`), jamais intégrés en `data:` ; CSP inchangée (testé).
- « À propos » : version lue dans `package.json` (import JSON, seule la valeur est
  gardée par Vite), testée égale à `Cargo.toml` et `tauri.conf.json`.

<!-- ancien-nom:fin -->

## 0.2.0 : Celvrite (renommage, migration depuis Velin et MarkLite)

**Nom et identifiant (N1).** Même règle qu'en 7.1 : produit « Celvrite », identifiant
`io.github.esyrisx.celvrite`, paquet npm et crate `celvrite`, bibliothèque
`celvrite_lib`, association `Celvrite.Markdown`, journal `celvrite.log`, clé de
réglages `celvrite.settings`, fichier temporaire `.celvrite-tmp`, méta `generator` de
l'export, installateurs `Celvrite_<version>_…` (paquets `.deb` et `.rpm` nommés
`celvrite` : productName en kebab-case, tauri-bundler 2.11.1). Noms internes
inchangés (`ml-`, `marklite://…`, `marklite_dollar`). `tests/name.test.ts` interdit
l'ancien nom hors d'une liste blanche commentée (historique, migration, images en
attente) ; une ligne d'un autre fichier ne peut citer l'ancien nom que comme ancien
nom (« formerly », « anciennement », identifiant de la migration...).

**Migration (N2, `migrate.rs`).** Liste ordonnée d'anciens identifiants (`LEGACY` :
`io.github.esyrisx.velin`, puis `io.github.marklite`). On reprend **le plus récent qui
existe** (dossier de configuration ou de données), jamais un plus ancien :

```
ancien identifiant le plus récent présent (Velin, sinon MarkLite)
  marqueur migration-<nom>.done présent ? → rien (B1 : jamais rejouée)
  recent.json      → copié si le nouveau dossier de configuration n'en a pas
  recovery/copy-*  → copiées si le nouveau dossier recovery n'a aucune copie
  sans erreur      → marqueur migration-<nom>.done (écriture atomique)
  erreur           → pas de marqueur, nouvel essai au lancement suivant
aucun ancien dossier → rien, pas de marqueur
```

Rien n'est jamais modifié ni supprimé dans les anciens dossiers. Velin avait déjà
repris MarkLite : avec les deux, MarkLite est ignoré. Les réglages (`localStorage`,
dossier de la WebView propre à l'identifiant) repartent de zéro une fois, comme au
passage de MarkLite à Velin, l'ancien nom (notes de version, CHANGELOG).

**Images (N3, puis étape 2).** Le pack de Celvrite (P1) est dans `assets/brand/` :
`logo.svg` et `logo-dark.svg` dessinent le mot en tracés (aucune police). « À propos »
affiche le logo du thème actif et le README le bloc `<picture>` (P3) ; la barre garde
le symbole et le nom en texte. Icônes (P2) : PNG de `src-tauri/icons/` générés par
`pnpm tauri icon assets/brand/icon-1024.png` ; `icon.ico` et `icon.icns` copiés du
pack (plus proches du dessin vectoriel pour 48 px et plus ; `icon.ico` a aussi
128 px) ; favicon de l'interface depuis `favicon.svg` (repli `favicon.ico`).
`release.yml` (job `version`) lance `scripts/check-brand-name.mjs` : l'ancien nom
dans une image de `assets/brand/` ou une icône de `src-tauri/icons/` (texte SVG,
métadonnées lisibles) bloque une publication par étiquette ; un essai à blanc
avertit seulement. Avec le pack, il passe (P4).

**Notes de version (F2).** La section générique « Upgrading from an earlier
version » du modèle est encadrée par `<!-- upgrading:start -->` /
`<!-- upgrading:end -->` ; `release-notes.mjs` la retire quand les nouveautés de la
version ont leur propre `## Upgrading …` (0.2.0 : « Upgrading from Velin », l'ancien nom).

**Scripts lancés par la CI (F1).** Le test « lancé en ligne de commande ? » d'un
script `.mjs` compare `import.meta.url` à `pathToFileURL(process.argv[1]).href`,
jamais à `file://${process.argv[1]}` (faux sous Windows : le script ne ferait rien,
sans erreur). Testé par `tests/scripts-cli.test.ts`.

## Phase 7, étape 2 : langue de l'interface

```
démarrage : theme-boot ──► i18n/index.ts (évalué une fois)
              réglage « language » (stockage local, lecture tolérante)
              + langue de la WebView (navigator.languages)
              ──► resolveLanguage ──► activeLanguage (fr | en), activeLocale, t
            theme-boot pose <html lang>, puis toute l'interface lit `t`
```

- **Deux dictionnaires de même forme.** `fr.ts` est la référence ; `Messages` en est
  la forme élargie (chaînes littérales -> `string`, fonctions gardant leurs
  paramètres). `en.ts` est typé `Messages` : le compilateur refuse une clé manquante,
  une clé en trop ou une fonction aux paramètres différents. Les textes à paramètres
  sont des fonctions (pas de gabarits `{name}`) ; un test vérifie que chaque traduction
  utilise les mêmes paramètres et qu'aucun texte n'est vide.
- **Choix de la langue** (`language.ts`, pur) : réglage `system` / `fr` / `en` ;
  `system` suit la première langue de la WebView : `fr*` donne le français, toute autre
  langue l'anglais. Réglage invalide ou absent : `system` (`normalizeSettings`).
- **Pas de changement à chaud (décision).** Le dictionnaire est choisi à l'évaluation
  de `i18n/index.ts` et `t` est une constante. Changer de langue sans redémarrer
  demanderait de reconstruire toute l'interface déjà affichée : textes, `title` et
  `aria-label` posés une fois par chaque composant, menus, infobulles des boutons
  désactivés, messages en cours, décorations des éditeurs (sources de formules,
  diagrammes), et l'état des deux éditeurs (dont le Milkdown partagé) qu'il ne faut pas
  perdre. Le risque de laisser des textes dans l'ancienne langue, ou de toucher à un
  document non enregistré pendant la reconstruction, est hors de proportion avec le
  besoin (un réglage qu'on change rarement). Le panneau annonce donc « appliquée au
  prochain démarrage », dans la langue choisie (`loadMessages`, X4 de 0.4.0).
- **Ce qui suit la langue** : `lang` de la page (posé par `theme-boot`, avant
  l'interface) ; dans le HTML exporté, `lang` sur les seuls éléments écrits par Celvrite
  (notes, lien de retour, image absente sans texte alternatif, diagramme sans titre,
  « Sans titre »), jamais sur `<html>` : le document est le texte de l'utilisateur,
  de langue inconnue (M1) ; dates et nombres (`toLocaleString` avec la locale
  de chaque dictionnaire : `fr-FR`, `en-US`) ; titres, filtres et boutons des dialogues
  natifs (transmis à Rust par `src/ipc/`) ; libellé « Quitter » du menu macOS. Ce qui
  ne la suit pas : journal (diagnostic), textes de `tauri.conf.json` (une seule valeur ;
  titre initial de la fenêtre neutre, « Celvrite », M2).
- **Dictionnaires à la demande (X4, décision 14 de 0.4.0).** Seul le dictionnaire de
  la langue active est chargé au démarrage : `i18n/index.ts` le charge par `import()`
  dans un `await` de premier niveau (cible `es2022`), avant l'évaluation de tout
  module qui lit `t` ; `t` reste donc une constante synchrone pour le reste de
  l'application. `fr.ts` et `en.ts` sont chacun dans leur morceau (environ 24 et
  22 Ko) ; aucun n'est dans le paquet initial, ce que vérifie `check-bundle`
  (`scripts/bundle-rules.mjs`, `dictionaryCheck`, test qui introduit la faute).
  L'autre dictionnaire n'est chargé que par le panneau de paramètres, pour annoncer le
  redémarrage dans la langue choisie (`loadMessages`, repli sur `t` en cas d'échec).
  Échec du chargement au démarrage : repli sur l'anglais (sur le français si
  l'anglais échoue aussi), journal `langue.échec` (`loadDictionary`, testé avec des
  chargeurs injectés). Paquet initial : 460 397 octets avant, 415 140 après (puis
  environ 406 Ko avec la fin de l'étape 5).
- **Installateurs (L1, L4).** `bundle.publisher` = « EsyrisX » (sinon « github », tiré
  de l'identifiant) ; NSIS en anglais et en français, langue de Windows ; WiX : un MSI
  par langue (`en-US`, `fr-FR`), Tauri ne sachant pas choisir la langue selon Windows
  dans un seul MSI.

## Phase 7, étape 4 : paquet initial et démarrage

```
main()            installReloadGuard, installDropGuard (toujours en premier, testé)
  └─ startInterface()  await loadRawLanguage()  ─► raw-language.ts (lang-markdown, HTML, CSS, JS)
                        (fenêtre encore masquée ; échec : message, éditeur sans coloration)
                       construction de l'interface, onglets, éditeurs (comme avant)
                       revealWindow : fenêtre affichée après le premier rendu
premier usage ─► import() : ui/settings-panel, ui/insert-dialogs, ui/find-panel,
                            commands/export + export/print-frame
```

- **Paquet initial sous 450 Ko** (décision d'EsyrisX), vérifié par `check-bundle`, avec
  la liste `MUST_BE_LAZY` des parties qui doivent rester à part (et qu'on doit
  retrouver dans un fichier chargé à la demande).
- **Langage du mode brut (P4).** `@codemirror/lang-markdown` importe statiquement
  `lang-html` (donc CSS et JavaScript) : 227 Ko qu'on ne peut pas retirer sans changer
  l'analyse du HTML écrit dans le Markdown. Il est chargé avant la création des
  éditeurs (`raw-language-loader.ts`, sans dépendance) : aucune différence visible,
  mais aucun gain de temps non plus (mesuré). `raw.ts` lit le langage à la création de
  chaque éditeur (`currentRawLanguage()`).
- **Parties à la demande (P2).** `lazyModule` : un chargement à la fois, gardé ensuite ;
  échec : `onError` (message `t.loading.failed`, journal `chargement.échec`), `null`,
  nouvel essai au prochain appel. Recherche et dialogues d'insertion : objets de même
  interface que les vrais (`lazy-ui.ts`), donc raccourcis, barre et touche Échap
  inchangés ; pas de double ouverture pendant un chargement. Paramètres et export :
  garde dans `main.ts` (`settingsOpen`, `exportLoading`). Le menu d'export reste au
  démarrage (son bouton garde sa place) ; les dictionnaires, eux, sont à part depuis
  X4 (0.4.0, voir « Dictionnaires à la demande »).
- **Mesures (P1)** : `scripts/measure-bundle.mjs` (module par module, minifié et gzip),
  `scripts/measure-startup.mjs` (fenêtre visible = interface rendue ; PSS de tous les
  processus). Le rapport de composition est écrit dans `build-report/` : tout `dist/`
  est intégré au binaire par Tauri.
- **Plantage (P3).** Crochet de panic installé au début de `setup` : message, fil et
  emplacement dans `celvrite.log`, passages entre accents graves masqués (texte de
  document possible), puis comportement par défaut ; `panic` reste `unwind`.

## Phase 7, étape 5 : publication (`release.yml`)

```
étiquette v* poussée (EsyrisX)          workflow_dispatch (essai, sans publication)
  │                                       │
  ├─ version   check-tag-identity.mjs (étiquette poussée) : annotée, signataire EsyrisX ;
  │            check-release-version.mjs : v<version> = package.json = Cargo.toml = tauri.conf.json
  ├─ tests     mêmes étapes que ci.yml (3 systèmes, testé à l'identique)
  ├─ build     tauri-action, construction seule (aucune release), renommage en noms
  │            stables (release-files.mjs stable, R1 0.5.0), glibc → artefacts
  │            Windows : .exe NSIS + 2 MSI ; Linux : .deb, .rpm, AppImage ; macOS : .dmg universel
  ├─ assemble  regroupement, liste exacte (release-files.mjs), SHA256SUMS.txt, notes (release-notes.mjs)
  │            → artefact « celvrite-release »  ◄── fin pour un lancement manuel
  └─ draft     (étiquette seulement, contents: write) sha256sum --check, puis
               gh release create --draft --verify-tag, titre « Celvrite <version> »
EsyrisX : recette sur les installateurs du brouillon, puis publication à la main.
```

- **Pourquoi tauri-action ne crée pas la release.** Avec `tagName`/`releaseName`, elle
  envoie aussi des fichiers non demandés (`.app.tar.gz` sous macOS) et chaque système
  écrit dans la release pendant la construction : on ne pourrait plus garantir que
  `SHA256SUMS.txt` porte sur exactement les fichiers joints, et les jobs de
  construction auraient le droit d'écrire. Ici, elle construit seulement ; un seul job,
  à la fin, a `contents: write` et joint la liste vérifiée.
- **Noms stables (R1, 0.5.0, décision D11)** : depuis la 0.5.0, les fichiers joints
  n'ont plus de numéro de version (`Celvrite-windows-x64-setup.exe`,
  `Celvrite-windows-x64-en-US.msi`, `Celvrite-windows-x64-fr-FR.msi`,
  `Celvrite-linux-amd64.deb`, `Celvrite-linux-x86_64.rpm`,
  `Celvrite-linux-amd64.AppImage`, `Celvrite-macos-universal.dmg`), pour que le site
  vise `https://github.com/EsyrisX/Celvrite/releases/latest/download/<nom>`. La version
  se lit dans « À propos » et sur la page de la release. Dans le job `build`, juste
  après tauri-action, la sous-commande `stable` de `release-files.mjs` (arguments :
  version, `runner.os`, dossier `installers`, fichiers) renomme les fichiers trouvés
  par les motifs de la matrice
  (`tauriFiles(version)` : nom de Tauri → nom stable, par système). Un fichier
  manquant, en double ou au nom inattendu (autre version, autre format) fait échouer
  le job, sans rien déplacer. La glibc est vérifiée sur les noms stables ; l'artefact
  ne contient que `installers/`. Les releases déjà publiées gardent leurs anciens noms
  (leurs propositions de notes, `docs/NOTES-VERSION-*.md`, sont testées comme telles).
- **Liste exacte** : `expectedFiles()` (7 noms stables). Un fichier manquant ou en
  trop fait échouer `assemble` (`release-files.mjs check`) : rien n'est publié. Noms de
  Tauri vérifiés : Linux (`.deb`, `.rpm`, AppImage, construction locale de l'étape 5),
  NSIS et MSI (étape 2) ; `.dmg` universel : nom attendu d'après la convention de
  Tauri, non vérifié localement. Un nom de Tauri qui changerait bloquerait la
  publication au job `build` (« fichier inattendu ») au lieu d'être publié tel quel.
- **Identité de l'étiquette (P3, 0.3.0)** : pour un push d'étiquette, le job
  `version` relit l'objet étiquette depuis origin (`git fetch --no-tags origin
"+refs/tags/$REF_NAME:refs/tags/$REF_NAME"`) au lieu de se fier à
  `actions/checkout`, qui peut l'écrire comme un simple pointeur vers le commit ; il
  lit le type (`git cat-file -t` : `tag` pour une étiquette annotée) et le signataire
  (`git for-each-ref`, `%(taggername)` et `%(taggeremail)`), puis
  `scripts/check-tag-identity.mjs` refuse une étiquette simple ou un signataire autre
  que `EsyrisX` / `168106942+EsyrisX@users.noreply.github.com`. Le journal montre le
  type et les empreintes de l'objet lu, **jamais** le nom ni l'adresse trouvés
  (journaux publics) ; l'erreur donne la commande pour recréer l'étiquette. Origine :
  revue de la 0.2.0, étiquettes posées avec une autre identité.
  `tests/tag-identity.test.ts` exécute l'étape réelle avec git (Linux, macOS).
- **Sécurité** : actions épinglées par empreinte de commit (version en commentaire ;
  `tests/release-workflow.test.ts` le vérifie) ; seul `GITHUB_TOKEN`, plus la clé de
  signature des mises à jour pour le seul job build d'une étiquette (UR4, 0.5.1) ; pas de cache
  dans la publication ; `persist-credentials: false` ; les valeurs de l'événement
  (nom de l'étiquette) passent par `env:`, jamais dans le texte d'un script.
- **Paquets Linux et glibc (E3, 0.1.1 ; N4, 0.4.2)** : le job `build` Linux construit
  sur Ubuntu 22.04 (glibc 2.35), **dans un conteneur `ubuntu:22.04` sur un exécuteur
  `ubuntu-24.04`** depuis la 0.4.2 (avant : l'image `ubuntu-22.04` de GitHub, retirée
  le 17/04/2027, interruptions dès le 23/03/2027) ; les tests restent sur
  `ubuntu-latest`, comme `ci.yml`. Un programme compilé sur un système n'exige jamais
  une glibc plus récente que celle de ce système, et l'AppImage embarque les
  bibliothèques (WebKitGTK...) de ce même système. Après la construction,
  `scripts/check-glibc.sh` (inchangé) extrait le `.deb`, le `.rpm` et l'AppImage,
  relève la plus haute version `GLIBC_x.y` demandée par chaque fichier ELF
  (`readelf -V`, références `WEAK` ignorées : le chargeur ne les exige pas) et échoue
  au-delà de la limite de la matrice, propre à chaque paquet (S4) : `glibc-packages`
  (2.34, `.deb` et `.rpm`, programme seul) et `glibc-appimage` (2.35, bibliothèques
  embarquées comprises) ; le résultat est écrit dans le résumé du job. Valeurs
  mesurées par la CI sur `ubuntu-22.04` (essai à blanc de l'étape 1 bis de la 0.1.1) :
  2.34 et 2.35, celles qu'annoncent le README et les notes (test). En local, sur une
  construction Ubuntu 24.04 : programme `celvrite` 2.34 (ses références 2.39,
  `pidfd_spawnp` de Rust, sont faibles), AppImage 2.38. La limite de 2.34 vérifie aussi
  G1 (`hypotf@GLIBC_2.35` la ferait échouer).
  - **Pourquoi un conteneur `ubuntu:22.04`** : mêmes paquets (WebKitGTK 4.1, GTK,
    glibc 2.35) que l'image retirée, donc mêmes binaires et mêmes limites, sans
    changer les notes ni le README ; l'exécuteur, lui, peut suivre les images de
    GitHub. Écartés : passer à `ubuntu-24.04` sans conteneur (glibc 2.39 : les paquets
    ne marcheraient plus sur Ubuntu 22.04 ni Debian 12) ; une image plus ancienne
    (`ubuntu:20.04`, glibc 2.31 : pas de `libwebkit2gtk-4.1` dans ses dépôts) ; une
    glibc plus ancienne par `zig cc` ou une racine de compilation à part (WebKitGTK
    et l'AppImage demandent de toute façon les bibliothèques d'un vrai système).
  - **Ce que le conteneur change dans le job** (`container: ${{ matrix.container }}`,
    vide pour Windows et macOS) : on y est root (pas de `sudo`) ; l'image est
    minimale, d'où `git`, `ca-certificates`, `curl`, `pkg-config` et `bsdtar`
    installés avec les dépendances de Tauri, **avant** `actions/checkout` (sans git,
    il téléchargerait une archive sans dépôt) ; rustup installé sans chaîne par défaut,
    puis la version de `rust-toolchain.toml` comme ailleurs (V5, 0.5.0 :
    `rustup-init` pour `x86_64-unknown-linux-gnu` à une version fixée,
    `RUSTUP_VERSION`, vérifié par `sha256sum --check` contre `RUSTUP_INIT_SHA256`
    AVANT d'être exécuté, au lieu du script `sh.rustup.rs` lancé sans contrôle ; pour
    changer de version, relever l'empreinte publiée dans
    `static.rust-lang.org/rustup/archive/<version>/x86_64-unknown-linux-gnu/rustup-init.sha256`
    et changer les deux valeurs ensemble ; un test refuse tout « … | sh ») ; `APPIMAGE_EXTRACT_AND_RUN=1` pour
    linuxdeploy (une AppImage, sans FUSE dans un conteneur) ; `DEBIAN_FRONTEND`
    non interactif pour apt. Les actions JavaScript s'exécutent dans le conteneur
    avec le Node de l'exécuteur (glibc 2.28 au moins : 2.35 convient).
  - **Risques et vérification** : image `ubuntu:22.04` désignée par son étiquette,
    pas par empreinte (elle reçoit les correctifs de sécurité de Jammy ; sa glibc
    reste 2.35, et `check-glibc.sh` bloque toute dérive) ; pas de Docker utilisable
    ici pour un essai local : la validation est l'essai à blanc complet de
    `release.yml` par la supervision (7 installateurs, `check-glibc.sh`, recette
    Linux). Si un `container` vide posait problème sous Windows ou macOS, solution de
    repli : un job `build-linux` à part avec son propre `container:`.
- **Notes de version (S3, 0.1.1)** : le modèle `.github/release-notes.md` ne parle
  d'aucune version (test) ; les nouveautés sont dans `.github/whats-new/<X.Y.Z>.md`,
  en anglais, écrites pour chaque version à partir de l'entrée du CHANGELOG (en
  français). Sans ce fichier, `release-notes.mjs` échoue et le job `assemble` aussi :
  pas de publication sans nouveautés. Un test vérifie que la version du dépôt a le
  sien.
- **Mettre à jour une action** : nouvelle empreinte avec
  `git ls-remote --tags https://github.com/<action>.git` (pour une étiquette annotée,
  la ligne `^{}` donne le commit), commentaire de version, puis `actionlint`.
  Même empreinte dans `ci.yml` et `release.yml` pour une même version.
- **Actions épinglées partout (N2, 0.4.2)** : `ci.yml` aussi (il désignait ses actions
  par leur étiquette, `@v7`, qu'un dépôt d'action peut déplacer).
  `scripts/check-pinned-actions.mjs`, lancé par `pnpm check`, refuse dans
  `.github/workflows/` toute action qui n'est pas `propriétaire/dépôt@<empreinte de
40 caractères> # vX.Y.Z` (seule exception : une action locale `./…`) ; test qui
  introduit la faute (`tests/pinned-actions.test.ts`).
- **Essayer le workflow sans étiquette** : sur GitHub, Actions > Release > Run
  workflow (sur la branche de la version, `version/<X.Y.Z>`). Tout s'exécute sauf `draft` ; l'artefact
  `celvrite-release` contient les installateurs, `SHA256SUMS.txt` et `release-notes.md`.
  Le job `draft` lui-même (gh) n'est exercé qu'avec une vraie étiquette ; un essai
  complet possible : une étiquette `v<version>` sur une copie du dépôt (fork), puis
  supprimer le brouillon et l'étiquette.
- **Vérifier localement** : `actionlint` (avec `shellcheck`) sur les deux workflows ;
  `node scripts/check-release-version.mjs v0.1.0` ;
  `node scripts/release-files.mjs stable 0.5.0 Linux <dossier> <fichiers>` ;
  `node scripts/release-files.mjs check <dossier>` ;
  `node scripts/release-notes.mjs 0.1.0`.

## Format PMD (0.3.0)

Export vers le format existant **PMD** (Portable Markdown, <https://portablemarkdown.com>),
étude et décisions dans `docs/PMD-ETUDE.md`. Aucune dépendance `pmd-rs` dans
l'application : l'outil `pmd` sert seulement aux tests et à la CI.

**Révisions suivies par Celvrite** (à changer ensemble, jamais l'une sans l'autre) :

| Quoi                                                                   | Révision                                                                                       |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Spécification (`SPEC.md`, `LAYOUT.md`, dépôt `portable-markdown/spec`) | commit `aad68c6` (20/12/2026), « PMD 0.1 », brouillon                                          |
| Outil de référence `pmd` (dépôt `portable-markdown/pmd-rs`)            | commit `d2d8b89101725925fecb42447e7e737c010c9bab` (21/12/2026), sous-module `spec` = `aad68c6` |

```
source Markdown (lecture seule)
  → normalizeText (BOM, CRLF, CR) → front matter → meta
  → markdown.ts : même lecture que l'export HTML (remark, GFM, formules de Celvrite)
  → analyze : arbre accepté par PMD 0.1 (définitions résolues, liens refusés ou relatifs
    en texte, ancres → {#id}, HTML, formules, notes en texte, tableaux à une cellule par
    colonne), pertes
  → resolveImages (read_image, comme l'export HTML) : PNG, JPEG, SVG en assets base64
  → facesUsed + cmap des faces (sfnt.ts) : caractère sans glyphe → REFUS
  → writeBody (mdast-util-to-markdown + règles de sûreté PMD) + style minimal + assets
```

- **Écrivain** (`src/export/pmd-writer.ts`) : pur, services injectés (`readImage`,
  `loadFont`). `pmdLosses` et `producePmd` ont les signatures d'`ExportFormat` ;
  `producePmd` rend le contenu et les pertes, ou un refus (`reason` : `missingGlyphs`
  ou `tooDeep`).
  `pmd.ts` (R2) l'enveloppe dans `ExportFormat` : `file` au format Rust `pmd`, ou
  `refused` avec `pmdRefusalMessage`.
- **Dans l'application (R1, R2)** :

  ```
  menu « Exporter en PMD 0.1 (brouillon)… » → ExportController (onBusy : preparing)
    → import("./pmd") (écrivain ; polices une à une, si utilisées)
    → producePmd : refus ? message, fin (rien d'écrit, aucun dialogue)
    → pertes ? question → export_file (Rust) : forme vérifiée (%PMD-0.1\n … %PMD:end\n)
      avant le dialogue et avant l'écriture → write_atomic, octets tels que reçus
  ```

  Rust (`export.rs`, `ExportFormat::Pmd`) : extension `pmd` (seule acceptée), contrôle
  de forme seulement (le contenu est produit et testé côté TS) ; contenu refusé :
  `InvalidExportContent` (`invalidExportContent` côté TS), rien n'est écrit. Libellés
  du filtre et du dialogue fournis par le front (langue de l'interface).
  `check-bundle` : `pmd.ts`, `pmd-writer.ts` et chacune des cinq polices doivent être
  « à part » (`MUST_BE_LAZY`).

- **Polices** (`src/export/fonts/`, `pmd-fonts.ts`) : sous-ensembles de Noto 2.015
  préparés une fois par `scripts/subset-pmd-fonts.mjs` (voir le README du dossier) ;
  seules les faces utilisées sont intégrées ; chargées par `import()` `?inline`, jamais
  dans le paquet initial (`check-bundle`).
- **Identifiants de titre (Q1)** : un lien `#ancre` vise l'identifiant à la GitHub
  (accents compris, comme l'écran) ; l'identifiant **écrit** `{#id}` est sa forme
  ASCII (`asciiId` : lettres sans accents, œ → oe..., chiffres, `-`), avec repli
  `section-<rang du titre>` s'il est vide et `section-<id>` s'il ne commence pas par
  une lettre, doublons suffixés `-1`, `-2`. Raison : l'outil `pmd` (d2d8b89,
  `pmd-parser/src/attrs.rs`, `is_name`) n'accepte dans un identifiant que les
  caractères `[A-Za-z0-9_:-]` (non vide) ; la spécification ne le précise pas
  (question au projet PMD, `docs/PMD-ETUDE.md`, 6 bis). La correspondance se fait
  avant la conversion, puis chaque lien est réécrit.
- **Profondeur (Q2)** : au plus 32 blocs contenant des blocs imbriqués (citations et
  éléments de liste ; une liste n'est pas un niveau, chacun de ses éléments l'est),
  compté comme `pmd` (`block.rs`, `hold`). Au-delà, export **refusé** avant toute
  écriture (`{ kind: "refused", reason: "tooDeep" }`), comme pour un glyphe manquant.
- **Règles de sûreté propres à PMD** (`PMD_UNSAFE`) : `%PMD:` en début de ligne, `::`
  en début de ligne, `:nom[` ou `:nom{`, `{` dans un titre, en plus de celles de
  CommonMark et GFM. Dans un bloc de code, une ligne `\…%PMD:` reçoit une barre de plus
  (`SPEC.md` 3.1). Filet final : un corps qui contiendrait encore une ligne `%PMD:` ou
  un CR lève une erreur (rien n'est écrit).
- **Tests** : fichiers de référence `tests/fixtures/pmd/*.pmd` comparés octet pour
  octet (`PMD_UPDATE=1` pour les regénérer, puis relire le diff) ; `pmd check` ET
  `pmd pdf` sur chacun (`check` seul ne voit ni police absente ni glyphe manquant),
  sautés si `pmd` manque, obligatoires avec `PMD_REQUIRED=1` (job CI `pmd`, Linux,
  binaire en cache sous une clé qui contient le commit de l'outil). `PMD_BIN` désigne
  un binaire hors du PATH.

**Mettre à jour la révision suivie** (nouvelle version de la spécification ou de
l'outil) :

1. relire le différentiel de `SPEC.md` et `LAYOUT.md` depuis `aad68c6` (changements
   cassants, nouvelles erreurs, version du format), et le journal de `pmd-rs` ;
2. compiler l'outil au nouveau commit :
   `cargo install --git https://github.com/portable-markdown/pmd-rs --rev <commit> --locked pmd-cli` ;
3. remplacer le commit dans `ci.yml` (`PMD_REV`), dans ce tableau, dans
   `tests/pmd-ci.test.ts` et dans l'en-tête de `pmd-writer.ts` ;
4. lancer `PMD_REQUIRED=1 pnpm exec vitest run tests/pmd-references.test.ts` ; si la
   sortie de Celvrite doit changer, adapter l'écrivain, regénérer les références
   (`PMD_UPDATE=1`) et relire le diff ;
5. si la première ligne change (`%PMD-0.2`...), mettre à jour `PMD_VERSION`, le libellé
   du menu et les notes de version.

## Mises à jour au lancement (0.5.1)

Étude et décisions : [`docs/MISES-A-JOUR-ETUDE.md`](docs/MISES-A-JOUR-ETUDE.md) (U1 à
U5, décisions 1 à 13, acceptées le 30/12/2026). Étape 2 : cœur Rust ; étape 3 :
interface (`state/updates.ts`, `ui/update-consent.ts`, `ui/update-banner.ts`).

```
fenêtre affichée (main.ts) → UpdateController.start(fin des questions de récupération)
  délai de 5 s commencé (décision 8)
  réglage `updates` null → question U1 (dialogue HTML) ; sans réponse : rien, question
                           au lancement suivant ; réponse enregistrée sinon
  « Ne jamais vérifier » → aucun appel
front, après l'accord de l'utilisateur (U1), 5 s après l'affichage, une fois
  → update_check(mode : auto | notify)                 [commands.rs → update.rs]
      déjà vérifié à ce lancement ? → même réponse, rien n'est envoyé (U2)
      tauri-plugin-updater : GET latest.json (15 s au plus, aucune nouvelle tentative)
        erreur → Failed (journal seulement) ; pas plus récent → UpToDate
      notify, ou format qui prévient seulement (install_kind) → Available {version, page, notifyReason}
      auto et format qui se met à jour → GET de l'installateur (15 min au plus),
        signature minisign vérifiée (clé de tauri.conf.json, liée à la version) → Ready
  → clic « Mettre à jour et redémarrer », puis questions de fermeture (décision 13)
  → update_install
      rien de prêt → NotReady ; erreur → Failed {detail} (prête gardée, Celvrite continue)
      Windows : installateur lancé, puis exit(0) par le module (on_before_exit : fin de
                session de récupération)
      Linux (AppImage), macOS : fichiers remplacés, fin de session, AppHandle::restart
```

- **Aucune permission front** (décision 3) : `capabilities/` ne change pas ; le front
  n'a que nos deux commandes, et ne reçoit ni adresse ni réglage du module. Le paquet
  npm du module n'est pas installé. Garde : `tests/updater-config.test.ts` et
  `tests/privacy.test.ts` (G3, seule exception permise, épinglée).
- **Accord** (U1) : Rust ne vérifie jamais de lui-même ; le choix de l'utilisateur est
  le réglage `updates` du front (`null` : jamais répondu), transmis à chaque appel.
  « Ne jamais vérifier » : aucun appel. La question est un dialogue HTML et non un
  dialogue natif : Échap y choisirait un des trois boutons (voir `ask_choice`).
- **Interface** (`state/updates.ts`, toutes dépendances injectées) : un seul appel par
  lancement, même si le choix change dans les Paramètres (le choix n'y compte qu'à
  « Enregistrer », jamais en direct) ; `failed` au journal seulement ; version ignorée
  (décision 12) gardée sous `celvrite.update-ignored`, à part des réglages.
- **Installation** (décision 13, règle 5) : `confirmQuit` = `Workspace.canCloseWindow`
  (mêmes questions que la fermeture de la fenêtre) ; refus ou annulation : aucun
  `update_install`. Si l'installation n'a pas lieu, `Workspace.reopenWindow` annule la
  fermeture acceptée (fichiers reçus, sauvegarde automatique, surveillance reprennent).
- **Page de la release** (`update_open_page`, décision 11) : sans argument ; Rust ouvre
  la page annoncée à ce lancement, après `is_release_page`, par le programme du
  système (`explorer.exe` par chemin absolu, `/usr/bin/open`, `xdg-open` sans les
  variables de l'AppImage). Aucun greffon `opener` ni `shell`, aucune permission front.
- **Format installé** (`install_kind`, fonction pure) : lu dans le binaire, que
  `tauri build` marque pour chaque paquet (`tauri::utils::platform::bundle_type`).
  NSIS (y compris winget, qui lance le même `setup.exe`), AppImage, `.app` et `.dmg`
  de macOS : mise à jour ; `.deb`, `.rpm`, pacman (y compris AUR `celvrite-bin`, qui
  reprend le binaire du `.deb`, donc marqué « deb ») : prévenir (U5) ; MSI : prévenir
  (décision 5) ; non marqué (compilé à la main, développement) : prévenir.
- **Entrée lue dans `latest.json`** : le module cherche `{os}-{arch}-{format}` puis
  `{os}-{arch}`. Le manifeste n'a ni MSI ni clé générique (décision 5) : pour le MSI
  et le format inconnu, `notify_target` (UR1) fait lire l'entrée du format qui se met
  à jour sur ce système (`windows-…-nsis`, `linux-…-appimage`, `darwin-…`), pour la
  version seulement ; rien n'est téléchargé.
- **TLS par système** (décision 2) : rustls sous Linux, `native-tls` ailleurs ; voir
  `Cargo.toml` et le piège plus bas.
- **Clé publique** : `plugins.updater.pubkey` de `tauri.conf.json` : la **vraie clé**
  d'EsyrisX (identifiant `78C56F0C01FE2BBB`, étape 4), dont la clé privée n'est que
  dans les secrets de l'environnement « release » du dépôt. `tests/updater-config.test.ts`
  vérifie l'identifiant (lu dans les octets de la clé), pour que tout changement soit
  voulu, et que ce n'est pas la clé d'essai (`2EBF111E5889B930`).
- **Tests** (`update::tests`) : application simulée (`tauri::test`, dépendance de test
  avec la fonction `test`), deux serveurs HTTP locaux (manifeste, fichier) qui notent
  chaque requête, clé minisign Ed25519 créée pendant le test (`minisign` 0.11,
  dépendance de test) : trouvé et vérifié, prévenir seulement, format qui prévient
  seulement, falsifié, version mentie, même version, hors ligne, délai dépassé sans
  nouvelle tentative, une seule vérification, requêtes minimales (`accept`, `host`,
  `user-agent` seulement), installation sans mise à jour prête, configuration du dépôt
  lue par le module, contrat.
- **Taille** : binaire Linux release 11 526 520 → 13 466 264 octets (+1 939 744, TLS
  surtout) ; glibc non faible la plus haute : 2.34 ; ni `libssl` ni `libcrypto`.

### Publication signée et `latest.json` (étape 4)

```
étiquette v* poussée (EsyrisX)                     essai à blanc (workflow_dispatch)
  version : signed=true                              version : signed=false (résumé du run)
  build (environnement « release ») :                build (aucun environnement) :
    clé absente → échec avant construction             --config src-tauri/tauri.unsigned.json
    tauri build : installateurs + .sig                 installateurs seuls, aucun secret
      (+ Celvrite.app.tar.gz pour macOS)
    release-files.mjs stable --signed (noms stables, .sig compris)
  assemble :                                         assemble :
    .sig → signatures/ (jamais publiés)                aucun .sig accepté
    update-manifest.mjs → latest.json (vérifié)
    release-files.mjs check --signed → SHA256SUMS.txt (couvre latest.json)
  draft : brouillon, latest.json exigé               pas de brouillon
```

- **Signé ou non** : décidé par l'événement (étiquette poussée), jamais par la présence
  des secrets ; une étiquette sans clé échoue au job build, jamais une release sans
  signature. Seul le job build voit l'environnement (expression sur `environment:`,
  vide pour un essai à blanc).
- **`createUpdaterArtifacts: true`** dans `tauri.conf.json` : `tauri build` exige
  alors `TAURI_SIGNING_PRIVATE_KEY` (vérifié : « A public key has been found, but no
  private key »). Partout sans clé (CI, essai à blanc, construction locale) :
  `--config src-tauri/tauri.unsigned.json`.
- **`scripts/update-manifest.mjs`** : entrées du chapitre 3.2 (NSIS, AppImage, `.deb`,
  `.rpm`, macOS deux fois), adresses à l'étiquette (`releases/download/v<version>/`),
  chaque signature vérifiée par Node seul (minisign « ED » : Ed25519 du condensé
  BLAKE2b-512, puis signature globale du commentaire de confiance) contre la clé de
  `tauri.conf.json` (ou `--pubkey`), version signée égale à l'étiquette ; le manifeste
  écrit est relu en entier. Essayé sur de vraies signatures de `tauri build`.
- **Dépôt d'essai** `EsyrisX/celvrite-essai-maj` (décision 10) : construit Celvrite à un
  commit donné, avec la même chaîne (mêmes scripts, appelés depuis le commit construit) ;
  seules différences : adresse de `latest.json`, clé d'essai, version de l'étiquette
  (`scripts/essai.mjs`, testé). Une installation d'essai ne lit jamais Celvrite, et
  l'inverse. Essai fait le 31/12/2026 : v0.5.1 et v0.5.2 signées (runs 52930510697 et
  52933108484), mise à jour 0.5.1 vers 0.5.2 sous Windows (recette 53).

## Nouvel export PDF par `pmd-layout` (0.5.0)

Étude : [`docs/PDF-TROIS-SYSTEMES-ETUDE.md`](docs/PDF-TROIS-SYSTEMES-ETUDE.md) ;
décisions D1 à D11 d'EsyrisX (29/12/2026) dans `ROADMAP.md` (« 0.5.0 »).

```
menu « Exporter en PDF… » (document Markdown)        ExportController (commands/export.ts)
  → pdfFormat.produce (export/pdf.ts, import() au premier export)
      producePmd(source, services, PDF_PAGE[réglage pdfPage])   page A4 ou Letter (I3)
        refus : droite à gauche (I4, avant tout), caractères absents des polices,
                imbrication > 32
      check_markdown_pdf(pmd)                       [Rust, I2] refus `invalid` ou ok
  → refus ? Windows : question « Imprimer… » / « Fermer » (I4) ; ailleurs : message
  → pertes ? question, titre « Export PDF » (I2, D2) ; « Annuler » : fin
  → export_markdown_pdf(text, docId, pmd, suggestedName)           [Rust, P5]
      markdown_pdf_entry : pmd_file::pdf (même code que `pmd pdf`) ; refus `invalid`
      dialogue « Exporter sous » (dossier du document) → export_target (X5)
      → write_pdf (contenu `%PDF-`, fichier ouvert dans un onglet refusé, écriture atomique)
menu « Exporter en PDF… » (PMD ouvert) → export_pmd_pdf, inchangé (X1, I5)
menu « Imprimer… » (Windows) → printFormat (export/print.ts) → print-frame (6.13)
```

- **Menus par système (I1, D1)** : `exportFormats(platform)` ; `platformFromUserAgent`
  lit l'identification de la WebView (WebView2 : « Windows NT » ; WKWebView :
  « Macintosh » ; WebKitGTK : « Linux », « X11 »). Inconnu : Linux, donc pas
  d'« Imprimer… » (l'impression ne fait rien sous WebKitGTK et WKWebView). Aucun
  raccourci d'impression. Pour un PMD ouvert, « Imprimer… » est désactivé avec sa
  raison (il imprimerait le corps comme du Markdown) et refusé par le contrôleur.
- **Ordre (I2)** : la mise en page est vérifiée par `check_markdown_pdf` AVANT la
  question des pertes, puis refaite par `export_markdown_pdf` à l'écriture (même texte,
  même résultat, environ 60 ms pour 66 pages). Choix : ne pas garder un PDF en mémoire
  entre deux commandes (jeton, nettoyage) ; un refus au second passage reste traité.
- **Refus (I4, D3)** : `pdfWriterRefusal` (front) et `pdfLayoutRefusal` (Rust) dans
  `export/pdf.ts`. L'écriture de droite à gauche passe avant les glyphes manquants :
  `pmd-layout` (d2d8b89, `text.rs`, `check_script`) répond `not-implemented` pour
  l'hébreu et `unsupported-script` pour l'arabe, le syriaque..., et les polices n'ont
  de toute façon pas ces caractères ; le message ne parle donc pas de police. Classes
  bidirectionnelles R et AL d'Unicode (`isRightToLeft`). Un refus porte
  `printFallback` ; avec `offerPrint` (Windows), le contrôleur pose la question
  « Imprimer… » / « Fermer » et enchaîne sur le format `print`.

- **Le document PMD n'est jamais écrit** : il ne sert que d'étape, en mémoire. Le
  document de l'onglet n'est ni lu ni modifié par Rust : `docId` ne sert qu'au dossier
  du dialogue (registre, référence, état « modifié », récents inchangés).
- **Fidélité** : `commands::pmd_save_tests::export_pdf_markdown_identique_a_pmd_pdf`
  compare le PDF à celui de `pmd pdf` pour les 18 références de `tests/fixtures/pmd/`,
  chacune avec trois pages (export PMD, PDF en A4, PDF en Letter) ; obligatoire dans
  le job `pmd` de la CI.
- **Page (D4, P4)** : `PmdPage` dans `pmd-writer.ts`. `PMD_EXPORT_PAGE` (A4, 25 mm,
  sans numéro) reste celle de l'export PMD ; `PDF_PAGE.a4` et `PDF_PAGE.letter` ajoutent
  `@bottom-center { content: counter(page) " / " counter(pages); }` (boîte de marge de
  `LAYOUT.md`, lue par `pmd-layout` à d2d8b89).
- **SVG (D6, P1)** : `svgDrawable` refait le parcours de `drawing.rs` (`pmd-layout`,
  d2d8b89) sans dessiner : formes en couleurs unies seulement ; sinon l'image est
  remplacée par son texte alternatif (perte `svgNotDrawn`). Défaut de la 0.3.0 corrigé
  (fichier valide pour `pmd check`, refusé par `pmd pdf`). Verdicts comparés à l'outil
  sur 44 cas (`tests/pmd-svg-drawable.test.ts`, job `pmd`). **À relire à chaque
  changement du commit de `pmd-rs`.**
- **Notes (D5, P2)** : comme `pmd compile` (`read.rs`, d2d8b89) : appel `[\[1\]](#fn-1)`,
  note `::: footnote {#fn-1}` précédée de `[1] `, identifiant `fn-` + étiquette (hors
  `[A-Za-z0-9_]` → `-`), rendu unique et distinct des titres ; notes en fin de document,
  ordre des premiers appels, puis celles sans appel ; style `footnote { font-size:
0.9em; }` s'il y a des notes ; une note compte pour un niveau d'imbrication.
- **Polices (D9, D10, P3)** : grec (121) et cyrillique (256) ajoutés à `charset.txt` ;
  713 caractères ; détails et tailles dans `src/export/fonts/README.md`.
- **Style des blocs (S1, étape 4)** : `PMD_BLOCK_STYLE` dans `pmd-writer.ts`, écrit
  seulement pour les blocs présents (`blocksIn`) : tableaux quadrillés en traits
  simples (T1 : recette de `LAYOUT.md` 7.2, bords haut et de début sur `th, td`, bas
  et de fin sur `table`), `th` (fond), `pre` (fond, marge intérieure), `blockquote` (filet à gauche).
  Propriétés vérifiées dans `LAYOUT.md` (aad68c6), 3.3 et 7.2 : sur une ligne `tr`,
  seul `background-color` s'applique ; aucune pseudo-classe. Lignes alternées : PDF
  seulement (`PmdPage.alternateRows`), par la classe `{.alt}` écrite après le dernier
  `|` d'une ligne sur deux du corps (`alternateRowClasses`, sur la sortie du
  gestionnaire `table` de GFM) et la règle `tr.alt` ; dans un `.pmd` exporté, ces
  classes seraient visibles dans le corps. Le document PMD du PDF est fixé pour 4
  documents dans `tests/fixtures/pmd-pdf/` (même corps que l'export PMD, aux classes
  près), et Rust compare leur PDF à `pmd pdf` en A4 et en Letter.
- **Fin de la 0.5.0 (étape 4)** : le PDF produit a des signets (titres), des liens
  (adresses web, liens internes, appels de note) et un texte extractible
  (`/ToUnicode`), vérifiés sur un PDF de `pmd-layout`. Pas encore faits : formules et
  diagrammes en image (D7), écriture de droite à gauche et autres écritures non prises
  en charge par `pmd-layout`, émojis et CJK (polices) ; voir `ROADMAP.md`, « 0.6.0 »
  et « Pour la suite ».
- **Taille du binaire** : `cargo build --release` sans `tauri/custom-protocol`
  n'intègre PAS l'interface (`dist/`) ; les mesures « binaire » des versions précédentes
  étaient faites ainsi. Mesure avec l'interface intégrée (comme `tauri build`) :
  `cargo build --release --locked --features tauri/custom-protocol`.

## Bouton « Copier » des blocs de code (0.6.0, étape 2)

Étude : `docs/PDF-RENDU-ETUDE.md`, section 9 ; décisions 11 à 13.

**Mode formaté.** `codeBlockView` (`rich-mermaid.ts`) habille tous les blocs de code :

```
div.ml-code  (dom de la vue ; classe ml-code--active : bloc du curseur, décoration)
├── div.ml-code-tools  contenteditable="false"  (hors de contentDOM)
│   └── button.ml-copy  « Copier »  aria-label « Copier le bloc de code »
└── pre  (rendu du schéma, inchangé)
    └── code  = contentDOM (saisie et coloration comme avant)
```

- Le diagramme (`DiagramView`) garde son bouton à côté de son contenu
  (`div.ml-diagram__body`, remplacé à chaque affichage) ; bouton masqué pendant
  l'édition de la source et pour un diagramme vide. Le `mousedown` du bouton n'ouvre
  pas la source.
- `stopEvent` : ProseMirror ignore tout événement du bouton (clic, touches : Entrée sur
  le bouton n'ouvre pas le diagramme). `ignoreMutation` : le texte « Copié » n'est pas
  une modification du document (sans lui, ProseMirror relit le bloc et envoie une
  transaction : le test le vérifie).
- `CopyButton.copy()` lit `node.textContent` au moment du clic (code exact, ni
  accents graves ni langage), appelle `writeClipboard` : `navigator.clipboard.writeText`
  est appelé AVANT le premier `await`, donc pendant le geste de l'utilisateur. Aucune
  transaction. Réussite : « Copié » 1,5 s, annonce dans la zone `aria-live` polie de
  l'éditeur (`rich.ts`). Échec (API absente : `unavailable` ; refus : nom de
  l'exception) : `onCopyFailed` de `RichEditorOptions`, que `main.ts` relie à un
  message d'erreur et au journal (`copie.échec`, sans le texte).
- Commande au clavier : `EditorAdapter.copyCodeBlock?()` (absent en mode brut),
  relayée par `DocumentSession.copyCodeBlock()` ; `main.ts` (`code.copy`, Ctrl+Maj+C)
  affiche un message d'information si le curseur n'est pas dans un bloc. Elle passe par
  le bouton du bloc (`copyCodeAtSelection` : registre `dom` → bouton), donc même retour
  visible.
- Aucune permission Tauri : la page de l'application est un contexte sûr (vérifié sous
  WebKitGTK ; WebView2 à la recette ; WKWebView non vérifié).

**Export HTML.** `copy-script.ts` : script de l'étude, textes de l'interface en
constantes (`JSON.stringify`, `<` et `>` échappés), boutons marqués `lang` (M1).
`renderHtml` l'ajoute (option `copyButtons`, mise par `html.ts` seulement) quand la page
a un `<pre>` sans classe, avec `COPY_CSS` et `script-src 'sha256-…'` dans la CSP. Le
`<script>` est collé à son texte : l'empreinte vise exactement ces octets.
L'empreinte est une **constante par langue** (`COPY_SCRIPT_HASHES`) et non un calcul
à l'export (Web Crypto n'est pas utilisé ailleurs ; sa présence dans les trois
WebView n'est pas vérifiée) ; `tests/export-copy.test.ts` la recalcule pour chaque
dictionnaire et sur la page produite. « Imprimer… » (`print.ts`) n'a jamais le script.

## Modification des fichiers PMD (0.4.0)

Étude : [`docs/PMD-EDITION-ETUDE.md`](docs/PMD-EDITION-ETUDE.md) ; décisions d'EsyrisX du
24/12/2026 dans `ROADMAP.md` (« 0.4.0 »).

### `pmd_file.rs` (C2)

Logique pure, sans E/S (comme `document.rs`) ; appelée seulement par les tests à
l'étape 2, par les commandes à partir de l'étape 3.

- **Découpe D1** (`split`) : tête (jusqu'à la ligne `%PMD:body` comprise), corps
  (jusqu'au début du marqueur suivant : vide, ou fini par `\n`), queue, en octets bruts.
  Le lecteur de référence donne des contenus, pas des octets (`%PMD:body\n%PMD:end\n`
  et `%PMD:body\n\n%PMD:end\n` ont le même contenu vide) : on ne reconstruit jamais
  le fichier à partir de lui. `assemble` ajoute un `\n` final à un corps modifié qui
  n'en a pas. Invariant d'enveloppe (`envelope_kept`) : redécouper le fichier assemblé
  redonne la même tête et la même queue.
- **Lignes** : `pmd-parser` compte les lignes du fichier ; chaque `Problem` porte
  `file_line` et `body_line` (ligne de l'éditeur, absente hors du corps).
- **Ouverture** (`open`) : l'en-tête est regardé sur les octets avant l'UTF-8 (un
  fichier binaire d'un autre format, PageMaker, est « pas du PMD ») ; refus (`Refusal`) :
  pas du PMD, BOM, version autre que 0.1, retour chariot, non UTF-8, enveloppe
  illisible (codes de structure de `pmd-parser` : `ENVELOPE_CODES`) ; sinon `Opened`
  avec lecture seule (`comments`, `signature`), erreurs de `parse`, `check`, puis de la
  mise en page (`missing-glyph`, `no-font`, `stale-layout`...) dans l'ordre de
  `pmd check`, et avertissements de mise en page.
- **Enregistrement** (`prepare_save`) : lecture seule refusée ; sans modification d'un
  fichier valide, les octets lus (règle 3) ; sinon ligne `%PMD:` (refus, ligne du
  corps), invariant, `parse`, `check`, mise en page, puis, s'il y a une section
  `layout`, réenregistrement (`pmd_parser::with_layout` + `Layout::record`, comme
  `pmd record`) vérifié : même tête, même corps, fichier valide, section confirmée.
  Le résultat est un texte à écrire par `fs_ops::write_atomic` (règle 2).
- **Aperçu** (`preview`) : mêmes fonctions et même ordre que `pmd svg` (fichier valide
  exigé ; avec `layout` : `confirm`, puis `paint` ; sinon `layout`), donc des pages
  identiques octet pour octet (test de C4 avec l'outil).
- Piège : un fichier **sans police** est valide pour `pmd check` mais n'a pas de mise
  en page (`no-font`) : il s'ouvre avec cette erreur (décision 5).

### Dépendances PMD et leur mise à jour (C1)

- `pmd-parser` et `pmd-layout` (`pmd-rs`, MIT ; `pmd-style` vient avec) : dépendances
  git épinglées dans `src-tauri/Cargo.toml` à `d2d8b89101725925fecb42447e7e737c010c9bab`,
  le commit de l'outil `pmd` de la CI (`PMD_REV` du job `pmd` de `ci.yml`) ; `Cargo.lock`
  versionné, construction avec `--locked` (CI et `release.yml`). Non publiées sur
  crates.io.
- Le dépôt `pmd-rs` a un sous-module `spec` (adresse relative) que cargo récupère avec
  la dépendance : la construction a besoin d'accéder à GitHub, comme pour l'outil.
- **Mise à jour** (décision 1 : les deux ensemble) : changer le commit dans
  `Cargo.toml` (deux lignes) et `PMD_REV` dans `ci.yml`, `cargo update -p pmd-parser`,
  relire le diff de `pmd-rs`, `pnpm notices`, régénérer les fichiers de l'outil
  (`node scripts/pmd-edit-fixtures.mjs --outils …`), relancer les tests avec
  `PMD_BIN`. `tests/pmd-ci.test.ts` refuse des commits différents.
- Poids : +1 479 808 octets sur le binaire Linux release (mesuré avec le code appelé) ;
  52 s de compilation cumulées pour les 10 crates ajoutées (2 cœurs).

### Sécurité de l'aperçu PMD (C3)

Un `.pmd` peut contenir un asset SVG écrit par n'importe qui (`utf8` ou `base64`).

- **Ce que fait `pmd-layout`** (`d2d8b89`, `crates/pmd-layout/src/svg.rs` et
  `images.rs`) : une image n'est lue que pour sa taille (PNG, JPEG, SVG ; tout autre
  type est refusé, `bad-image`) ; dans la page produite, elle est recopiée **telle
  quelle, octet pour octet**, encodée en base64 dans
  `<image href="data:image/svg+xml;base64,…">` (ou `image/png`, `image/jpeg`). Le
  balisage de la page ne contient que `svg`, `rect`, `defs`, `path` (glyphes en
  tracés), `g`, `use` (`href="#f…"`) et `image` (adresses `data:`) ; aucun script,
  aucun attribut `on…`, aucune adresse externe (seule adresse `http` : l'espace de
  noms `xmlns="http://www.w3.org/2000/svg"`, qui ne se charge pas). Le contenu actif
  d'un asset piégé reste donc **présent**, dans l'adresse `data:`.
- **Décision de principe** (étape 3) : les pages s'affichent **uniquement comme
  images**, `<img>` avec une adresse `blob:` ou `data:`, jamais insérées dans le DOM.
  La CSP n'est pas élargie : `img-src` permet déjà `data:` et `blob:`. Une image SVG
  chargée par `<img>` est rendue sans script et sans ressource externe (mode
  « image » des navigateurs, y compris pour les `<image>` qu'elle contient).
- **Vérifié** le 24/12/2026 dans Chrome 158 sans interface (moteur Chromium, celui de
  WebView2 sous Windows), avec un serveur local qui note chaque requête reçue, sur la
  page produite à partir de `tests/fixtures/pmd-edit/svg-pieges.pmd` :
  - page en `<img src="data:…">` : aucune requête (hors `/favicon.ico` du navigateur) ;
  - page en `<img src="blob:…">` : aucune requête ;
  - témoin, les quatre SVG piégés insérés dans le DOM : `/script`, `/onload`,
    `/iframe`, `/image.png`, `/import.css` reçus (l'essai détecte bien une fuite).

  Non vérifié : WebKitGTK (Linux) et WKWebView (macOS) ; ils suivent la même règle
  (SVG Integration, « secure animated mode » pour les images).

- **Test** : `pmd_file::tests::apercu_des_svg_pieges_balisage_sans_contenu_actif`
  vérifie le balisage (éléments et adresses permis, rien d'actif) et documente ce qui
  reste : les SVG piégés sont recopiés dans les adresses `data:`. Si `pmd-layout`
  changeait sa façon de les recopier, le test le dirait.
- **Nettoyage côté Rust : fait à l'étape 3** (V1, voir « Défense en profondeur »
  plus bas). Raisonnement de départ : comme `pmd-layout` recopie le contenu
  actif, un nettoyage serait nécessaire si les pages devaient un jour être insérées
  dans le DOM (pour rendre les liens cliquables, par exemple) : remplacer chaque
  adresse `data:image/svg+xml` par une image PNG rendue, ou retirer les éléments et
  attributs actifs des SVG (liste blanche). Il changerait les octets des pages, qui
  ne seraient plus identiques à celles de `pmd svg` (test de fidélité de C4) : à
  décider avec un tel changement d'affichage.

Provenance de `svg-pieges.pmd` : `tests/fixtures/pmd/06-front-matter.pmd` (export de
Celvrite 0.3.0), avec quatre images ajoutées au corps et quatre assets SVG `utf8`
(`svg-script`, `svg-onload`, `svg-foreign`, `svg-external`) qui visent l'hôte
`127.0.0.1:47811` de la vérification ; valide pour `pmd check`.

### Ouvrir et voir un PMD : flux des commandes (V1, V2)

- **Ouverture** : `open_path` (dialogue, argument de lancement, instance unique,
  récents, dépôt) reconnaît un `.pmd` à son extension, sans tenir compte de la casse
  (`is_pmd_path`), et passe par `open_pmd_path` : lecture des octets
  (`fs_ops::read_bytes_known`) ; **garde de taille sur le corps** par une simple
  découpe (`pmd_body_size`), avant toute vérification ou mise en page ;
  `pmd_file::open` ; un refus devient un `AppError` (`pmdNotPmd`,
  `pmdUnsupportedVersion`, `pmdUnreadable`, `invalidEncoding`). Sinon,
  `registry.register_pmd` garde un `PmdDoc` : le fichier découpé (tête, corps,
  queue) et l'état (valide, erreurs, lecture seule). **Le front ne reçoit que le
  corps**, dans `content`, et un champ `pmd` (`PmdInfo` : état, raisons de lecture
  seule, erreurs avec leur ligne du corps et du fichier). Un document Markdown n'a
  pas ce champ (contrat inchangé).
- **Aperçu** : `pmd_preview(docId)` renvoie le nombre de pages et leur taille (points),
  ou `unavailable` avec la raison (`refused`, `invalid`, `layout`, `staleLayout`) et
  les erreurs ; `pmd_page(docId, index)` renvoie une page en SVG (`pmdPageMissing`
  hors limites). La mise en page est calculée **une fois par version du corps**
  (`OnceLock` dans `PmdDoc`) ; un rechargement remplace le `PmdDoc`, donc l'aperçu.
- **Écriture** : `save_file` et `save_file_as` refusent toujours un PMD
  (`pmdNotSavable`) : le corps seul remplacerait le fichier. Un PMD s'enregistre par
  `save_pmd` et `pmd_save_as_*` (étape 4, « Enregistrer un PMD » ci-dessous).
- **Front** : `FileController.adopt` transmet `pmd` à la session
  (`setRestrictions({ rawOnly, readOnly })`) et au `DocumentStore` (`pmd`, `pmdView`).
  `ModeController` force le mode brut sans message et fait de `Ctrl+E` la bascule
  aperçu ↔ brut (`togglePmdView`) ; `switchTo("rich")` est refusé, donc Milkdown
  n'est jamais chargé ni rempli. Un PMD avec `comments` ou `signature` passe
  CodeMirror en lecture seule (`EditorState.readOnly`, `aria-readonly`) et les
  commandes d'édition sont refusées (décision 4) ; les autres se modifient (étape 4).
  `main.ts` (`applyPmd`, appelé par `followActiveDocument`) charge `src/pmd/view.ts` au
  premier PMD (`lazyModule`, contrôlé par `check-bundle`), affiche le bandeau, le
  badge et désactive les commandes sans objet avec leur raison.
- **Vue** : une `<figure>` par page avec un `<img>` vide ; un `IntersectionObserver`
  (marge d'un écran) demande la page à l'approche, la met dans un `Blob`
  `image/svg+xml` et pose l'adresse `blob:`. Le SVG n'est jamais inséré dans le DOM.
  Un compteur de génération écarte les réponses d'un document précédent ; les
  adresses sont révoquées au changement de document. Largeur : points × 96/72 ×
  `--ml-zoom` ; fond blanc quel que soit le thème.

### Enregistrer un PMD (E1 à E3, étape 4)

```
Ctrl+S, sauvegarde auto   FileController.#savePmd : snapshot() → save_pmd(docId, corps)
  Rust save_pmd_entry :
    base = fichier lu ou écrit par Celvrite (PmdDoc) ;
           disque changé depuis (empreinte ≠ known) → version actuelle découpée (E3,
           « Garder ma version »), non découpable → refus diskNotPmd ;
           fichier disparu → recréé avec la tête et la queue lues
    pmd_file::prepare_save(base, corps) : ligne %PMD:, enveloppe, parse, check,
           mise en page (missing-glyph, no-font...), layout réenregistrée
    refus → Refused { reason, problems (ligne du corps) } : rien d'écrit
    sinon pmd_file::open(contenu) (nouvelles parties) → write_known(write_atomic)
          → set_pmd (nouvel aperçu) → Saved { info, layoutRecorded }
  front : Saved → markSaved(marqueur) ; Refused → message + « Enregistrer sous (.md) »
          (Ctrl+S), ou note de la barre d'état (sauvegarde auto, aucune fenêtre)
Enregistrer sous  pmd_save_as_pick (dialogue PMD + Markdown, pertes, jeton)
                  → question des pertes (Markdown) → pmd_save_as_write(jeton, corps)
                  .pmd : prepare_save sur la tête et la queue lues → rebind_pmd
                  .md  : corps seul (LF, sans BOM) → rebind_known : document Markdown
Aperçu modifié    pmd_preview(docId, corps) → PmdDoc::draft : prepare_save puis pages
                  (clé ≠ 0) ; pmd_page(docId, clé, index)
```

- **Règle 1** : le marqueur de `snapshot()` est pris AVANT l'envoi ; un texte tapé
  pendant l'écriture laisse le document « modifié ». Côté Rust, la référence de
  surveillance (`known`) et le `PmdDoc` ne changent qu'après une écriture réussie
  (`write_known`, puis `set_pmd`).
- **Règle 3** : sans modification d'un fichier valide, `prepare_save` rend les octets
  lus (test d'empreinte).
- **Pourquoi relire le disque à chaque enregistrement** : « Garder ma version » ne
  doit pas effacer ce qu'un autre programme a changé hors du corps (métadonnées,
  style, images, `layout` refaite par `pmd record`...). Le corps est celui de
  l'utilisateur ; tout le reste vient de la version actuelle, vérifiée comme les
  autres. Un fichier qui ne se découpe plus n'est jamais écrasé par un mélange :
  refus, « Enregistrer sous » reste possible. Coût : une lecture du fichier par
  enregistrement (quelques centaines de Ko avec les polices).
- **Format d'« Enregistrer sous »** : d'après l'extension choisie, le dialogue natif
  ne disant pas quel filtre a été choisi. `.md` et `.markdown` seulement → Markdown ;
  `.pmd` → PMD ; tout autre nom → PMD, `.pmd` ajouté au nom entier (`notes.txt` →
  `notes.txt.pmd`, `rapport.v2` → `rapport.v2.pmd`, X5 de 0.4.0), sans jamais
  remplacer un fichier qui porterait ce nom complété (`appendedNameExists`). Les pertes viennent de
  l'arbre de `pmd-parser` (`pmd_file::markdown_losses`) ; corps illisible : toutes
  annoncées.
- **Récupération** (`recovery.rs`) : la copie d'un PMD garde le corps, le chemin et
  l'empreinte (comme toute copie). Fichier inchangé et modifiable : rouvert en PMD
  (`register_pmd`), corps récupéré, en mode brut, « modifié » ; sinon le corps devient
  un document Markdown sans titre, et le fichier n'est pas touché.
- **Sauvegarde automatique** (`auto-save.ts`) : refus → `TabAuto.refused` et
  `DocumentState.autoSaveNote` (barre d'état), levés à la modification suivante. Une
  erreur d'écriture garde l'ancien comportement (suspendue jusqu'à un Ctrl+S réussi).
- **Paquet initial** : les phrases des refus sont dans `fr.ts` et `en.ts` (règle de
  `CLAUDE.md`), le code des refus et d'« Enregistrer sous » dans `src/pmd/save-as.ts`,
  chargé à la demande (`MUST_BE_LAZY`).
- **Tests** : `commands::pmd_save_tests` (fichiers écrits passés à `pmd check` et
  `pmd pdf` avec `PMD_BIN`, job `pmd`), `recovery` (copie d'un PMD),
  `pmd_file::fixture_tests::corps_aleatoires_tete_et_queue_inchangees_sauf_layout`,
  `tests/pmd-save-dom.test.ts`.

### Exports d'un PMD ouvert (X1, X2, étape 5)

```
menu « Exporter » (document PMD)        ExportController (doc.pmd())
  PDF  → export_pmd_pdf(docId, corps)   Rust : pmd_pdf_entry → PDF → « Exporter sous »
                                        → ensure_extension(.pdf) → write_pdf (atomique)
  HTML → pmd_export_info(docId, corps)  pertes PMD + `title` → export HTML habituel
                                        → même question des pertes → export_file
  PMD  → sans objet (menu désactivé, décision 9)
```

- **PDF fidèle (décision 13)** : `pmd_file::pdf` suit `pmd pdf` (`d2d8b89`,
  `pmd-cli/src/main.rs`) : fichier valide exigé, section `layout` confirmée puis
  peinte, sinon mise en page, puis `Layout::pdf` (`pmd-layout/src/pdf.rs`) ; octets
  identiques à ceux de l'outil (test sur les 5 exemples de la spécification,
  `demo.pmd`, `form-record.pmd` et des corps modifiés, job `pmd` de la CI).
- **Corps actuel** : un document modifiable passe par `prepare_save` (même
  vérification et mêmes refus que l'enregistrement ; `layout` réenregistrée si le
  corps a changé ou si elle est périmée), en mémoire seulement : rien n'est écrit dans
  le `.pmd`, ni sa référence, ni « modifié », ni les récents ne changent. Le PDF est
  produit AVANT le dialogue : un refus n'en ouvre aucun.
- **Lecture seule** (commentaires, signature) : le corps ne change pas ; le PDF est
  celui du fichier tel qu'il est (`layout` périmée : réenregistrée en mémoire, comme
  `pmd record` puis `pmd pdf`). Ce que montre alors le PDF, d'après `pdf.rs` et
  `LAYOUT.md` 6.9 : le texte des commentaires n'est **pas** imprimé dans les pages ;
  chaque commentaire devient une **note PDF** (texte, auteur, date) placée où il
  s'applique, et un passage cité est surligné (comme `mark`) ; les réponses et les
  commentaires sur tout le document n'ont pas de place sur les pages. La signature
  n'apparaît pas.
- **HTML** : le corps passe par l'export HTML habituel ; `pmd_file::markdown_losses`
  donne les pertes du PMD (images intégrées, directives et champs, attributs, style,
  polices, formulaire, commentaires, signature), ajoutées à la même question
  (`pmd*` dans `LossKind`). Une image `asset:` n'est comptée qu'une fois (perte PMD,
  pas « format non pris en charge »). Titre de la page : `title` des métadonnées s'il
  existe (`pmd_file::meta_title`), sinon le nom du fichier.
- **Binaire** : 8 173 560 octets (fin de l'étape 4) → 8 446 840 (Linux release,
  +273 280 : l'écriture PDF de `pmd-layout` est désormais appelée).

### Défense en profondeur de l'aperçu (V1)

L'affichage en `<img>` suffit dans Chromium (C3). Comme WebKitGTK et WKWebView n'ont
pas été vérifiés, Rust retire en plus le contenu actif **avant** l'envoi au front :

- `pmd_svg::sanitize_page` remplace chaque `href="data:image/svg+xml;base64,…"` d'une
  page par le SVG réécrit ; un SVG illisible devient un SVG vide (rien n'est laissé
  tel quel).
- `sanitize_svg` analyse le SVG avec **`roxmltree`** (DTD refusée, donc pas
  d'entités) et le **réécrit** depuis une **liste blanche** : éléments de dessin et
  primitives de filtre ; `a` et `switch` remplacés par leur contenu ; attributs de
  présentation et de géométrie seulement (aucun `on…`) ; une valeur contenant
  `javascript:`, `vbscript:`, `@import`, `expression(`, une barre oblique inverse,
  `data:` ou un `url(` vers autre chose qu'un `#` est retirée ; un `href` n'est gardé
  que vers `#…` ou une image PNG ou JPEG en `data:` base64. Pas d'expressions
  régulières sur le XML.
- **Pourquoi pas une conversion en PNG** : `resvg` 0.51 ajoutait environ 1,2 Mo au
  binaire et 44 crates, et ne rend pas le texte sans fonctions supplémentaires (et
  leurs polices). `roxmltree` : +67 Ko, une seule dépendance (`memchr`, déjà présente).
- **Conséquence** : une page dont un SVG imbriqué contient des éléments hors liste
  diffère de `pmd svg`. Le test de fidélité de C4 compare la sortie de
  `pmd_file::preview` (avant nettoyage), qui reste identique.
- **Tests** : `pmd_svg::tests` (éléments, attributs, adresses, entités) ;
  `commands::pmd_tests` sur `svg-pieges.pmd` (C3) et `svg-pieges-2.pmd` (animate et
  set vers `javascript:`, `style` avec `url(http…)`, script en CDATA, `svg:script`,
  `use` externe, SVG imbriqué en `data:`, entités DTD) : aucune trace de contenu
  actif dans les pages envoyées au front.

### Compatibilité glibc 2.34 (G1)

Constat de la supervision (essai à blanc de `release.yml`, run 51574289919) : les
`.deb` et `.rpm` construits sur Ubuntu 22.04 exigeaient `hypotf@GLIBC_2.35`, au-delà
de la limite de 2.34 de `check-glibc.sh`. Origine : `read-fonts` (dépendance de
`pmd-layout`) appelle `f32::hypot`, que la bibliothèque standard confie à `hypotf` de
la libm ; glibc 2.35 a donné à `hypotf` **et à `hypot`** une nouvelle version par
défaut (`GLIBC_2.35`, ancienne gestion d'erreur SVID retirée), et l'éditeur de liens
choisit toujours la version par défaut de la machine qui construit. Décision
d'EsyrisX : garder glibc 2.34.

- **Choix** : `-Wl,--wrap=hypotf` (`build.rs`, cibles Linux glibc seulement) renomme à
  l'édition de liens toute référence à `hypotf` en `__wrap_hypotf`, défini en Rust pur
  dans `src-tauri/src/glibc_compat.rs` (sans appel à la libm : `sqrt` est une
  instruction). C'est la piste 1 (définition propre), sous un autre nom.
- **Pourquoi pas `hypot` en `f64`** : il a lui aussi une version par défaut
  `GLIBC_2.35` ; l'appeler recréerait le même problème.
- **Pourquoi pas une définition nommée `hypotf`** : un exécutable qui définit un
  symbole que des bibliothèques partagées du système utilisent (WebKitGTK, cairo...)
  peut le leur imposer (le symbole est exporté et les remplace) ; avec `--wrap`,
  Celvrite ne définit aucun `hypotf` et la libm des autres bibliothèques est intacte.
- **Pourquoi pas `.symver`** : une directive d'assembleur ne vaut que pour le fichier
  objet qui la contient, alors que les appels viennent de `read-fonts` et de la
  bibliothèque standard (code d'autres crates) ; elle dépendrait aussi de
  l'architecture (`GLIBC_2.2.5` sur x86-64, `GLIBC_2.17` sur ARM64).
- **Précision** : calcul identique à glibc 2.35 et suivantes
  (`sysdeps/ieee754/flt-32/e_hypotf.c` : carrés et somme en `f64`, racine, arrondi en
  `f32` ; infini dès qu'un argument est infini, sauf avec un NaN signalant ; NaN
  sinon). Les carrés d'un `f32` sont exacts en `f64`, sans débordement ni sous-normal.
  Vérifié bit pour bit contre la libm (`dlvsym`, version `GLIBC_2.35`) sur les cas
  limites (zéros signés, sous-normaux, `f32::MAX`, infinis, NaN, NaN signalant) et
  sur 200 000 couples aléatoires. Seule différence : `errno` n'est pas mis à `ERANGE`
  en cas de débordement (Rust ne le lit pas) ; un test s'en sert pour prouver que
  `f32::hypot` passe bien par `__wrap_hypotf`.
- **Portée** : tout le binaire Linux glibc (l'application et les tests), y compris un
  futur appel à `f32::hypot` ailleurs ; Windows, macOS et Linux musl ne sont pas
  concernés (rien n'est compilé ni passé à l'éditeur de liens). `#[used]` garde la
  fonction malgré le LTO (aucun appel visible avant le renommage).
- **Risques** : une nouvelle fonction de la libm versionnée après 2.34 dans une
  dépendance future reviendrait de la même façon ; `check-glibc.sh` dans
  `release.yml` reste le contrôle de vérité. En local : `objdump -T` sur le binaire
  release, voir la commande dans `HANDOVER.md`.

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
- **Seuil de taille** : 100 Ko de texte (102 400 caractères, fins de ligne comptées pour un caractère) ; la taille sur le disque peut être un peu plus grande (mesures dans `ROADMAP.md`), simple
  avertissement. Mesuré sur le texte chargé (`markdown.length`, CRLF déjà convertis).
- **Chargement différé vérifié** : un plugin Vite écrit la composition de chaque
  fichier produit, `scripts/check-bundle.mjs` échoue si Milkdown, ProseMirror ou
  remark apparaissent dans le paquet initial (inclus dans `pnpm check`).

## Raccourcis clavier (4.11, 4.13)

Un seul écouteur global, dans `main.ts`, en phase de capture, inscrit APRÈS la protection
R1 (`installReloadGuard`, première instruction de `main()`). Il appelle les mêmes
commandes que l'interface et arrête l'événement (`stopPropagation`) : les éditeurs ne
voient jamais ces touches. Pendant un dialogue d'insertion, il ne fait rien ; dans un
champ de saisie (panneau de recherche), Ctrl+B / I / K sont ignorés. Il ne dépend pas
du mode concentration : tous les raccourcis y restent actifs.

Échap (4.13) est à part : écouteur sur la fenêtre en phase de PROPAGATION
(`installEscapeHandler`, `ui/focus-mode.ts`), donc après les dialogues, menus et le
champ de recherche, qui le traitent et l'arrêtent eux-mêmes ; un Échap déjà traité
(`defaultPrevented`) est ignoré.

| Touche                                   | Celvrite                                                                         | CodeMirror (`defaultKeymap`, `historyKeymap`)                                                                                                                                  | Milkdown (presets)                                        | WebView2 (`browserAcceleratorKeys: false`)                      |
| ---------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | --------------------------------------------------------------- |
| Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Maj+S       | fichier                                                                          | —                                                                                                                                                                              | —                                                         | —                                                               |
| Ctrl+E                                   | bascule de mode                                                                  | —                                                                                                                                                                              | code en ligne (remplacé)                                  | —                                                               |
| Ctrl+B, Ctrl+I, Ctrl+K                   | gras, italique, lien (même chemin que la barre)                                  | Ctrl+I : sélection du nœud parent (remplacé)                                                                                                                                   | Ctrl+B, Ctrl+I (remplacés)                                | —                                                               |
| Ctrl+W                                   | fermer l'onglet (mêmes questions que la croix)                                   | —                                                                                                                                                                              | —                                                         | désactivé                                                       |
| Ctrl+Tab, Ctrl+Maj+Tab                   | onglet suivant / précédent, en boucle                                            | — (`indentWithTab` non installé)                                                                                                                                               | Tab / Maj+Tab dans les listes : non concernés (sans Ctrl) | —                                                               |
| Ctrl+F, Ctrl+H                           | panneau Rechercher / Remplacer                                                   | — (`searchKeymap` non installé : pas de panneau CodeMirror)                                                                                                                    | —                                                         | recherche, historique : désactivés                              |
| Ctrl+plus / moins / 0, Ctrl+molette      | zoom de l'éditeur                                                                | —                                                                                                                                                                              | —                                                         | zoom de la page désactivé (`zoomHotkeysEnabled: false`)         |
| F5, Ctrl+F5, Ctrl+R, Ctrl+Maj+R          | RIEN (R1)                                                                        | —                                                                                                                                                                              | —                                                         | rechargement : désactivé, et intercepté                         |
| Ctrl+Z, Ctrl+Y, Ctrl+Maj+Z               | annuler / rétablir (éditeurs)                                                    | historique                                                                                                                                                                     | historique                                                | —                                                               |
| Maj+Entrée                               | saut de ligne ; rien dans un titre ou une cellule (F2)                           | —                                                                                                                                                                              | saut de ligne                                             | —                                                               |
| Ctrl+Maj+Entrée, Ctrl+Maj+Retour arrière | dans un tableau (mode formaté) : ajouter / supprimer une ligne (5.4)             | —                                                                                                                                                                              | Entrée, Ctrl+Entrée : sortie du tableau (non concernés)   | —                                                               |
| Ctrl+Alt+Entrée, Ctrl+Alt+Retour arrière | dans un tableau (mode formaté) : ajouter / supprimer une colonne (5.4)           | —                                                                                                                                                                              | —                                                         | —                                                               |
| Tab (dernière cellule d'un tableau)      | nouvelle ligne (5.4) ; ailleurs, cellule suivante (Milkdown)                     | —                                                                                                                                                                              | cellule suivante                                          | —                                                               |
| Ctrl+Maj+C                               | copier le bloc de code du curseur (mode formaté, 0.6.0) ; Ctrl+C inchangé        | —                                                                                                                                                                              | —                                                         | inspecteur : désactivé (accélérateurs du navigateur)            |
| Ctrl+Maj+F                               | mode concentration (entrée / sortie, 4.13)                                       | —                                                                                                                                                                              | —                                                         | — (pas un raccourci du navigateur ; touche transmise à la page) |
| Échap                                    | fermer, dans l'ordre : dialogue, panneau de recherche, mode concentration (4.13) | réduit la sélection (`simplifySelection` : sélection multiple ou non vide, par exemple le résultat courant d'une recherche) : traité d'abord, l'Échap suivant passe à la suite | —                                                         | —                                                               |

Autres raccourcis des éditeurs, laissés tels quels (non utilisés par Celvrite) : en
mode brut, Alt+↑ / ↓ (déplacer la ligne), Ctrl+[ / ] (indentation), Ctrl+Maj+K
(supprimer la ligne), Ctrl+Entrée (ligne vide), Ctrl+M (mode Tab) ; en mode formaté,
Ctrl+Alt+0 à 6 (paragraphe, titres), Ctrl+Alt+7 / 8 (listes), Ctrl+Alt+C (bloc de
code), Ctrl+Maj+B (citation), Ctrl+Alt+X (barré). Vérifiés dans
`@codemirror/commands` et `@milkdown/preset-commonmark` / `preset-gfm` installés.

## Pièges connus

Une ligne par piège, avec le fichier à lire avant d'y toucher.

- Blocs de code du mode formaté (0.6.0) : le `dom` de leur vue est `div.ml-code`, plus
  le `<pre>` ; tout élément ajouté hors de `contentDOM` doit être ignoré par
  `ignoreMutation` et `stopEvent`, sinon ProseMirror envoie une transaction (règles 3 et
  4). Lire `rich-copy.ts` et `codeBlockView` (`rich-mermaid.ts`).
- Script des boutons « Copier » de l'export HTML : changer `copyScript` ou un texte
  `codeCopy` (fr ou en) demande de mettre à jour `COPY_SCRIPT_HASHES`
  (`export/copy-script.ts`) ; `tests/export-copy.test.ts` échoue et donne la valeur.
  Sans cela, la CSP du fichier bloquerait le script en silence.

- Mises à jour, Windows : `Update::install` lance l'installateur puis arrête Celvrite
  par `std::process::exit(0)`, sans `CloseRequested` ni `RunEvent::Exit` : les
  questions de fermeture doivent avoir eu lieu AVANT `update_install`, et la fin de
  session de récupération passe par `on_before_exit`. (`src-tauri/src/update.rs`)
- Mises à jour, TLS : les fonctions par défaut du module amènent `ring` (C), et le
  contrôle `cargo clippy --target x86_64-pc-windows-msvc` ne passe plus sous Linux
  (outils et SDK MSVC). Garder `native-tls` hors de Linux. (`src-tauri/Cargo.toml`)
- Mises à jour, confidentialité : la section Privacy du README décrit la requête
  exacte (adresse de `tauri.conf.json`, `User-Agent` de la version épinglée) ; changer
  l'une ou l'autre fait échouer `tests/privacy.test.ts` tant que le README n'est pas
  revu.
- Mises à jour, essai à blanc macOS : sans `createUpdaterArtifacts`, tauri-action
  1.0.1 fabrique lui-même un `Celvrite.app.tar.gz` NON signé ; `release-files.mjs`
  l'ignore sans clé (`UNSIGNED_IGNORED`) et exige l'archive de Tauri et sa `.sig` avec.
  (`scripts/release-files.mjs`)
- Mises à jour, construction locale : `pnpm tauri build` échoue sans clé privée
  (`createUpdaterArtifacts`) ; ajouter `--config src-tauri/tauri.unsigned.json`.
  (`src-tauri/tauri.conf.json`)
- Mises à jour, entrées de `latest.json` : ajouter ou retirer une entrée change ce que
  lisent les formats qui préviennent seulement (`notify_target`) ; garder
  `update-manifest.mjs` (PLATFORMS) et `update.rs` d'accord. (`scripts/update-manifest.mjs`)
- Mises à jour, questions de fermeture : `canCloseWindow` acceptée marque la fenêtre
  fermée ; tout chemin qui n'installe finalement rien doit appeler
  `Workspace.reopenWindow`. (`src/state/updates.ts`)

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
- Le seuil de 100 Ko de texte du mode formaté (102 400 caractères après conversion des
  fins de ligne, pas des octets sur le disque : un fichier CRLF de 102 672 octets peut
  être en dessous, H2) a été mesuré sous WebKitGTK (Linux) ; sous WebView2,
  (avertissement vérifié en recette 2.9). (`src/commands/mode.ts`)
- **`File::open` sur un dossier** : réussit sous Unix (la lecture échoue ensuite), mais
  échoue sous Windows avec `PermissionDenied` (« Accès refusé », os error 5 : ouvrir un
  dossier demande `FILE_FLAG_BACKUP_SEMANTICS`). Un contrôle `metadata().is_file()`
  placé APRÈS l'ouverture n'est donc jamais atteint sous Windows : vérifier le type
  avant d'ouvrir (`fs::metadata`), et garder le contrôle après si le chemin peut
  changer entre les deux. Sous Unix, ouvrir un tube nommé (FIFO) en lecture bloque
  jusqu'à ce qu'un programme y écrive : même vérification. Un élément du chemin qui
  n'est plus un dossier donne `NotADirectory` sous Linux, `NotFound` sous Windows.
  (`src-tauri/src/fs_ops.rs`, `fingerprint_file`, K3)
- Fichier verrouillé par un autre programme (Windows : `PermissionDenied` ou violation
  de partage, os error 32) : l'empreinte est une erreur, la surveillance ne signale ni
  ne retient rien, et la modification est vue à la vérification suivante où le fichier
  est lisible (événement du dossier, activation de l'onglet, retour du focus). Pas de
  nouvelle tentative programmée. (`src-tauri/src/watch.rs`, `disk_state`)
- **Impression depuis la WebView** : WebKitGTK (Linux) ne fait rien sur `window.print()`
  (page ou cadre, constaté dans l'application compilée) ; WKWebView (macOS) non plus.
  Ne jamais annoncer une impression sans `beforeprint`. (`src/export/print-frame.ts`)
- **Garde de navigation et cadres** : sous WebKitGTK, la garde 5.6 voit aussi les
  navigations des `iframe` (refus de `about:srcdoc`, journal « navigation refusée :
  about ») : écrire dans le document vide du cadre plutôt que de le faire naviguer.
  (`src-tauri/src/drop.rs`, `src/export/print-frame.ts`)
- **CSS en texte dans Vitest** : Vitest vide les fichiers CSS ; la feuille de KaTeX lue
  par l'export (`?raw`) est listée dans `vitest.config.ts` (`test.css.include`), sinon
  l'export de test n'a pas de styles de formules. (`vitest.config.ts`)
- **Types de mdast** : `mdast-util-to-hast` ajoute des champs optionnels au type `Data`
  de mdast ; les champs propres à Celvrite sur les formules sont déclarés
  (`declare module "mdast-util-math"`) sinon TypeScript refuse les propriétés en trop.
  (`src/editor/math-markdown.ts`)
- **Export : polices et CSP** : le fichier exporté intègre ses polices en `data:`
  (`?inline`, chaînes écrites dans le fichier) ; l'application ne les charge jamais
  comme police. L'impression utilise les adresses servies par l'application (`?url`).
  (`src/export/katex-fonts.ts`)
- **Changer l'identifiant de l'application** déplace configuration, données, journal ET
  dossier de la WebView (`localStorage`) : prévoir une migration (`migrate.rs`) avant
  toute lecture, et la faire **une seule fois** (marqueur) : une source jamais vidée
  serait sinon recopiée à chaque démarrage (B1). Plusieurs anciens noms : ajouter le
  nouvel ancien identifiant EN TÊTE de `LEGACY` (le plus récent d'abord) et garder
  les autres (N2). (`src-tauri/src/migrate.rs`, `src-tauri/src/lib.rs`)
- **`user-select` sous WebKitGTK** : seule la forme préfixée `-webkit-user-select` est
  lue ; écrire les deux. (`src/styles/main.css`)
- **Hauteur des dialogues** : sans `max-height` et défilement, un dialogue plus haut que
  la fenêtre cache ses boutons (constaté avec « À propos » dans une fenêtre de 720 px).
  (`src/styles/main.css`, `.ml-dialog`)
- **Petits SVG et Vite** : sous 4 Ko, Vite les intègre en `data:` ; `?url&no-inline`
  pour garder un vrai fichier. (`src/ui/brand.ts`)
- **Langue dans les tests** : sous Node et jsdom, `navigator.language` vaut `en-US` ;
  `tests/helpers/language-setup.ts` (chargé par `vitest.config.ts`) fixe le système des
  tests au français. Pour tester l'anglais, poser le réglage dans `vi.hoisted`, avant
  les imports (`tests/i18n-english-dom.test.ts`), ou `vi.resetModules()` puis
  `import()` (`tests/i18n-language-dom.test.ts`). (`src/i18n/index.ts`)
- **Langue du système sous Linux** : WebKitGTK annonce la langue de la locale du
  processus (`LANG`), seulement si cette locale est installée ; sinon `en-US`.
  (`src/i18n/language.ts`)
- **Nouveau texte** : l'ajouter à `fr.ts` ET `en.ts` (le compilateur le rappelle) ; un
  texte avec une valeur est une fonction, et un nombre ou une date passe par
  `toLocaleString` avec la locale du dictionnaire. (`src/i18n/`)
- **Licences des composants tiers** : après tout ajout, retrait ou mise à jour de
  dépendance (JS de production ou crate), `pnpm notices` puis relire le diff ; le
  fichier est installé avec Celvrite (`bundle.resources`) et cité par « À propos ». Une
  crate sans fichier de licence reçoit un texte de référence ; une licence sans texte
  de référence fait échouer le script. (`scripts/third-party-notices.mjs`)
- **`docs/demo.md`** est écrit sous la forme canonique du mode formaté et exclu de
  Prettier : le modifier, puis vérifier `tests/demo-doc.test.ts` (réécriture identique
  après une édition) ; refaire les captures du README s'il change beaucoup.
- **Captures** : page web seule (WebDriver), dossier personnel vide, interface en
  anglais, puis réencodage sans métadonnées (blocs IHDR, IDAT, IEND, testé par
  `tests/readme.test.ts`).
- **Parties chargées à la demande** : ne jamais les importer statiquement (même pour
  un type : `import type` seulement) depuis un module du démarrage ; `check-bundle`
  échoue sinon. Une nouvelle partie à la demande : `lazyModule`, garde contre la double
  ouverture, message `t.loading.failed`, entrée dans `MUST_BE_LAZY`. (`src/ui/lazy.ts`,
  `scripts/check-bundle.mjs`)
- **`main()` reste synchrone** et commence par les gardes R1 et 5.6 (tests) ; le reste
  est dans `startInterface()`, qui attend le langage du mode brut. (`src/main.ts`)
- **Tests et langage du mode brut** : `tests/helpers/raw-language-setup.ts` le charge
  avant chaque fichier ; il n'importe que le chargeur (sans les textes), pour qu'un test
  puisse encore choisir la langue avant ses imports. Après `vi.resetModules()`, un
  éditeur est créé sans langage tant qu'on n'a pas rappelé `loadRawLanguage()`.
- **Mesures de démarrage** : bruit d'environ ±40 ms entre séries sous Xvfb ; comparer
  plusieurs séries, alternées, avant de conclure. (`scripts/measure-startup.mjs`)
- **Tests conditionnels** : Vitest exécute le corps d'un `describe` à la collecte,
  même quand `describe.runIf(false)` ou `describe.skipIf(true)` le saute ; toute
  préparation propre à un système va dans `beforeAll` (F1, 0.1.1 : copie de `/bin/ls`
  qui plantait la CI Windows). Vérifié pour tous les fichiers de tests.
  (`tests/conditional-describe.test.ts`)
- **Publication** : ne jamais donner `tagName`, `releaseName` ou `releaseId` à
  tauri-action (elle publierait elle-même, avec des fichiers en plus) ; une nouvelle
  sorte d'installateur se déclare dans `STABLE_FILES`, dans `tauriFiles` (avec son
  système) ET dans les chemins du job `build`, sinon `build` ou `assemble` échoue. Les étapes de test de `release.yml` doivent rester
  celles de `ci.yml` (test). (`.github/workflows/release.yml`,
  `scripts/release-files.mjs`)
- La version de Rust est figée par `rust-toolchain.toml` (racine), lu par rustup en local
  et par la CI : une nouvelle règle clippy n'arrive qu'en changeant ce fichier, à
  vérifier alors avec clippy Linux et cible Windows (K2). (`rust-toolchain.toml`,
  `.github/workflows/ci.yml`)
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
  éditeur qui l'implémente, à la barre, aux textes (`src/i18n/fr.ts` et `en.ts`) et aux tests ;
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
  en deux et donne aux cellules l'alignement par défaut du schéma (`:-`) ; Celvrite
  construit le tableau lui-même, l'insère après le bloc et met `alignment: null`. Même
  chose pour l'ajout de colonne (`addColumn` puis alignement retiré). Le schéma exige
  une ligne de données : la dernière ne se supprime pas. (`src/editor/rich-commands.ts`)
- Mode formaté, formules : depuis 5.2, nœuds dédiés (`rich-math.ts`) ; le test « aucune
  commande du mode formaté ne produit `\$` » reste en place. (`src/editor/rich-commands.ts`)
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
- Identité de fichier : ne JAMAIS la mémoriser (à l'ouverture ou ailleurs) ;
  l'écriture atomique remplace le fichier et change son inode / numéro de fichier.
  `DocumentRegistry::find_same_file` la recalcule depuis les chemins à chaque appel.
  (`src-tauri/src/registry.rs`)
- Milkdown partagé : un marqueur `snapshot` pris sur Milkdown ne vaut que pendant le prêt
  où il a été pris (`lease`) ; après un changement d'onglet, seul son texte compte. Ne
  jamais appeler `markSaved` de l'instance partagée pour un marqueur d'un autre prêt.
  Les révisions de Milkdown sont croissantes (une égalité ne peut pas venir d'un autre
  onglet), la référence ramenée au texte est une seconde protection. (`src/state/session.ts`)
- Onglet suspendu : son éditeur brut fait foi (contenu recopié depuis Milkdown seulement
  s'il a été édité) ; `snapshot`, `isModified` et l'enregistrement d'un onglet inactif
  passent par lui. (`src/state/session.ts`)
- Dialogues natifs : toujours par la `DialogQueue` (un seul à la fois) ; les écritures,
  elles, n'y passent pas. (`src/ipc/queue.ts`, `src/main.ts`)
- Test par séquences aléatoires : en cas d'échec, rejouer la graine affichée
  (`RANDOM_SEED=n`), la séquence minimale est imprimée. Le modèle ne prédit Ctrl+Z
  qu'à l'intérieur d'un même éditeur (pile vidée à chaque changement d'onglet ou de
  mode). (`tests/workspace-random-dom.test.ts`)
- Rechargement (R1, P0) : F5, Ctrl+F5, Ctrl+R, Ctrl+Maj+R (Cmd sous macOS) et
  « Actualiser » du menu contextuel rechargent la page et perdent les documents non
  enregistrés. Protections :
  - Windows : `"browserAcceleratorKeys": false` dans `tauri.conf.json` (tauri-utils
    2.11.1, `WindowConfig::browser_accelerator_keys` → tauri-runtime-wry 2.14.0
    `with_browser_accelerator_keys` → wry 0.58.2, `src/webview2/mod.rs` :
    `ICoreWebView2Settings3::SetAreBrowserAcceleratorKeysEnabled(false)`). Sans effet
    sous Linux et macOS. Désactive aussi Ctrl+F, Ctrl+P et les autres raccourcis propres
    au navigateur (pas ceux d'édition : copier, coller, annuler).
  - Partout : `installReloadGuard(window)`, PREMIÈRE instruction de `main()` (test qui
    le vérifie) : écouteur `keydown` en capture sur `window`, inscrit avant tous les
    autres, avec `stopImmediatePropagation` ; aussi pendant un dialogue d'insertion.
  - Menu contextuel : supprimé hors des zones de saisie (sous WebKitGTK, il propose
    « Reload » sur la barre d'outils, vu dans l'application compilée) ; dans l'éditeur,
    le menu d'édition reste (couper, copier, coller, orthographe).
  - Tout nouveau raccourci global (étape 2 : Ctrl+F, Ctrl+H, Ctrl+W, Ctrl+Tab) passe par
    l'écouteur de `main.ts`, qui s'exécute APRÈS la protection : ne jamais inscrire un
    écouteur avant elle. (`src/commands/reload-guard.ts`, `src/main.ts`)
- Pas de filet `beforeunload` (R1, étudié et écarté) : on ne peut pas démontrer ici
  qu'il ne bloquerait pas la fermeture normale. Notre fermeture passe par
  `onCloseRequested` (nos questions), puis Tauri détruit la fenêtre ; le comportement
  de `beforeunload` à cette destruction n'est pas documenté de façon uniforme pour
  WebView2 et WebKitGTK, et WebView2 afficherait alors son propre dialogue « Quitter
  le site ? » (non traduit, hors de nos questions), voire une deuxième question après
  la nôtre. Sans pouvoir le vérifier sous Windows, le risque de bloquer ou de doubler
  la fermeture l'emporte, d'autant que les trois protections ci-dessus ferment déjà
  tous les chemins de rechargement connus. À réexaminer seulement avec un essai réel
  sous les trois systèmes.
- Recherche par expression régulière (4.9) : JavaScript ne permet pas d'interrompre
  une regex en cours ; une regex « catastrophique » (`(a+)+$`, `(.*)*x`) sur un gros
  document peut figer l'interface plusieurs secondes, voire plus. Atténuations : en mode
  regex, recherche seulement sur Entrée ou « Suivant » (jamais à la frappe), au plus
  10 000 correspondances comptées et 1 000 surlignées. Risque restant accepté ; un
  calcul dans un Web Worker interruptible serait la vraie solution (non fait).
  (`src/editor/find.ts`, `src/ui/find-panel.ts`)
- Recherche en mode formaté (4.10) : le surlignage passe par un greffon ProseMirror
  (métadonnée de transaction, aucune étape) ; ne jamais l'écrire comme une marque, ce
  serait une édition et le document serait sérialisé. `insertText` de ProseMirror perd
  un lien quand le texte remplacé touche sa fin (marque non « inclusive ») : on remplace
  avec les marques du premier caractère (`replaceRange`). (`src/editor/rich-search.ts`)
- Milkdown partagé et recherche : deux onglets en mode formaté ont la même
  `EditorSearch` ; le panneau compare aussi l'onglet (`scope`) pour relancer la
  recherche. (`src/ui/find-panel.ts`, `src/main.ts`)
- Barre d'état (4.8) : ne jamais compter à chaque frappe ; `contentChanged` ne fait que
  programmer un recalcul (au plus un par 300 ms) sur `statsText()`, qui ne sérialise pas
  le mode formaté. (`src/ui/status-bar.ts`)
- Tests de performance (P3) : toujours `measure` + `expectWithinBudget`
  (`tests/helpers/perf.ts`) : médiane après échauffement, marge en CI ; jamais un seuil
  sur une seule mesure.
- Flash au démarrage ou à l'ouverture (4.12, constaté en recette de la phase 2, non
  reproduit ici) : constats à la lecture du code des versions installées.
  - WebView2 peint un fond par défaut BLANC tant que la page n'est pas dessinée
    (wry 0.58.2 n'appelle `SetDefaultBackgroundColor` que si `backgroundColor` est
    fourni) : éclair blanc en thème sombre au démarrage, au redimensionnement ou au
    retour d'un dialogue natif. Corrigé : fond de la WebView et de la fenêtre aligné
    sur `--ml-bg` à chaque changement de thème (`ui/native-window.ts`).
  - La fenêtre native a son propre fond (souvent noir sous Windows avant le premier
    rendu) : même correction, et fenêtre affichée seulement une fois ce fond posé.
  - Une couleur fixe dans `tauri.conf.json` (`backgroundColor`) ne convient pas : elle
    serait fausse pour l'un des deux thèmes ; Rust ne connaît pas le choix
    (`localStorage`).
    (`src/ui/native-window.ts`, `src/main.ts`, `src-tauri/src/lib.rs`)
- Fenêtre masquée : PAS de `requestAnimationFrame` pour attendre le premier rendu ; une
  vue masquée ne produit aucune image (constaté sous WebKitGTK : la fenêtre n'apparaissait
  qu'avec le filet Rust de 3 s). (`src/ui/native-window.ts`)
- Thème : les variables sombres existent en deux blocs identiques (choix manuel
  `:root[data-theme="dark"]`, et requête média pour l'instant qui précède
  `theme-boot`) ; toute nouvelle couleur va dans le bloc clair et dans les deux blocs
  sombres. `light-dark()` éviterait la copie mais n'existe pas dans le WebKit des macOS
  plus anciens. Les tests vérifient l'égalité des blocs et le contraste.
  (`src/styles/main.css`, `tests/theme-contrast.test.ts`)
- Pas d'`opacity` sur du texte (secondaire, désactivé) : utiliser `--ml-muted` ou
  `--ml-disabled`, sinon le contraste n'est plus vérifiable (un test l'interdit).
  (`src/styles/main.css`)
- `WINDOW_BACKGROUND` (`ui/theme.ts`) doit rester égal à `--ml-bg` de chaque thème
  (test). (`src/ui/theme.ts`)
- Échap n'est PAS dans l'écouteur global en capture : en capture, il passerait avant
  les dialogues et les menus. Il est sur la fenêtre en propagation et ignore un
  événement déjà traité. (`src/ui/focus-mode.ts`)
- Mode concentration : les barres sont masquées par CSS (`#app.is-focus`), jamais
  retirées du DOM ; les écouteurs et l'état restent en place. (`src/styles/main.css`)
- Paramètres : un champ numérique en cours de saisie (« 1 » avant « 18 ») n'est pas
  appliqué (valeur invalide ignorée en direct, refusée à l'enregistrement). Après un
  changement de police ou de taille, un événement `resize` fait remesurer CodeMirror.
  (`src/ui/settings-panel.ts`, `src/main.ts`)
- Dialogue commun (`ui/dialog.ts`) : `setValue` déclenche `onChange` (application en
  direct de « Réinitialiser ») ; les listes (`select`) sont dans le piège à focus.
- Mode d'un document ouvert (G2) : ne JAMAIS attendre une bascule vers le formaté
  avant de décider (elle peut durer : chargement de Milkdown, vue masquée) ; la
  décision se prend sur le contenu, et la bascule commencée avant est annulée par
  le jeton. Toute nouvelle façon d'entrer en mode formaté doit passer par
  `ModeController` (garde `stillWanted` de `setMode`). (`src/commands/mode.ts`,
  `src/state/session.ts`, `tests/startup-open-dom.test.ts`)
- Onglets : ne pas recâbler `ModeController` / `FileController` à la main, ni dans
  `main.ts` ni dans les tests : `createTabFactory` (G3 : la fixture oubliait
  `beforeDocumentLoad`, le cas de l'onglet réutilisé n'était pas testé).
  (`src/state/tab-factory.ts`)
- Journal : n'y écrire que des valeurs simples (modes, tailles, risques, booléens,
  chemins) ; jamais `getMarkdown()` ni un extrait. (`src/ipc/log.ts`)
- Messages d'information : liés au document affiché, retirés au chargement d'un autre
  document et au changement d'onglet (`Notifier.clearInfo`) ; les erreurs restent.
  (`src/ui/notify.ts`, `src/state/tab-factory.ts`)
- Formules, écriture du texte : Milkdown passe ses règles d'écriture par
  `remarkStringifyOptionsCtx`, APRÈS les extensions. Une règle ajoutée par une
  extension remark pour un type que Milkdown définit (`text`, `root`) est donc
  ignorée : envelopper la règle dans ce contexte (`withDollarEscapeRules` enveloppe
  `root`, d'où la dépendance directe à `mdast-util-to-markdown`), comme le fait
  `rich.ts`.
  (`src/editor/math-markdown.ts`, `src/editor/rich.ts`)
- Formules : NE PAS utiliser `remark-math` tel quel : ses règles d'écriture réécrivent
  `$$x$$` en `$x$`, `$ x $` en `$x$`, et ses règles de lecture font de « 5 $ et 10 $ »
  une formule (`$et 10$`). La règle de lecture (Pandoc) est la même à trois endroits
  qui doivent rester d'accord : `isValidInlineFormula` (lecture et écriture) et
  `markliteRereadPass` (`dollar-text.ts`), qui simule l'appariement de micromark :
  dans une formule, `\` n'échappe rien (`$\$5$` se ferme sur le deuxième `$`).
  (`src/editor/math-markdown.ts`, `src/editor/dollar-text.ts`)
- `$` de l'auteur : un `$` porte une marque, donc un texte comme « $5 » tient sur
  deux nœuds texte voisins dans ProseMirror. Une recherche dans le document doit
  parcourir les textes contigus, pas un nœud à la fois (cf. `posOf` des tests). La
  marque n'est pas inclusive : le texte tapé juste après un `$` ne la prend pas.
- `$` dans le texte d'un lien : micromark lit une formule avant le lien (comme le
  code en ligne) ; constat non corrigé, figé par un test (`dollar-escapes-dom.test.ts`).
- Formule relue comme du texte : la suite est relue comme un paragraphe ; les espaces
  de tête (qu'un paragraphe ignore) doivent être remis à la main, sinon « 5 $ et » perd
  un espace. (`phrasingOf`, `src/editor/math-markdown.ts`)
- Formule dans un tableau : la source garde `\|` (échappement GFM) ; KaTeX doit voir
  `|`. (`displaySource`, `src/editor/rich-math.ts`)
- KaTeX : `import("katex")` et sa CSS seulement depuis `rich-math.ts`. Un import
  statique le mettrait dans le fichier du mode formaté (check-bundle échouerait).
  `micromark-extension-math` importe aussi KaTeX (pour sa sortie HTML) ; on n'en
  utilise que la syntaxe, Vite l'écarte (vérifié).
- Polices : ne jamais retirer `assetsInlineLimit` de `vite.config.ts` sans revoir la CSP
  (police intégrée en `data:` bloquée : vu dans l'application). (`vite.config.ts`)
- Coloration : importer lowlight par `lowlight-core.ts` (import nommé) ; importer
  `lowlight` directement dans un `import()` pourrait embarquer `all` ou `common` (190
  ou 37 grammaires). Ajouter un langage : `LANGUAGE_LOADERS` (un `import()` par
  langage) et, si besoin, `ALIASES`. (`src/editor/code-languages.ts`)
- Coloration : la transaction « grammaire chargée » ne porte qu'une méta-donnée ; si
  elle modifiait le document, elle compterait comme une édition (et le Markdown
  serait sérialisé). (`src/editor/rich-code.ts`)
- Bloc de code : `codeBlockSchema` est remplacé à la même place dans le preset par
  `codeBlockWithMeta` (info complète). Ne pas ajouter les deux. (`src/editor/rich.ts`)
- Images (5.5) : l'éditeur formaté est partagé entre onglets, et ProseMirror RÉUTILISE
  une vue d'image dont la cible s'écrit pareil (même texte dans deux onglets, nouveau
  document, chemin changé) : sans précaution, l'image d'un autre document reste
  affichée. Chaque vue retient l'identité de la source qui l'a servie
  (`ImageSource.scope`, la `Map` du cache, remplacée à chaque `clear`) et se relit
  quand elle change (`update`, `onScopeChange` : vidage d'un cache, ou changement
  d'onglet, vérifié une tâche plus tard). (`src/editor/rich-image.ts`)
- Images (5.5) : au chargement d'un fichier, l'éditeur reçoit le contenu (et les
  vues demandent leurs images) AVANT que `store` ne reçoive le `docId`. Le cache de
  l'onglet suit le document qui arrive par `beforeDocumentLoad(content, file)`, pas
  par `store`. (`src/state/tab-factory.ts`, `src/commands/file.ts`)
- Images (5.5) : ProseMirror insère ses propres `img.ProseMirror-separator` autour
  des nœuds en ligne : dans les tests, ne compter que `.ml-image img`.
- Images (5.5) : jamais d'URL `blob:` dans le cache (une URL révoquée par une vue
  casserait les autres) ; toujours une URL par vue. (`src/state/images.ts`)
- Garde de navigation (5.6) : ne JAMAIS l'élargir à toute l'origine de l'application :
  `tauri://localhost/autre` remplace aussi la page (trou vu dans l'application
  compilée). Seules la racine et `index.html`. (`src-tauri/src/drop.rs`)
- Chemins réseau (5.5, 5.6) : refuser sur la cible écrite AVANT tout accès disque ;
  `canonicalize` ouvre le fichier, donc contacte déjà le serveur. Le contrôle après
  `canonicalize` ne couvre que les liens symboliques. (`src-tauri/src/paths.rs`,
  `src-tauri/src/fs_ops.rs`)
- `posAtCoords` (dépôt) : sans mise en page (jsdom), CodeMirror renvoie une position
  sans rapport avec le point ; les tests ne vérifient pas la géométrie.
- Mermaid : ne jamais insérer le SVG dans la page (`innerHTML`, `DOMParser`) : il
  perdrait son isolation (scripts, styles et identifiants mêlés à ceux de
  l'application). Toujours l'image `data:`. (`src/editor/rich-mermaid.ts`)
- Mermaid 13 n'a plus d'option `htmlLabels` (avertissement si on la passe) ; si une
  mise à jour réintroduisait des étiquettes HTML, elles ne s'afficheraient pas dans une
  image sous WebKit : le test « aucun foreignObject » doit rester. (`tests/mermaid-dom.test.ts`)
- Mermaid : une instance par thème (`createMermaid`), jamais `initialize` sur une
  instance partagée entre deux rendus. (`src/editor/mermaid-render.ts`)
- Vue de bloc de code (`codeBlockView`) : elle s'applique à TOUS les blocs de code ;
  pour les autres langages, elle reprend `toDOM` du schéma (coloration et saisie
  inchangées) et se recrée quand le langage change. (`src/editor/rich-mermaid.ts`)
- Vue d'un diagramme : son `stopEvent` prend le `mousedown` (ouverture de la source),
  sinon ProseMirror traiterait aussi le clic. (`src/editor/rich-mermaid.ts`)
- Tableau d'en-tête seul : le schéma de Milkdown exige une ligne de données ;
  `tableEditing` remplit une ligne sans cellules à la première frappe dans le tableau
  (ligne vide écrite sans action de l'utilisateur, corrigé en 5.4). Toute nouvelle
  façon de créer une ligne doit lui donner ses cellules ; une ligne `placeholder` vide
  n'est pas écrite. (`src/editor/rich-table.ts`)
- Nouvelle ligne de tableau : ne pas utiliser `addRow` de ProseMirror (il peut créer
  une ligne d'en-tête : les deux types de ligne de Milkdown ont le même rôle) ;
  `addTableRow` crée un `table_row` aligné sur l'en-tête. (`src/editor/rich-table.ts`)
- Rendu des formules par lots : une vue détruite est retirée de la file ; une vue hors
  du DOM n'est pas rendue. Les tests doivent attendre la file (`pendingFormulas()`).
  (`src/editor/rich-math.ts`)
- Nouvel onglet pendant le démarrage : `applyDefaultMode` d'un NOUVEL onglet attend
  Milkdown. Plusieurs fichiers reçus au démarrage s'ouvrent donc un par un : le
  premier tout de suite (onglet de départ réutilisé, décision G2), les suivants une
  fois Milkdown chargé. Ne pas lancer les ouvertures en parallèle pour « gagner du
  temps » : l'ordre des onglets et la décision de mode en dépendent.
  (`src/commands/launch.ts`, `tests/launch-dom.test.ts`)
- Un signal Tauri émis avant que le front écoute est perdu : tout ce que Rust reçoit
  avant le premier rendu (arguments, `RunEvent::Opened`) doit attendre dans une file
  que le front TIRE (`pending_launch_files`), jamais voyager dans le contenu de
  l'événement. (`src-tauri/src/launch.rs`)
- `tauri-plugin-single-instance` doit rester le PREMIER greffon (le second processus
  se termine pendant l'initialisation des greffons). (`src-tauri/src/lib.rs`,
  `tests/single-instance.test.ts`)
- Sous macOS, un élément de menu prédéfini « Quit » contourne toute question de
  fermeture : ne jamais le remettre (menu par défaut de Tauri compris).
  (`src-tauri/src/menu.rs`, `tests/macos-quit.test.ts`)
- Notre propre écriture ne doit jamais passer pour une modification extérieure :
  l'empreinte de ce qui va être écrit est posée AVANT l'écriture (`write_known`), et
  rien n'est comparé pendant. Ne jamais mettre à jour la référence d'un document
  ailleurs qu'après une écriture réussie ou un contenu réellement chargé
  (`confirm_reload`). (`src-tauri/src/registry.rs`, `src-tauri/src/watch.rs`)
- Dialogues natifs à boutons personnalisés : sous GTK, Échap active le bouton qui a
  la réponse `CANCEL` (le SECOND de `OkCancelCustom`, le TROISIÈME de
  `YesNoCancelCustom`). Une réponse qui perd du travail ne doit jamais être à cette
  place. (`src-tauri/src/commands.rs`, `ask_choice`)
- Une question posée au retour du focus doit avoir une réponse qui ne la repose pas
  au retour du focus suivant (fermer un dialogue rend le focus à la fenêtre).
  (`src/state/file-watch.ts`, « Décider plus tard »)
- Les copies de récupération contiennent le texte des documents : ne jamais les
  journaliser, ni les écrire ailleurs que dans le dossier de données.
  (`src-tauri/src/recovery.rs`)
- glibc des paquets Linux (G1, 0.4.0) : ne pas retirer `-Wl,--wrap=hypotf` de
  `build.rs` ni `KEEP` de `glibc_compat.rs` ; une nouvelle dépendance peut amener une
  autre fonction de la libm versionnée après 2.34 : `objdump -T` sur le binaire
  release, et `check-glibc.sh` dans `release.yml` font foi. (`src-tauri/build.rs`)
- Enregistrement d'un PMD : ne jamais écrire un PMD par `save_file` (le corps seul
  remplacerait le fichier) ; `save_pmd` relit le disque pour « Garder ma version ».
  (`src-tauri/src/commands.rs`, `save_pmd_entry`)
- SVG d'un PMD : `pmd check` ne lit pas les dessins ; seul `pmd pdf` refuse un SVG avec
  du texte ou un dégradé. Toute image SVG passe par `svgDrawable` (0.5.0), qui suit
  `drawing.rs` du commit de `pmd-rs` en cours. (`src/export/svg-drawable.ts`)
- Écriture de droite à gauche (hébreu, arabe) : `pmd-layout` répond `not-implemented`,
  pas `missing-glyph` ; ces caractères ne sont de toute façon pas dans les polices
  (refus par l'écrivain). (`src/export/pmd-writer.ts`)
