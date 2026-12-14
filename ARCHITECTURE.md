# ARCHITECTURE

Organisation technique de MarkLite. Les éléments marqués **(prévu)** n'existent pas
encore dans le code : ils décrivent la cible validée pour les phases suivantes.

## Vue d'ensemble

```
┌──────────────────────── WebView (TypeScript) ────────────────────────┐
│  main.ts  ──►  FileController  ──►  ipc (seul point d'appel invoke)  │
│     │               │                                                │
│     │               ├──► EditorAdapter (raw: CodeMirror,             │
│     │               │                   rich: Milkdown (prévu))      │
│     │               └──► DocumentStore (métadonnées, pas le texte)   │
│     └── ui/ (titre, erreurs, notifications)   i18n/ (tous les textes)│
└───────────────────────────────┬──────────────────────────────────────┘
                                │ invoke (JSON)
┌───────────────────────────────▼──────────── Rust (Tauri 2) ──────────┐
│  commands.rs ──► fs_ops.rs ──► document.rs (pur)     error.rs        │
│      └──► registry.rs (DocId -> chemin, état Tauri)                  │
│  dialogues natifs (tauri-plugin-dialog), aucun accès disque côté JS  │
└──────────────────────────────────────────────────────────────────────┘
```

## Arborescence

```
src/
  main.ts              assemblage : interface, raccourcis, titre, fermeture
  editor/types.ts      contrat EditorAdapter commun aux éditeurs
  editor/raw.ts        mode brut (CodeMirror 6)
  editor/rich.ts       (prévu, phase 2) mode formaté (Milkdown), chargé par import()
  state/document.ts    DocumentStore : docId, chemin affiché, fin de ligne, BOM, modifié, mode
  commands/file.ts     FileController : nouveau, ouvrir, enregistrer, confirmation
  commands/shortcuts.ts  correspondance touches -> commandes
  ipc/index.ts         types et appels des commandes Rust (FileApi)
  ui/                  titre de fenêtre, messages d'erreur, bandeau de notification
  i18n/fr.ts           tous les textes de l'interface
  styles/main.css      variables de thème et mise en page
src-tauri/src/
  lib.rs               construction de l'application, enregistrement des commandes
  commands.rs          commandes exposées au front (+ test du contrat IPC)
  registry.rs          DocumentRegistry : identifiant de document -> chemin
  fs_ops.rs            lecture, écriture atomique
  document.rs          décodage UTF-8, BOM, fins de ligne (sans E/S)
  error.rs             AppError, sérialisé en { kind, path, detail? }
src-tauri/ipc-contract.json  contrat des commandes (noms, arguments), vérifié TS + Rust
tests/                 tests Vitest (Node ; jsdom pour raw-editor-dom.test.ts seulement)
```

## Responsabilités

| Module           | Rôle                                                                             | Ne doit pas                             |
| ---------------- | -------------------------------------------------------------------------------- | --------------------------------------- |
| `document.rs`    | Octets <-> texte, BOM, LF / CRLF                                                 | Faire des E/S                           |
| `fs_ops.rs`      | Lire, écrire de façon atomique                                                   | Connaître Tauri                         |
| `commands.rs`    | Dialogues natifs, validation, délégation                                         | Contenir de la logique métier           |
| `registry.rs`    | Associer un `DocId` aux chemins obtenus par Rust                                 | Accepter un chemin venant du front      |
| `ipc/`           | Typage et appel des commandes Rust                                               | Être contourné par un `invoke` ailleurs |
| `FileController` | Enchaînement des opérations fichier, confirmations, verrou anti double opération | Connaître CodeMirror ou Milkdown        |
| `EditorAdapter`  | Contenu, historique, état modifié de l'éditeur actif                             | Faire des appels IPC                    |
| `DocumentStore`  | Métadonnées observables du document                                              | Stocker le texte complet                |

## Flux principaux

**Ouvrir** : `FileController.open` -> confirmation si modifié -> `open_file_dialog`
(Rust affiche le dialogue, lit, décode, inscrit le chemin dans le registre, renvoie un
`docId`, le chemin pour affichage, le contenu normalisé en `\n`, la fin de ligne et le
BOM) -> `editor.load` (nouvel historique, considéré comme enregistré) -> store ->
`release_document` sur l'ancien `docId`.

**Enregistrer** : `editor.snapshot()` renvoie `{ content, marker }` -> `save_file(docId)`
-> Rust retrouve le chemin dans le registre (sinon `unknownDocument`), réencode (fin de ligne + BOM d'origine) et écrit de façon atomique ->
`editor.markSaved(marker)`. Si l'utilisateur a tapé pendant l'écriture, le document
reste marqué modifié. Sans `docId` (jamais enregistré) : `save_file_as`, qui n'associe le
chemin au document qu'après une écriture réussie et conserve l'identifiant existant.

**Fermer** : `onCloseRequested` -> `FileController.canClose` -> si une opération est en
cours, attente de sa fin -> dialogue à trois choix côté Rust. Plusieurs demandes
rapprochées partagent la même réponse. Toute erreur refuse la fermeture.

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

## Cible pour la phase 2 (prévu, à valider)

Objectif : ajouter Milkdown sans fragiliser CodeMirror ni la sécurité des données.

- **Référence enregistrée commune** : la session du document garde le Markdown
  enregistré (chaîne) et la révision de chaque éditeur au moment de l'enregistrement.
  L'état « modifié » ne dépend plus d'un objet propre à CodeMirror.
- **Contrat d'éditeur élargi** (esquisse) :
  - `getMarkdown()` : le mode formaté renvoie la source d'origine telle quelle tant
    qu'aucune édition n'a eu lieu ;
  - `setMarkdown(markdown, { resetHistory })` : remplace le contenu **sans** le marquer
    enregistré (utilisé pour les bascules) ;
  - `revision` : compteur incrémenté à chaque modification réelle ;
  - `onChange(cb)` qui accepte plusieurs abonnés et renvoie une fonction de désabonnement ;
  - position du curseur approximative (`getCursorHint` / `setCursorHint`) ;
  - `load`, `snapshot` et `markSaved` restent disponibles pour ne pas casser la phase 1.
- **Deux instances vivantes** : CodeMirror n'est pas détruit en passant en mode formaté,
  il est masqué. Si rien n'a été modifié en mode formaté, le retour en brut retrouve
  l'état exact (texte, historique d'annulation, curseur).
- **Fidélité** : bascule sans édition = aucun octet modifié ; bascule avec édition =
  sérialisation complète avec normalisations documentées et testées.
- **Chargement différé** : `import("./editor/rich")` au premier Ctrl+E, avec indicateur
  de chargement. Vérification dans les tests de build que le paquet initial ne contient
  pas Milkdown.
