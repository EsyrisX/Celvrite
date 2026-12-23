# Export PMD : étude du format existant et conception

Étape 1 de la 0.3.0. Ce document ne contient aucune décision : il prépare celles
d'EsyrisX (section 8). Aucun code d'export PMD et aucune dépendance ne sont ajoutés à
cette étape.

PMD (Portable Markdown, fichiers `.pmd`) est un format **existant**, que Celvrite
n'invente pas : Celvrite exportera vers lui.

## 0. Sources et conventions

Seules des sources officielles sont utilisées. Elles ont toutes pu être consultées le
23/12/2026 :

| Repère | Source                                                                                                                                  | Version consultée                                                     |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [S]    | Spécification, [`SPEC.md`](https://github.com/portable-markdown/spec/blob/aad68c6774784d691399dc9e8d56916895a8176b/SPEC.md)             | « PMD 0.1 », brouillon ; dépôt `spec`, commit `aad68c6` du 20/12/2026 |
| [L]    | Style et mise en page, [`LAYOUT.md`](https://github.com/portable-markdown/spec/blob/aad68c6774784d691399dc9e8d56916895a8176b/LAYOUT.md) | « proposé pour PMD 0.2 », brouillon ; même commit                     |
| [R]    | Implémentation de référence, [`pmd-rs`](https://github.com/portable-markdown/pmd-rs/tree/d2d8b89101725925fecb42447e7e737c010c9bab)      | commit `d2d8b89` du 21/12/2026 (sous-module `spec` = `aad68c6`)       |
| [W]    | Site <https://portablemarkdown.com>                                                                                                     | page d'accueil lue le 23/12/2026                                      |
| [M]    | Mesures faites ici avec `pmd` compilé depuis [R] (Rust 1.100.1, Linux)                                                                  | 23/12/2026                                                            |

Dans la suite, **« Spéc. »** introduit ce que dit une source, avec son repère et sa
section (par exemple [S] 2.1) ; **« Déduction »** introduit ce que nous en concluons
pour Celvrite. Ce qui n'a pas pu être vérifié est écrit comme tel.

Non consultés (hors sources demandées ou inutiles ici) : le dépôt `pmd-web` (lecteur
web) et le dépôt `site`.

État du projet PMD, constaté dans l'historique Git : premier commit de `pmd-rs` le
10/12/2026 (153 commits), de `spec` le 11/12/2026 (42 commits) ; aucune étiquette de
version dans l'un ni l'autre ([R], [S], `git tag` vide).

## 1. Le format

### 1.1 Statut et versions

- Spéc. : « Status: draft. Anything here may change before 1.0. » ([S], en-tête). Le
  site le répète ([W]).
- Spéc. : la version 0.1 définit le conteneur et le dialecte du corps ; les sections
  de style et de mise en page sont définies par [L], « proposé pour 0.2 » ; la section
  de signature est réservée ([S], introduction).
- Spéc. : la première ligne est `%PMD-<major>.<minor>` ([S] 2) ; les fichiers
  d'exemple, qui ont une section de style, commencent tous par `%PMD-0.1` ([S],
  `samples/`).
- Spéc. : la mise en page a son propre numéro, « layout version 1 », distinct de celui
  du format ([L] 1.1).
- Déduction : un fichier `%PMD-0.1` avec une section `%PMD:style` mélange un conteneur
  0.1 et un langage de style encore à l'état de proposition pour 0.2. C'est ce que font
  les exemples officiels et l'outil de référence ; c'est aussi la partie la plus
  susceptible de changer.

### 1.2 Encodage

Spéc. ([S] 1) : UTF-8 **sans BOM** ; fins de ligne **LF** ; un retour chariot n'importe
où est une erreur ; extension `.pmd`.

Déduction : un document Celvrite en CRLF ou avec BOM (conservés à l'enregistrement,
règles de la phase 1) doit être converti à l'export, jamais l'inverse : le document
lui-même n'est pas touché.

### 1.3 Structure du fichier

Spéc. ([S] 2) : après la première ligne, toute ligne qui commence par `%PMD:` est un
marqueur de section ; une section va jusqu'au marqueur suivant. Ordre imposé :

| Marqueur                                  | Obligatoire         | Contenu                                  |
| ----------------------------------------- | ------------------- | ---------------------------------------- |
| `%PMD:meta`                               | oui                 | métadonnées                              |
| `%PMD:body`                               | oui                 | le document (Markdown)                   |
| `%PMD:style`                              | non                 | apparence ([L])                          |
| `%PMD:asset <id> <media-type> <encoding>` | non, répétable      | un fichier intégré                       |
| `%PMD:layout`                             | non                 | position de chaque mot et boîte ([L] 10) |
| `%PMD:form`                               | non                 | valeurs des champs de formulaire         |
| `%PMD:comments`                           | non                 | commentaires des lecteurs                |
| `%PMD:signature <arguments>`              | non                 | réservé                                  |
| `%PMD:end`                                | oui, dernière ligne | rien ; suivi d'un saut de ligne          |

Aucune ligne de contenu ne peut commencer par `%PMD:` : dans le texte on écrit
`\%PMD:` ; dans un bloc de code délimité, une barre oblique inverse de plus est retirée
à la lecture ([S] 2, 3.1 « Code blocks »).

Le plus petit fichier valide fait 4 lignes de structure ([S], `samples/minimal.pmd`) :

```text
%PMD-0.1
%PMD:meta
title: Hello
%PMD:body
# Hello

A single paragraph.
%PMD:end
```

### 1.4 Métadonnées

Spéc. ([S] 2.1) : une entrée `clé: valeur` par ligne ; clé `[a-z][a-z0-9-]*` ; valeur
non vide ; clés répétables, ordre conservé. Clés à sens fixe : `title` (au plus une),
`author` (une par auteur), `date` (`YYYY-MM-DD`, heure facultative avec fuseau), `lang`
(étiquette de langue, forme seule vérifiée), `subject`, `keyword` (une par mot-clé).
Toute autre clé est permise et n'a pas de sens. Validité : `bad-meta` ([S] 4).

Déduction : la section `meta` est obligatoire mais peut, d'après la grammaire, être vide
(aucune clé n'est exigée) ; l'exemple minimal a un `title`. **Non vérifié** : qu'un
fichier sans aucune entrée de méta passe `pmd check` (à tester à l'implémentation).

### 1.5 Corps : différences avec CommonMark et GFM

Spéc. ([S] 3) : le corps est du Markdown CommonMark 0.31.2, plus les tableaux, les
attributs et les directives ; chaque corps a une seule lecture, et là où l'habitude
Markdown produit souvent autre chose que ce que voulait l'auteur, PMD signale une
erreur au lieu de deviner. Points utiles pour Celvrite :

- **Ajouts** : attributs `{#id .classe clé=valeur}` sur les titres, lignes de tableau
  et directives ([S] 3.2) ; directives de bloc `::: nom {…}` / `:::`, de feuille
  `:: nom {…}` et en ligne `:nom[contenu]{…}` ([S] 3.1, 3.3) ; sens fixe seulement pour
  `page`, `field`, `check`, `choice` et `table` ([S] 3.4, 3.5) ; attribut `lang` sur
  tout élément ([S] 3.2).
- **Repris de GFM** : tableaux (avec une barre verticale au début et à la fin de
  **chaque** ligne, sinon `bad-table`), texte barré (`~` ou `~~`), cases des listes
  de tâches `[ ]` / `[x]` ([S] 3.1, 3.6).
- **Absents de 0.1** : notes de bas de page et formules, « lues comme du texte »
  ([S] 3.6) ; liens automatiques étendus de GFM (`www.…` sans chevrons) : non cités par
  [S] 3.3, qui ne connaît que les adresses entre `<` et `>`.
- **Interdits** (fichier non valide, [S] 4) : HTML brut en bloc ou en ligne
  (`raw-html`) ; bloc de code délimité non fermé (`unclosed-fence`) ; définition de lien
  inutilisée ou en double ; image qui n'est pas un asset du fichier
  (`external-image`) ; lien sans schéma qui ne vise pas un identifiant du corps
  (`relative-link`) ; lien `#id` vers un identifiant absent (`unknown-id`).
- **Règles plus strictes que CommonMark** ([S] 3.1) : indentation exacte du contenu
  des éléments de liste, `- - -` toujours une règle, liste ordonnée qui n'interrompt un
  paragraphe que si elle commence à 1, etc. [S] 3.6 précise que tous les exemples de la
  spécification CommonMark sont lus comme CommonMark les lit, sauf les différences
  listées, liste « peut-être incomplète ».
- **Limites** ([S] 5) : imbrication à 32 niveaux au plus (`too-deep`).

Constat ([M]) : `pmd compile` (convertisseur Markdown vers PMD de [R]) **refuse** la
fixture `tests/fixtures/11-emphasis-on-punctuation.md` (« emphasis starts or ends with
punctuation and touches a word there »), c'est-à-dire la forme `entie&#x72;*.*` que le
mode formaté de Celvrite écrit déjà (limite connue de la phase 3).

### 1.6 Styles (sous-ensemble de CSS)

Spéc. ([L] 3) : syntaxe CSS, sous-ensemble **fermé** ; tout ce qui en sort est une
erreur (`bad-style`), jamais ignoré. Sélecteurs : type, classe, identifiant, composés,
descendant, groupes ; pas de pseudo-classes ni d'attributs ([L] 3.2). Propriétés
limitées (polices, tailles, graisse, style, interligne, couleur `#rgb` ou `#rrggbb`,
alignement, retraits, décorations, listes, marges et bordures logiques, largeur, sauts
de page, colonnes ; [L] 3.3). Pas de `display`, pas de `!important`.

Feuille par défaut ([L] 9) : A4, marges 25 mm, 11 pt, interligne 1,4 ; elle ne fixe
**aucune** `font-family` : « A document's style must set one, and must embed the faces
its text uses ».

### 1.7 Pages et marges

Spéc. ([L] 3.6, 3.7) : `@page` fixe `size` (`A4`, `A5`, `letter`, `legal`, paysage ou
deux longueurs) et `margin`, identiques sur toutes les pages ; six boîtes de marge
(`@top-left` … `@bottom-right`) d'une ligne chacune, avec `counter(page)`,
`counter(pages)` et `meta(<clé>)` ; `@page :first` pour la première page ; numérotation
par `page-label`. Unité interne : 1/1000 de point, arithmétique entière ([L] 2, 1).

### 1.8 Polices intégrées

Spéc. ([L] 3.5) : asset `font/ttf` ou `font/otf`, nommé par `@font-face` (`src:
url(asset:<id>)`, famille, graisse, style). Contours TrueType ou CFF seulement ;
police **variable**, collection ou police couleur : erreur (`bad-font`). Correspondance
exacte famille / graisse / style, **jamais de gras ni d'italique synthétisés**
(`no-font`). Repli caractère par caractère dans la liste `font-family` ; aucun glyphe :
erreur (`missing-glyph`). « A compiler **should** subset each font to the glyphs the
document uses. » Aucune police du système, aucune police de repli ([L] 1).

### 1.9 Images intégrées

Spéc. ([S] 2.2, 4 ; [L] 5) : une image est toujours `asset:<id>` ; assets en `utf8` ou
`base64` (alphabet standard, avec remplissage, sauts de ligne ignorés) ; types
d'image : `image/png`, `image/jpeg`, `image/svg+xml` seulement. Taille intrinsèque :
1 pixel = 1 `px` ; profil de couleur et résolution ignorés ; image trop large réduite
à la largeur disponible. « Which SVG features a renderer must support is not yet
specified » ([L] 5).

### 1.10 Tableaux

Spéc. ([S] 3.1 « Tables », 3.5) : tableau GFM avec barres verticales obligatoires aux
deux bouts ; plusieurs lignes d'en-tête possibles ; `\|` pour une barre littérale, aussi
dans le code en ligne d'une cellule. Directive `table` facultative : colonnes typées
(`text`, `number`, `date`), cellules fusionnées (`<`, `^`), formules vérifiées par le
contrôleur (`wrong-value`), légende.

Déduction : Celvrite n'a aucune syntaxe pour les colonnes typées, les fusions ni les
formules ; il n'écrira que des tableaux simples, qui ne perdent rien.

### 1.11 Obligatoire, facultatif, brouillon

| Élément                                      | Statut d'après les sources                           |
| -------------------------------------------- | ---------------------------------------------------- |
| Première ligne, `meta`, `body`, `end`        | obligatoires, PMD 0.1 ([S] 2)                        |
| `style`, assets                              | facultatifs ; style défini par [L], proposé pour 0.2 |
| `layout`                                     | facultatif ; [L] 10, layout version 1                |
| `form`, `comments`                           | facultatifs, PMD 0.1 ([S] 2.3, 2.4)                  |
| `signature`                                  | réservé, non interprété ([S] intro, [W])             |
| Profil SVG, notes, formules, polices couleur | non spécifiés (questions ouvertes [S] 6, [L] 11)     |

## 2. Correspondance avec Celvrite

« Perte » = signalée par la question existante (`losses(source)` de `ExportFormat`,
`src/export/types.ts`), avant toute écriture. Les sortes existantes sont réutilisées
quand elles conviennent ; « nouvelle sorte » = à ajouter à `LossKind` et aux deux
dictionnaires.

| Élément de Celvrite                                                        | Traduction PMD (Spéc. ou Déduction)                                                                                                                                   | Perte ?                                                            |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Titres ATX                                                                 | identiques ([S] 3.1)                                                                                                                                                  | non                                                                |
| Titres soulignés (`===`, `---`)                                            | permis par [S] 3.1 ; Déduction : les réécrire en `#` évite les pièges de lecture                                                                                      | non                                                                |
| Paragraphes, sauts de ligne durs, règles                                   | identiques ([S] 3.1, 3.3)                                                                                                                                             | non                                                                |
| Gras, italique, barré, code en ligne                                       | identiques ([S] 3.3)                                                                                                                                                  | non                                                                |
| Emphase collée à une ponctuation (`entie&#x72;*.*`)                        | refusée par `pmd compile` ([M]) ; Déduction : forme à réécrire (lecture de [S] 3.3 « Emphasis » à confirmer par `pmd check`)                                          | à étudier                                                          |
| Citations, imbriquées                                                      | identiques, 32 niveaux au plus ([S] 3.1, 5)                                                                                                                           | non                                                                |
| Listes à puces et numérotées                                               | identiques, indentation exacte imposée ([S] 3.1)                                                                                                                      | non                                                                |
| Listes de tâches                                                           | case `[ ]` / `[x]` de l'élément ([S] 3.1 « Boxes »)                                                                                                                   | non                                                                |
| Tableaux GFM et alignement                                                 | identiques, barres aux deux bouts obligatoires ([S] 3.1) ; `\|` conservé                                                                                              | non                                                                |
| Blocs de code avec langage                                                 | identiques, chaîne d'info gardée ([S] 3.1)                                                                                                                            | non pour le texte                                                  |
| Coloration du code (écran, HTML)                                           | aucune notion de jeton dans [L] (pas de sélecteur pour une partie d'un bloc)                                                                                          | oui : couleurs (nouvelle sorte, ou simple mention)                 |
| Formules KaTeX `$…$`, `$$…$$`                                              | absentes de 0.1, « lues comme du texte » ([S] 3.6) ; Déduction : soit source gardée en texte (échappée), soit image SVG rendue par KaTeX (voir section 3)             | oui (nouvelle sorte `math`)                                        |
| Diagrammes Mermaid                                                         | aucune notion ; Déduction : bloc de code gardé en texte, ou SVG rendu en asset `image/svg+xml` (profil SVG non spécifié, [L] 5)                                       | oui (nouvelle sorte, ou `diagramError` si invalide)                |
| Images locales PNG, JPEG, SVG                                              | asset `base64` (SVG : `utf8` possible), lues par `read_image` ([S] 2.2, [L] 5)                                                                                        | non                                                                |
| Images locales GIF, WebP, BMP, ICO, AVIF                                   | types non admis ([L] 5)                                                                                                                                               | oui : `unsupportedImage` (ou conversion en PNG, à décider)         |
| Images distantes                                                           | interdites (`external-image`, [S] 4)                                                                                                                                  | oui : `remoteImage` (texte alternatif gardé)                       |
| Images d'un document jamais enregistré, illisibles                         | idem                                                                                                                                                                  | oui : `unsavedImage`, `unreadableImage`                            |
| Liens absolus (`https:`, `mailto:`…)                                       | identiques ; tout schéma est accepté par [S] 4 (« every other target has a URL scheme »)                                                                              | non                                                                |
| Liens dangereux (`javascript:`…)                                           | **valides en PMD** ([S] 4 n'exige qu'un schéma) ; Déduction : refusés par `validateUrl` comme à l'export HTML                                                         | oui : `unsafeLink`                                                 |
| Liens relatifs (`autre.md`)                                                | interdits (`relative-link`, [S] 4)                                                                                                                                    | oui : `relativeLink` (texte gardé)                                 |
| Liens internes `#ancre`                                                    | valides si l'identifiant existe ([S] 4) ; Déduction : poser `{#id}` sur le titre visé (identifiant à la GitHub, comme le fait `pmd compile`, [R] README)              | non si l'ancre est trouvée, sinon `relativeLink` ou nouvelle sorte |
| Liens par référence et définitions                                         | permis, mais une définition inutilisée invalide le fichier ([S] 3.1, 4) ; Déduction : écrire les liens en ligne                                                       | non                                                                |
| Adresses nues (`www.…`, `https://…` dans le texte)                         | non citées par [S] 3.3 ; Déduction : les écrire `<…>` (ce que fait `pmd compile`, [R] README)                                                                         | non                                                                |
| Entités `&copy;` etc.                                                      | identiques ([S] 3.3)                                                                                                                                                  | non                                                                |
| Notes de bas de page                                                       | absentes de 0.1 ([S] 3.6, [L] 11) ; `pmd compile` en fait une directive `footnote` sans sens défini et des liens `#fn-…` ([M])                                        | oui (nouvelle sorte `footnotes`), même avec la directive           |
| HTML brut                                                                  | interdit (`raw-html`) ; texte avec `\<` ([S] 4)                                                                                                                       | oui : `rawHtml`                                                    |
| Front matter                                                               | Déduction : vers `meta` (`title`, `author`, `date`, `keyword`) ; clés libres permises si elles respectent `[a-z][a-z0-9-]*` ; `pmd compile` le fait ([M], fixture 06) | partielle : `frontMatter` pour ce qui ne se traduit pas            |
| Liens wiki `[[…]]`, `#tag`                                                 | texte ([M], fixture 10)                                                                                                                                               | oui : `wikiLinks`                                                  |
| Ligne commençant par `%PMD:`                                               | échappée `\%PMD:` ([S] 2)                                                                                                                                             | non                                                                |
| BOM, CRLF, CR isolés                                                       | retirés, LF ([S] 1)                                                                                                                                                   | non (le document n'est pas modifié)                                |
| Titre du document                                                          | Déduction : `title` = nom du document ou premier titre de niveau 1 (règle de `pmd compile`, [R] README)                                                               | non                                                                |
| Langue                                                                     | `lang` facultatif ([S] 2.1) ; Déduction : ne pas l'écrire (langue inconnue, même choix que M1 pour le HTML)                                                           | non                                                                |
| Caractères hors des polices intégrées                                      | erreur `missing-glyph` à la mise en page ([L] 3.5)                                                                                                                    | oui ou refus (voir section 4)                                      |
| Formulaires, commentaires, renvois de page, formules de tableau, signature | aucune syntaxe dans Celvrite                                                                                                                                          | rien à perdre                                                      |

Constat sur les formules ([M], fixture 13 et `docs/demo.md`) : `pmd compile` garde la
source en texte en échappant les barres obliques inverses, mais `\,` (espace fine de
LaTeX) devient `,` : la barre est lue comme un échappement Markdown avant l'export. Un
exportateur doit partir de la source de la formule, pas du texte lu.

## 3. Options d'implémentation

Aucune n'est retenue ici.

### A. Utiliser `pmd-rs` comme crates Rust

Spéc. et constats ([R]) :

- Licence **MIT** ([R] `LICENSE`, `Cargo.toml` `license = "MIT"`), compatible avec
  celle de Celvrite.
- **Non publié sur crates.io** : `publish = false` dans `Cargo.toml` ; recherche
  `pmd-parser` sur l'API de crates.io le 23/12/2026 : 0 résultat. Dépendance
  `git = "https://github.com/portable-markdown/pmd-rs", rev = "d2d8b89…"` seulement.
- Version `0.1.0` partout, **aucune étiquette**, édition 2024, Rust 1.100.1 figé
  (identique à Celvrite).
- `cargo deny` utilisé par [R] (`deny.toml` : licences MIT, Apache-2.0, Unicode-3.0,
  Zlib ; crates.io seul). Celvrite n'utilise pas `cargo deny` (aucun `deny.toml`, rien
  dans la CI).
- Crates utiles :
  - `pmd-parser` : lecture et validation, **aucune dépendance** ;
  - `pmd-compile` : Markdown vers PMD, dépend de `pmd-parser` et `pulldown-cmark`
    0.13.6, et intègre ses polices (`include_bytes!`, 128 Ko) ;
  - `pmd-layout` (mise en page, PDF, SVG) : `harfrust`, `unicode-linebreak`,
    `unicode-script`.
- Licences supplémentaires embarquées : `pmd-parser` contient la table des entités du
  HTML Standard (CC BY 4.0) et une table Unicode 16.0.0 (Unicode License v3) ([R]
  README, « Licence ») ; les polices de `pmd-compile` sont sous OFL 1.1. À ajouter à
  `THIRD-PARTY-NOTICES.md`.
- Poids mesuré ([M]) : programme Rust minimal compilé avec le profil release de
  Celvrite (`lto`, `opt-level = "s"`, `codegen-units = 1`, `strip`) : 293 584 octets ;
  avec `pmd-parser` (lecture + `check`) : 544 640 (**+245 Ko**) ; avec `pmd-compile` +
  `pmd-parser` : 1 224 064 (**+909 Ko**, polices comprises). Binaire Celvrite actuel :
  environ 9,2 Mo (Linux, phase 7). Mesure sur un programme isolé : le surcoût réel dans
  Celvrite peut différer un peu.

Variantes :

- **A1 : `pmd-compile` tel quel**. Avantages : le format est écrit par le code de
  référence, peu de code chez nous. Risques : il lit le Markdown avec `pulldown-cmark`,
  pas avec la lecture de Celvrite (micromark dans le front, Milkdown) : les pertes
  calculées par Celvrite et ce que fait le compilateur peuvent diverger (formules :
  constat de la section 2) ; ses polices ne couvrent que le latin de base (section 4) ;
  ses images sont lues par chemin, alors que Celvrite impose `read_image` (il faudrait
  passer par sa fonction `Load`, ce que l'API permet : `Sources { style, load }`) ; API
  non stabilisée (aucune version publiée). Coût : faible en code, +0,9 Mo.
- **A2 : seulement `pmd-parser`, comme garde-fou** : Rust valide le fichier produit
  avant l'écriture atomique et refuse d'écrire un fichier non valide (dans l'esprit de
  la règle « refuser plutôt que corrompre »). Se combine avec B. Coût : +245 Ko, aucune
  dépendance transitive.

### B. Écrire notre propre exportateur

- **B1 en TypeScript**, à partir de l'arbre `mdast` déjà produit pour l'export HTML
  (`remark-parse`, `remark-gfm`, règle des formules de Celvrite ; `src/export/render.ts`).
  Avantages : même lecture du Markdown que l'écran et l'export HTML, donc mêmes pertes
  que celles annoncées ; chargé à la demande comme les autres formats ; images par
  `read_image` comme aujourd'hui ; aucune dépendance nouvelle pour le corps. Risques :
  il faut réécrire en syntaxe PMD stricte (échappements, indentation des listes, barres
  des tableaux, identifiants des titres) ; un écart avec le format ne se voit qu'aux
  tests. Coût : le plus élevé en code (un écrivain Markdown strict et ses tests).
- **B2 en Rust**, même principe à partir d'un analyseur Rust : il faudrait une
  deuxième lecture du Markdown, différente de celle du front. Pas d'avantage net sur B1
  identifié ici.
- Dans les deux cas, validation dans les tests par `pmd check` et par un rendu `pmd
layout` ou `pmd pdf` (section 6), éventuellement par `pmd-parser` dans l'application
  (A2).

### C. Autres options étudiées

- **C1 : module WebAssembly `pmd-web`** dans le front. Écarté en pratique : charger du
  WebAssembly demande d'assouplir la CSP (`'wasm-unsafe-eval'`), ce que les règles de
  Celvrite excluent sans justification forte.
- **C2 : lancer la commande `pmd` installée** (programme externe). Écarté : dépend
  d'un outil installé à part, et une nouvelle permission de lancement de processus.
- **C3 : B1 + garde-fou A2** : écriture en TypeScript, validation Rust avant
  l'écriture. C'est la combinaison qui reprend le plus les mécanismes actuels ; elle
  cumule le coût de B1 et +245 Ko.

## 4. Polices

- Spéc. : il faut intégrer les faces utilisées (régulier, et gras et italique là où le
  corps en a), sans synthèse ([L] 3.5, 9) ; polices statiques seulement (pas de police
  variable) ; sous-ensemble recommandé (« should »), sans effet sur la mise en page.
- Ce que fait [R] : Noto Serif (régulier, italique, gras, gras italique) et Noto Sans
  Mono (régulier), sous-ensembles « for Latin text » figés (17,6 à 29,4 Ko par face),
  seules les faces utilisées sont intégrées ; licence **SIL OFL 1.1** (fichier
  `crates/pmd-compile/fonts/OFL.txt`, sans nom de police réservé déclaré). Taille d'un
  `.pmd` d'une page avec régulier et gras : 71 à 72 Ko ([M], fixtures 02 à 10) ;
  `docs/demo.md` avec les 5 faces et une image SVG : 177 604 octets ([M]).
- **Constat bloquant pour un public francophone** ([M]) : ces sous-ensembles ont 206
  caractères (latin de base, Latin-1, quelques ponctuations) ; `pmd compile` refuse un
  texte qui contient `œ` (U+0153), l'espace fine insécable (U+202F), une lettre
  grecque ou un émoji (`missing-glyph`). **`pmd check` ne le voit pas** : le fichier
  est déclaré valide, et c'est `pmd pdf` qui échoue.
- Licence OFL 1.1 (texte du fichier ci-dessus) : la police peut être intégrée et
  redistribuée avec un logiciel ; « The requirement for fonts to remain under this
  license does not apply to any document created using the fonts » : un `.pmd` produit
  par l'utilisateur n'est pas soumis à l'OFL. Un sous-ensemble est une version modifiée,
  permise (pas de nom réservé pour Noto). Déduction : garder la ligne de crédit dans la
  section de style, comme [R].
- Choix possibles (Déduction, à décider) :
  1. les sous-ensembles latins de [R] : petits, mais refus sur `œ` et U+202F ;
  2. faces Noto statiques plus complètes (latin étendu, grec, cyrillique), sous-ensemble
     **par document** à l'export : fichiers petits et couverture large, mais il faut un
     outil de découpe (bibliothèque Rust ou JS, à évaluer, dépendance nouvelle) ;
  3. faces complètes sans découpe : simple, mais plusieurs centaines de Ko par face
     dans chaque fichier (base64 : +33 %, [S] 6 « Binary assets ») ; non mesuré ;
  4. réutiliser les polices déjà livrées par Celvrite : seules celles de KaTeX (OFL)
     le sont, et elles visent les formules, pas le texte courant.
- Dans tous les cas, l'application embarque les polices (binaire ou ressources), ce
  qui augmente l'installateur ; un caractère absent doit être annoncé avant l'écriture
  (nouvelle sorte de perte ou refus), puisque `pmd check` ne le détecte pas.

## 5. Intégration dans l'architecture actuelle

- **Front** : nouvelle implémentation de `ExportFormat` (`src/export/pmd.ts`), une
  ligne dans `src/export/formats.ts` chargée par `import()` comme HTML et PDF (rien dans
  le paquet initial, `check-bundle` à compléter) ; `ExportFormatId` += `"pmd"` ; entrée
  du menu « Exporter » et textes dans `fr.ts` et `en.ts` ; nouvelles sortes de pertes
  dans `LossKind` et `LOSS_ORDER`.
- **Rust** : variante `Pmd` de `ExportFormat` dans `src-tauri/src/export.rs`
  (extension `pmd`, extensions acceptées `["pmd"]`), contrat IPC
  (`src-tauri/ipc-contract.json`) ; écriture par `export_file`, donc dialogue ouvert par
  Rust et **écriture atomique** de `fs_ops.rs`, refus si le fichier choisi est ouvert
  dans un onglet (règles existantes de 6.11). Avec A2 : validation `pmd-parser` avant
  l'écriture, erreur typée nouvelle (`AppError`, aux deux endroits, testée).
- **Sécurité des données** (`CLAUDE.md`) : l'export lit le texte en lecture seule, ne
  modifie ni le document ni son état « enregistré » (test existant de 6.11 à étendre au
  format PMD) ; aucune écriture avant la question des pertes ; aucune permission
  nouvelle (images par `read_image`).
- **Contenu écrit** : le fichier est du texte (UTF-8, LF) ; le modèle actuel
  (`ExportOutput.kind = "file"`, `content: string`) convient, assets en base64 compris.
  Des polices de plusieurs centaines de Ko passées du front à Rust par l'IPC sont
  possibles mais lourdes : alternative, Rust ajoute lui-même les assets de police (à
  décider avec la section 4).
- **Chargement paresseux** : le code d'écriture PMD et d'éventuelles polices côté front
  ne doivent pas entrer dans le paquet initial (comme Milkdown et le rendu HTML).

## 6. Tests prévus

- **Fichiers de référence** : `tests/fixtures/pmd/<nom>.pmd` produits à partir des
  fixtures Markdown existantes (`tests/fixtures/*.md`, `docs/demo.md`) et d'un document
  piégé (lignes `%PMD:`, HTML, `javascript:`, CR, BOM, caractères hors police), comparés
  octet pour octet comme les pages de référence de l'export HTML.
- **Validation par l'outil de référence** : `pmd check` sur chaque fichier de
  référence, **et** `pmd layout` ou `pmd pdf` (le contrôle seul ne voit pas les glyphes
  manquants ni l'absence de police, constaté : [M], `minimal.pmd` passe `check` mais
  `pdf` répond `no-font`).
- **Installation reproductible et épinglée**, vérifiée ici ([M], 46 s, binaire de
  3 136 408 octets) :

  ```sh
  cargo install --git https://github.com/portable-markdown/pmd-rs \
    --rev d2d8b89101725925fecb42447e7e737c010c9bab --locked pmd-cli
  ```

  En CI : un job Linux seulement (le format est du texte, identique sur les trois
  systèmes), avec cache du binaire par empreinte de commit ; ou bien les tests Vitest
  sautent cette vérification quand `pmd` est absent en local (sur le modèle des tests
  conditionnels existants), et la CI l'exige.

- **Tests unitaires** : chaque ligne du tableau de la section 2 (traduction exacte ou
  perte annoncée) ; export sans modification du document (règle 1 et état « modifié ») ;
  côté Rust, extension `.pmd` et, avec A2, refus d'un fichier non valide.

## 6 bis. Constats de l'implémentation (étape 2 bis, 23/12/2026)

- **Caractères d'un identifiant `{#id}`** : la spécification ne les donne pas ([S] 3.2
  dit seulement qu'une valeur sans guillemets n'a ni espaces, ni guillemets, ni
  accolades). L'outil de référence ([R], `crates/pmd-parser/src/attrs.rs`, fonction
  `is_name`) n'accepte qu'un identifiant non vide fait de lettres et chiffres ASCII, de
  `-`, `_` et `:` ; `{#été}` n'est pas lu comme un bloc d'attributs, il reste dans le
  texte du titre, et un lien `#été` devient `unknown-id`. **Question à poser au projet
  PMD** : un identifiant peut-il contenir des lettres non ASCII ? Celvrite écrit en
  attendant des identifiants ASCII (lettres sans accents, chiffres, `-`) et réécrit les
  liens (voir `ARCHITECTURE.md`, « Format PMD »).
- **Profondeur** : [S] 5 fixe 32 niveaux ; [R] (`crates/pmd-parser/src/block.rs`,
  `hold`) compte chaque bloc qui contient des blocs (citation, élément de liste,
  directive de bloc) : 32 citations imbriquées sont acceptées, 33 refusées
  (`too-deep`), vérifié avec `pmd`. Une liste n'est pas un niveau, chacun de ses
  éléments l'est. L'imbrication des éléments en ligne (emphase, liens) est aussi
  bornée à 32 ([R], `inline.rs`), mais sans erreur : au-delà, les marques restent du
  texte.

## 7. Risques

- **Brouillon** : tout peut changer avant 1.0 ([S], [W]) ; le style suit une
  proposition pour 0.2 ([L]) ; projet de deux semaines sans version étiquetée. Un
  changement cassant peut rendre invalides des fichiers déjà exportés, ou exiger une
  mise à jour de Celvrite.
- **Un seul outil** : la seule implémentation est la référence ; pour la mise en page,
  « the reference implementation's output is the tie-breaker » ([L] 11). Aucun second
  lecteur pour confirmer nos fichiers.
- **Suivi des versions** : Celvrite écrirait `%PMD-0.1` (et, avec un style, des règles
  de [L] layout version 1). Déduction : épingler une révision de la spécification
  (commit) et de l'outil de test, l'écrire dans `ARCHITECTURE.md`, et l'afficher à
  l'utilisateur (libellé du menu « PMD 0.1 (brouillon) », notes de version). À chaque
  nouvelle révision : relire le différentiel de `SPEC.md` et `LAYOUT.md`, relancer les
  fichiers de référence.
- **Extension `.pmd`** : déjà utilisée par d'autres formats (dont PageMaker, [S] 6) ;
  Celvrite ne doit pas s'associer à `.pmd` sans décision.
- **Polices** : couverture des caractères (section 4) et taille des fichiers ; erreur
  invisible à `pmd check`.
- **Lien `javascript:` valide en PMD** : notre filtre doit rester actif, le format ne
  protège pas.

## 8. Questions pour EsyrisX

1. Option d'implémentation : A1 (`pmd-compile`), B1 (écrivain TypeScript), C3 (B1 +
   validation `pmd-parser` en Rust), ou autre ?
2. Dépendance Git non publiée sur crates.io (épinglée par commit) : acceptable, ou
   attendre une publication ?
3. Polices : sous-ensembles latins de [R] (refus sur `œ`, U+202F), faces plus complètes
   avec découpe par document (dépendance de découpe à choisir), ou faces complètes ?
   Quelles familles (Noto Serif et Noto Sans Mono comme la référence) ?
4. Formules et diagrammes : source gardée en texte (perte annoncée) ou image SVG
   intégrée (profil SVG non spécifié) ?
5. Images GIF, WebP, BMP, ICO, AVIF : perte annoncée ou conversion en PNG ?
6. Notes de bas de page : perte simple, ou directive `footnote` comme `pmd compile`
   (sans sens défini par la spécification) ?
7. Style : écrire une section de style (apparence, page A4, police) ou seulement le
   corps et les assets ? Faut-il proposer la taille de page (A4, lettre) ?
8. Affichage de la version : libellé « PMD 0.1 (brouillon) » dans le menu et
   avertissement dans les notes de la 0.3.0 ?
9. Validation en CI par `pmd check` et `pmd pdf`, avec l'outil épinglé et compilé dans
   un job Linux : d'accord ?
