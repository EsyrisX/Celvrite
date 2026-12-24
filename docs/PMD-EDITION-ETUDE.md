# Modifier les fichiers PMD : étude

Étape 1 de la 0.4.0. Ce document ne contient aucune décision : il prépare celles
d'EsyrisX (section 10). Aucun code de fonctionnalité et aucune dépendance ne sont
ajoutés à cette étape. Les essais ont été faits hors du dépôt ; leurs résultats sont
écrits ici.

Objectif décidé par EsyrisX le 24/12/2026 : ouvrir un fichier `.pmd` et le modifier.
Au départ, seul le **corps** se modifie, en **mode brut** ; le reste du fichier reste
**intact, octet pour octet** ; à l'enregistrement, seul le corps est réécrit, et le
fichier est vérifié avant l'écriture.

Suite de [`PMD-ETUDE.md`](PMD-ETUDE.md) (étude de l'export, 0.3.0), dont les
conventions sont reprises.

## Décisions (24/12/2026)

EsyrisX a répondu aux questions de la section 10 le 24/12/2026 : voir `ROADMAP.md`,
« 0.4.0 », « Décisions d'EsyrisX ». Le texte de l'étude n'est pas réécrit ; trois
réponses s'écartent de ses recommandations : la section `layout` est **réenregistrée**
par `pmd-layout` (et non retirée, question 3), les caractères absents des polices sont
vérifiés **exactement** par `pmd-layout` (et non par l'union des `cmap`, question 5),
et une décision nouvelle ajoute un **aperçu page par page** en SVG à la 0.4.0. Le
découpage de la section 9 est remplacé par celui de la ROADMAP.

## 0. Sources et conventions

| Repère | Source                                                                                                                                  | Version consultée                                      |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [S]    | Spécification, [`SPEC.md`](https://github.com/portable-markdown/spec/blob/aad68c6774784d691399dc9e8d56916895a8176b/SPEC.md)             | « PMD 0.1 », brouillon ; commit `aad68c6`              |
| [L]    | Style et mise en page, [`LAYOUT.md`](https://github.com/portable-markdown/spec/blob/aad68c6774784d691399dc9e8d56916895a8176b/LAYOUT.md) | « proposé pour PMD 0.2 », brouillon ; même commit      |
| [E]    | Exemples de la spécification, `samples/` (5 valides, 23 invalides)                                                                      | même commit                                            |
| [R]    | Implémentation de référence, [`pmd-rs`](https://github.com/portable-markdown/pmd-rs/tree/d2d8b89101725925fecb42447e7e737c010c9bab)      | commit `d2d8b89` (celui de l'export 0.3.0 et de la CI) |
| [M]    | Essais faits ici avec `pmd` compilé depuis [R] (Rust 1.100.1, Linux), et un prototype jetable de découpe (Python, hors du dépôt)        | 24/12/2026                                             |
| [C]    | Code de Celvrite                                                                                                                        | `main` = `a588d50` (0.3.0)                             |

**« Spéc. »** introduit ce que dit [S] ou [L] (avec la section), **« Outil »** ce que
fait [R] (avec le fichier) ou ce qu'a montré un essai [M], **« Déduction »** ce que nous
en concluons pour Celvrite. Ce qui n'a pas pu être vérifié est écrit comme tel.

État des sources le 24/12/2026 : la spécification n'a pas changé depuis `aad68c6`.
`pmd-rs` a **22 commits de plus** que `d2d8b89` (dernier : `19c7a36` du 23/12/2026),
dont des changements dans `pmd-parser` (`inline.rs`, `table.rs`, `recorded.rs`) ; toujours
`publish = false`, version `0.1.0`, aucune étiquette. Cette étude s'appuie sur
`d2d8b89` ; les commits suivants n'ont pas été relus en détail.

## 1. Anatomie d'un `.pmd` existant

### 1.1 Enveloppe

- Spéc. ([S] 1) : UTF-8 **sans BOM** ; fins de ligne LF ; « un retour chariot n'importe
  où dans le fichier est une erreur ».
- Spéc. ([S] 2) : première ligne `%PMD-<majeure>.<mineure>`. Ensuite, **toute ligne qui
  commence par `%PMD:` est un marqueur de section, où qu'elle soit** ; le contenu d'une
  section est fait des lignes entre son marqueur et le suivant. Ordre imposé : `meta`
  (obligatoire), `body` (obligatoire), `style`, `asset …` (répétable), `layout`,
  `form`, `comments`, `signature …`, puis `end` (obligatoire, dernière ligne, suivie
  d'un saut de ligne).
- Spéc. ([S] 2) : « aucune ligne de contenu ne peut commencer par `%PMD:` » ; dans le
  corps on écrit `\%PMD:`.
- Outil ([R] `container.rs`, `Sections::next` et `parse`) : la découpe cherche
  `"\n%PMD:"` sans lire le contenu des sections ; erreurs `bad-header`,
  `unsupported-version` (tout sauf 0.1), `carriage-return`, `section-order`,
  `unknown-section`, `bad-marker` (argument sur un marqueur qui n'en prend pas),
  `missing-end`, `bad-end` (pas de saut de ligne final), `trailing-data` (quelque chose
  après `%PMD:end`), `duplicate-asset`, `bad-asset`.
- Outil ([M]) : un fichier avec BOM et un fichier en CRLF sont refusés tous deux par
  `bad-header` (la première ligne n'est plus `%PMD-0.1` exactement) ; `%PMD-0.2` et
  `%PMD-1.0` par `unsupported-version`.
- Outil ([R] `container.rs`) : le contenu d'une section ne comprend pas le saut de
  ligne qui précède le marqueur suivant. Conséquence ([M]) : `%PMD:body\n%PMD:end\n` et
  `%PMD:body\n\n%PMD:end\n` ont **le même contenu** (vide) pour le lecteur, mais pas les
  mêmes octets.
- Déduction : un éditeur ne doit pas reconstruire le fichier à partir des contenus que
  donne le lecteur ; il doit garder les **octets bruts** de chaque partie (section 2).

### 1.2 Ce que chaque section peut contenir

| Section     | Ce qu'elle peut contenir                                                                                                                                                                                                      | Source       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `meta`      | lignes `clé: valeur` ; clés `[a-z][a-z0-9-]*`, répétables, ordre gardé ; sens fixé pour `title`, `author`, `date`, `lang`, `subject`, `keyword` ; toute autre clé permise, sans sens                                          | [S] 2.1      |
| `body`      | Markdown (CommonMark 0.31.2 avec les écarts de [S] 3.6), tableaux GFM, attributs `{#id .classe clé=valeur}`, directives de bloc (`:::`), directives feuilles (`::`), directives en ligne (`:nom[…]{…}`), définitions de liens | [S] 3        |
| `style`     | sous-ensemble de CSS ; les polices sont des `@font-face` vers `asset:`                                                                                                                                                        | [L] 3        |
| `asset`     | `%PMD:asset <id> <type> <codage>` ; id `[a-z0-9][a-z0-9._-]*` ; codage `utf8` (texte tel quel, par exemple un SVG) ou `base64`                                                                                                | [S] 2.2      |
| `layout`    | enregistrement de la mise en page (pages, mots, boîtes), **copie d'un résultat**, jamais une source                                                                                                                           | [L] 10       |
| `form`      | valeurs des champs de formulaire, `nom: valeur`                                                                                                                                                                               | [S] 2.3      |
| `comments`  | directives `comment` (texte des commentaires), dans la syntaxe du corps ; attributs `by`, `date`, `at` (**numéro de ligne du corps**), `quote`, `re`                                                                          | [S] 2.4      |
| `signature` | réservée : « un lecteur garde son texte et ne l'interprète pas »                                                                                                                                                              | [S] intro, 2 |

Directives qui ont un sens dans le corps ([S] 3.4, 3.5) : `:page{of=…}` (renvoi de
page), `:field`, `:check`, `:choice` (champs de formulaire), `::: table` avec
`:: column` (colonnes typées, cellules jointes, **formules** vérifiées par l'outil).
Toute autre directive est permise et sans sens (`figure`, `note`, `page-break` dans
[E]).

### 1.3 Ce qu'on trouve dans les fichiers réels

| Origine                                                       | Sections présentes                                                       | Particularités du corps                                                          |
| ------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Celvrite 0.3.0 ([C], `tests/fixtures/pmd/`)                   | `meta`, `body`, `style`, `asset` (polices, images)                       | titres ATX, `{#id}` seulement sur les titres visés par un lien, aucune directive |
| `pmd compile` ([M], corpus de Celvrite compilé : 27 fichiers) | `meta` (`title`), `body`, `style`, `asset`                               | Markdown réécrit par le compilateur                                              |
| `article.pmd`, `invoice.pmd` ([E])                            | `meta`, `body`, `style`, `asset`                                         | `invoice` : `::: table`, colonnes typées, cellules jointes, **formules**         |
| `form.pmd` ([E])                                              | `meta`, `body`, `style`, `asset`, **`form`**                             | champs `:field`, `:check`, `:choice`                                             |
| `report.pmd` ([E])                                            | `meta`, `body`, `style`, `asset` (dont un SVG en `utf8`), **`comments`** | directives `figure`, `note`, `page-break`, `:mark[…]`, attributs                 |
| `pmd record` ([M], sur `form.pmd`)                            | les mêmes plus **`layout`** (110 lignes ajoutées, +3 281 octets)         | inchangé                                                                         |
| Fichier écrit à la main                                       | n'importe lesquelles dans l'ordre imposé, `signature` comprise           | n'importe quoi de [S] 3                                                          |

Lignes `%PMD:` échappées ([S] 3.1, « Code blocks ») : dans un bloc de code clôturé,
une ligne qui commence par des barres obliques inverses puis `%PMD:` en perd une
(`\%PMD:end` montre `%PMD:end`). Dans un bloc de code indenté, une telle ligne ne peut
pas exister. Dans le texte, `\%PMD:` est un échappement ordinaire. Outil ([M]) : un
corps contenant `\%PMD:end` en texte, dans un bloc clôturé, et `%PMD-…` en tête de
ligne (qui n'est pas un marqueur) est valide.

Non vérifié : des `.pmd` écrits par d'autres logiciels que [R] et Celvrite (aucun connu
le 24/12/2026).

## 2. Découpe fiable du fichier

### 2.1 Ce qu'il faut isoler

Déduction : le fichier se coupe en trois suites d'octets :

- **tête** : du début jusqu'à la fin de la ligne `%PMD:body` comprise ;
- **corps** : de là jusqu'au début de la ligne de marqueur suivante (vide, ou terminé
  par `\n`) ;
- **queue** : du marqueur suivant jusqu'à la fin.

Le texte montré dans l'éditeur est le corps **tel quel** (avec son dernier `\n`, comme
pour un fichier `.md` qui finit par un saut de ligne). À l'enregistrement : tête +
corps + queue, en ajoutant un `\n` final au corps s'il n'est pas vide et n'en a pas
(sinon le marqueur suivant se collerait à la dernière ligne).

### 2.2 Options

| Option                                                           | Principe                                                                                                                  | Risques                                                                                                                                                        | Coût                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| **D1. Découpe de l'enveloppe seule** (Rust, sans dépendance)     | chercher `\n%PMD:body\n` puis le marqueur suivant, comme [R] `Sections::next`                                             | ne dit rien de la validité : un fichier mal formé ailleurs (section inconnue, `end` absent) serait découpé quand même ; aucune vérification à l'enregistrement | ~100 lignes, aucun poids |
| **D2. `pmd-parser` pour tout**                                   | lire avec `parse`, prendre la position du corps dans l'arbre                                                              | l'arbre donne des numéros de ligne et des contenus, pas les octets bruts (section 1.1) : il faudrait de toute façon recouper les octets                        | dépendance (voir 2.3)    |
| **D3. D1 pour couper, `pmd-parser` pour vérifier** (recommandée) | D1 donne tête, corps, queue ; `parse` + `check` valident le fichier à l'ouverture et le fichier assemblé avant l'écriture | deux lectures de la même règle : D1 doit couper exactement comme [R] (test : les deux donnent le même numéro de ligne de début du corps sur tout le corpus)    | D1 + dépendance          |

Outil ([M], prototype jetable de D1 sur 54 fichiers : 18 de Celvrite, 27 de
`pmd compile` (4 documents du corpus refusés par le compilateur : 3 images absentes,
1 emphase collée à une ponctuation), les 5 exemples valides de [E], le fichier enregistré par `pmd record`, 3
pièges écrits à la main) : **54 sur 54** redonnent les mêmes octets après découpe puis
assemblage, et, après l'ajout d'un paragraphe au corps, la tête et la queue du fichier
modifié sont identiques à celles de l'original. Tous restent valides pour `pmd check`,
sauf celui qui a une section `layout` (`stale-layout`, section 4.8).

### 2.3 La dépendance `pmd-parser`

- Outil ([R] `Cargo.toml`) : `publish = false`, licence MIT, **aucune dépendance**,
  12 187 lignes (`crates/pmd-parser/src`). Contient la table des entités du HTML
  Standard (CC BY 4.0) et une table Unicode 16.0.0 (Unicode License v3) ([R] README).
- Poids ([M], déjà mesuré à la 0.3.0, programme minimal, profil release de Celvrite) :
  +245 Ko pour `parse` + `check`.
- Manières de l'ajouter :
  - **git épinglé** : `pmd-parser = { git = "https://github.com/portable-markdown/pmd-rs", rev = "d2d8b89…" }`.
    Reproductible avec `Cargo.lock` et `--locked` ; dépend de la disponibilité de
    GitHub à la construction (déjà le cas pour l'outil `pmd` de la CI). Mise à jour :
    changer `rev`, relire le diff.
  - **copie dans le dépôt** (`src-tauri/vendor/pmd-parser/`) : construction sans
    réseau, mais 12 000 lignes à suivre à la main, et les licences des tables à
    reprendre ; l'historique de l'auteur se perd.
  - **réécrire un lecteur** (Rust ou TS) : contraire au but (le code de référence fait
    foi), et coûteux.
- Déduction : git épinglé au **même commit que l'outil de la CI** (`d2d8b89`), pour que
  ce que l'application accepte soit ce que la CI vérifie. Une mise à jour change les
  deux ensemble.

## 3. Fidélité

### 3.1 Règles

- Ouvrir puis enregistrer **sans modification** redonne les **mêmes octets** (règle 3
  de `CLAUDE.md`, appliquée au PMD).
- Après une modification, **seuls les octets du corps** changent (sauf la section
  `layout`, voir 4.8, si EsyrisX choisit de la retirer).

### 3.2 Comment le garantir

1. Lecture : octets lus par Rust, UTF-8 vérifié (règle 6, déjà en place dans
   `document.rs`). **Aucune normalisation** : pas de BOM à retirer ni de CRLF à
   convertir, puisque [S] 1 les interdit et que le fichier est alors refusé
   (section 5). Le chemin actuel des `.md` (mémoriser BOM et fins de ligne, puis les
   restituer) ne s'applique pas.
2. Découpe D1 ; la tête et la queue restent en mémoire **côté Rust** (dans
   `DocumentRegistry`, avec l'empreinte du fichier lu), jamais envoyées au front : le
   front ne reçoit que le corps.
3. Enregistrement : le front envoie le corps ; Rust assemble, puis vérifie :
   - **invariant d'enveloppe** : redécouper le fichier assemblé redonne exactement la
     même tête et la même queue (sinon le corps contient une ligne `%PMD:`, voir 4.1) ;
   - `pmd_parser::parse` puis `check` sans erreur (sections 4 et 5) ;
   - puis écriture atomique (`fs_ops::write_atomic`, règle 2), et seulement alors
     « enregistré » (règle 1).
4. Sans modification, le corps envoyé est le corps lu : l'assemblage redonne les octets
   lus (la vérification passe donc toujours, sauf fichier ouvert malgré des erreurs,
   section 5).

### 3.3 Comment le tester

- Rust, pour chaque fichier de référence :
  `assemble(decoupe(f)) == f` octet pour octet ; corps modifié (ajout, suppression,
  vidage) : tête et queue inchangées, et le résultat valide pour `pmd-parser` ; même
  ligne de début du corps pour D1 et pour `pmd-parser`.
- Fichiers de référence, dans `tests/fixtures/pmd-edit/` :
  - les nôtres (`tests/fixtures/pmd/`, déjà là) ;
  - ceux de `pmd compile` : produits **une fois** et versionnés, avec leur provenance
    (commande, commit de l'outil), pour ne pas dépendre de l'outil à chaque test ;
  - les exemples valides et invalides de [E] (licence MIT de la spécification ;
    polices Noto sous OFL 1.1, notice déjà présente) ;
  - un fichier avec `layout` (`pmd record`), un avec `signature` ;
  - des pièges : corps vide, corps d'une ligne vide, `\%PMD:` en texte et dans un bloc
    clôturé, `%PMD-0.1` en tête de ligne du corps, corps sans saut de ligne final,
    asset `utf8` qui ressemble à du Markdown, `meta` vide, BOM, CRLF, CR isolé, octets
    non UTF-8, `end` manquant, données après `end`.
- Test aléatoire (comme celui des onglets, 4.3) : corps tirés au hasard sans ligne
  `%PMD:` : invariants ci-dessus ; avec une telle ligne : toujours refusé.
- CI : le job `pmd` existant passe aussi `pmd check` sur les fichiers écrits par les
  tests (section 8).

## 4. Ce que l'utilisateur peut casser en modifiant le corps

Outil ([M]) : chaque cas a été essayé avec `pmd check` (sauf mention). Principe
proposé : **ce qui casserait le fichier est refusé à l'enregistrement en PMD, sans rien
perdre** (règles 1 et 5) : le document reste « modifié », rien n'est écrit, et le
message dit quoi corriger, avec le numéro de ligne **dans le corps** (celui de
l'éditeur, pas celui du fichier). Proposition de ce qu'on offre alors :
« Enregistrer sous… » en `.md` (corps seul, voir 6.5), ou corriger et réessayer.

| #    | Cas                                                                  | Ce qui se passe ([M])                                                                                                                                                                                                                                                 | Réponse proposée                                                                                                                                                                                  |
| ---- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.1  | Ligne qui commence par `%PMD:`                                       | devient un marqueur : `unknown-section` (`%PMD:note`), `trailing-data` (`%PMD:end`), et, dans un fichier **sans** section `style`, `%PMD:style` est accepté **sans erreur** : la suite du corps devient du style (essayé) ; avec une section `style`, `section-order` | refus avant tout (invariant d'enveloppe, 3.2) ; message : écrire `\%PMD:`. Pas d'échappement automatique : il changerait le texte sans le dire, et un bloc de code indenté ne peut pas le montrer |
| 4.2  | Caractère absent des polices **du fichier**                          | `pmd check` : **ok** ; `pmd pdf` et `pmd layout` : `missing-glyph` (U+2192)                                                                                                                                                                                           | refus (comme à l'export) ; voir 4.2 bis                                                                                                                                                           |
| 4.3  | Lien vers un identifiant absent (`#nulle`, `:page{of=zz}`)           | `unknown-id`                                                                                                                                                                                                                                                          | refus                                                                                                                                                                                             |
| 4.4  | Image : asset supprimé du corps                                      | l'asset reste dans le fichier ; valide ([S] 4 n'interdit pas un asset inutilisé)                                                                                                                                                                                      | accepté ; l'asset reste (rien hors du corps ne change)                                                                                                                                            |
| 4.5  | Image ajoutée : chemin (`image.png`) ou glisser-déposer              | `external-image` ; `asset:x` inconnu : `unknown-asset`                                                                                                                                                                                                                | refus ; dans un PMD, les commandes d'insertion d'image et le dépôt d'image sont désactivés (ajouter un asset changerait la queue : plus tard)                                                     |
| 4.6  | Plus de 32 niveaux                                                   | `too-deep`                                                                                                                                                                                                                                                            | refus                                                                                                                                                                                             |
| 4.7  | Emphase « refusée » (`entie&#x72;*.*`, `a*"b"*`)                     | `pmd check` : **ok** (marques non appariées = texte, [S] 3.3) ; c'est `pmd compile` qui refuse ce Markdown                                                                                                                                                            | pas d'erreur ; limite à écrire : le corps peut se lire autrement dans Celvrite (micromark) que dans PMD (statistiques, mode formaté plus tard)                                                    |
| 4.8  | **Section `layout` présente**                                        | toute modification du corps : `stale-layout` ; `pmd pdf` n'écrit plus rien                                                                                                                                                                                            | Spéc. ([L] 10.3) : « un programme qui change une autre section enregistre la mise en page à nouveau **ou retire la section** ». Question 3                                                        |
| 4.9  | **Section `comments` présente**                                      | ligne ajoutée en tête : `bad-comment` pour les commentaires avec `quote` ; ceux **sans** `quote` désignent **sans erreur un autre bloc** ; texte cité modifié : `bad-comment`                                                                                         | Spéc. ([S] 6, « Comments and edits ») : question ouverte du format. Question 4                                                                                                                    |
| 4.10 | Section `signature` présente                                         | non vérifiée par l'outil ; toute modification du corps rend la signature fausse ([R] `container.rs`, doc de `with_layout`)                                                                                                                                            | question 4                                                                                                                                                                                        |
| 4.11 | Champ de formulaire supprimé ou renommé                              | `bad-form` (l'entrée de `form` n'a plus de champ)                                                                                                                                                                                                                     | refus                                                                                                                                                                                             |
| 4.12 | Cellule d'une colonne avec formule modifiée                          | `wrong-value`                                                                                                                                                                                                                                                         | refus ; plus tard : proposer le recalcul (`pmd_parser::recalculated`, qui ne change que des cellules du corps)                                                                                    |
| 4.13 | Cellule typée mal écrite (`1,238.00`)                                | `bad-cell` (lecture de [S] 3.5 ; non essayé)                                                                                                                                                                                                                          | refus                                                                                                                                                                                             |
| 4.14 | HTML (`<br>`), très courant                                          | `raw-html`                                                                                                                                                                                                                                                            | refus ; message : écrire `\<`                                                                                                                                                                     |
| 4.15 | Lien relatif (`autre.md`), courant                                   | `relative-link`                                                                                                                                                                                                                                                       | refus                                                                                                                                                                                             |
| 4.16 | Tableau sans barre finale, courant                                   | `bad-table`                                                                                                                                                                                                                                                           | refus                                                                                                                                                                                             |
| 4.17 | Identifiant en double, définition inutilisée, bloc de code non fermé | `duplicate-id`, `unused-definition`, `unclosed-fence`                                                                                                                                                                                                                 | refus                                                                                                                                                                                             |
| 4.18 | Formules `$…$`, notes de bas de page                                 | valide : lues comme du texte ([S] 3.6)                                                                                                                                                                                                                                | accepté ; l'aperçu de Celvrite (formules KaTeX) ne correspond pas au rendu PMD : désactiver le rendu des formules dans un PMD, ou l'annoncer                                                      |
| 4.19 | Fins de ligne CRLF, BOM                                              | impossible depuis l'éditeur (CodeMirror travaille en `\n`) ; le collage est normalisé                                                                                                                                                                                 | rien à faire ; test                                                                                                                                                                               |

### 4.2 bis Caractères absents des polices du fichier

- Spéc. ([L] 3.5) : pour chaque caractère, la première famille de `font-family` dont
  la face correspondante a un glyphe est prise ; sinon, `missing-glyph`.
- Déduction : la règle exacte dépend du style du fichier (familles par élément, gras,
  italique, chasse fixe). Trois façons :
  - **G1. Union des `cmap`** de toutes les polices du fichier (lues avec `sfnt.ts`,
    formats 4 et 12, ou l'équivalent en Rust) : refuse sûrement ce qu'aucune police
    n'a ; peut laisser passer un caractère présent dans une face qui ne sert pas à cet
    endroit (par exemple présent en romain, absent de la chasse fixe d'un bloc de
    code). Pour les fichiers de Celvrite, les cinq faces ont le même jeu de
    caractères : G1 est alors exacte.
  - **G2. Règle de [L] 3.5 refaite chez nous** (style lu par `pmd-style`, 2 057
    lignes) : exacte en principe, mais une seconde implémentation de la mise en page.
  - **G3. `pmd-layout`** (mise en page de référence) à l'enregistrement : exacte, et
    permettrait aussi de réenregistrer la section `layout` (4.8). Poids ([M],
    programme minimal) : **+1,47 Mo** par rapport à `pmd-parser` seul (binaire de
    1 759 848 octets contre 544 640) ; dépendances `harfrust` (MIT), `read-fonts`,
    `unicode-linebreak` (Apache-2.0), `unicode-script` et d'autres, toutes MIT,
    Apache-2.0, Zlib ou Unicode-3.0. Temps sur `demo.pmd` : moins de 10 ms.
- Question 5.

## 5. Fichiers invalides ou inconnus

| Cas                                                                                            | Refus                                     | Lecture seule                                                           | Ouverture du corps, avec avertissement                                                                            |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Enveloppe illisible (`bad-header`, BOM, CRLF, `missing-end`, `trailing-data`, `section-order`) | sûr ; simple                              | impossible à faire proprement (on ne sait pas où est le corps)          | impossible (même raison)                                                                                          |
| Version autre que `0.1` (`unsupported-version`)                                                | sûr ; le format peut avoir changé         | possible si l'enveloppe se découpe, mais le sens du corps peut différer | risqué : on réécrirait un fichier d'une version qu'on ne connaît pas                                              |
| Encodage non UTF-8                                                                             | règle 6, déjà en place                    | non                                                                     | non                                                                                                               |
| Enveloppe lisible, `check` en erreur (lien cassé, HTML…)                                       | prive l'utilisateur d'un moyen de réparer | sûr, mais même défaut                                                   | permet de réparer ; risque nul pour les données **si l'enregistrement en PMD exige un fichier sans erreur** (3.2) |
| Extension `.pmd` d'un autre format (PageMaker, [S] 6 « Name »)                                 | sûr : la première ligne décide            |                                                                         |                                                                                                                   |

Déduction : refus pour tout ce qui empêche de découper ou de comprendre le fichier ;
pour un fichier découpable mais non valide, ouverture du corps avec un bandeau qui
liste les erreurs (numéros de ligne du corps), enregistrement en PMD seulement une fois
le fichier valide, « Enregistrer sous… » en `.md` toujours possible. Question 6.

Non vérifié : `stale-layout` ne se détecte qu'avec `pmd-layout` ([R]
`pmd-layout/src/lib.rs`, ligne 771) ; avec `pmd-parser` seul, un fichier dont la
section `layout` est déjà périmée à l'ouverture ne serait pas signalé.

## 6. Intégration dans l'application

### 6.1 Ouverture

- Dialogue d'ouverture : filtre « PMD (`.pmd`) » à côté de Markdown ([C]
  `commands.rs`, `MARKDOWN_EXTENSIONS`).
- Double-clic : association `.pmd` dans `tauri.conf.json` (`fileAssociations`, à côté
  de `md` et `markdown`), donc dans les installateurs NSIS, MSI, `.deb`, `.rpm`. Type
  MIME : aucun n'est enregistré pour PMD (non vérifié auprès de l'IANA) ; proposer
  `text/x-pmd`. Risque : `.pmd` est aussi PageMaker ; Celvrite refuse avec un message
  clair un `.pmd` qui ne commence pas par `%PMD-`.
- Récents, argument de lancement, instance unique ([C] `recent.rs`, `launch.rs`) :
  mêmes chemins que les `.md`, avec la sorte de document mémorisée.
- Glisser-déposer : `drop.rs` reconnaît `md` et `markdown` ; ajouter `pmd`
  (`DroppedKind::Markdown` aujourd'hui).
- Garde de taille (`large.rs`, confirmation au-delà de 20 Mo) : un PMD est gros à cause
  des polices (150 Ko et plus) mais l'éditeur ne reçoit que le corps ; la garde peut
  porter sur la taille du corps.

### 6.2 Pendant la modification

- Indication visible : un badge « PMD » dans l'onglet et la barre d'état ; le titre de
  la fenêtre garde le nom du fichier.
- Mode formaté **désactivé**, avec une explication au survol et dans la barre d'état
  (section 7).
- Commandes sans objet dans un PMD : insertion d'image, dépôt d'image, formule
  (lue comme du texte, 4.18), diagramme Mermaid (bloc de code ordinaire en PMD :
  permis, mais sans rendu dans le fichier) ; à désactiver ou à annoncer.
- Statistiques, recherche, remplacement : sur le corps, inchangés.

### 6.3 Enregistrement, sauvegarde automatique, surveillance

- Enregistrer : section 3.2. Un refus (section 4) laisse le document modifié, sans
  rien écrire, avec le message.
- Sauvegarde automatique dans le fichier ([C] 6.9) : même vérification ; un refus
  arrête la sauvegarde automatique de ce document jusqu'à la prochaine modification,
  sans fenêtre (message dans la barre d'état), et la copie de récupération continue.
- Surveillance du fichier ([C] `watch.rs`) : inchangée (empreinte du fichier entier).
  « Garder ma version » réécrit la tête et la queue lues à l'ouverture, comme un `.md`
  réécrit tout son texte.

### 6.4 Copies de récupération

- [C] `recovery.rs` garde le texte du document. Pour un PMD : garder le corps, le
  chemin et l'empreinte du fichier d'origine. À la restauration : si le fichier existe
  avec la même empreinte, rouvrir en PMD avec le corps récupéré (modifié) ; sinon,
  proposer le corps comme document `.md` sans titre.
- Autre choix : garder le fichier assemblé entier (simple, mais 150 Ko et plus à chaque
  copie, et une copie peut être invalide).

### 6.5 « Enregistrer sous… »

- En `.pmd` : même tête et même queue, nouveau chemin, même vérification.
- En `.md` : le corps seul, devenu un document Markdown ordinaire (le document passe en
  `.md`). Pertes à annoncer : images `asset:` (sans fichier), directives, attributs,
  style, polices, formulaire, commentaires. C'est la sortie de secours d'un refus.

### 6.6 Exports depuis un PMD ouvert

- HTML et PDF : depuis le corps, comme pour un `.md` ; les images `asset:` ne se lisent
  pas par `read_image` : pertes annoncées (« image intégrée au PMD ») au départ, ou
  lecture des assets plus tard.
- Export PMD : désactivé (il remplacerait le style et les polices du fichier) ;
  « Enregistrer sous… » en `.pmd` fait ce qu'on attend.

### 6.7 `title` des métadonnées

- Spéc. ([S] 2.1) : `title` est une entrée de `meta`, indépendante du premier titre du
  corps. La mettre à jour changerait la tête (contraire à l'orientation). Déduction :
  ne pas y toucher en 0.4.0.

### 6.8 Modules touchés

| Module                                | Changement                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src-tauri/src/pmd_file.rs` (nouveau) | logique pure : découpe D1, assemblage, invariant d'enveloppe, numéros de ligne fichier vers corps    |
| `document.rs`                         | inchangé pour les `.md` ; le PMD ne passe pas par `decode`/`encode` (pas de BOM ni de CRLF)          |
| `fs_ops.rs`                           | inchangé : `write_atomic` (règle 2)                                                                  |
| `registry.rs`                         | sorte du document (`Markdown` ou `Pmd { tête, queue, lecture seule }`)                               |
| `commands.rs`                         | ouvrir et enregistrer selon la sorte ; filtres ; `pmd-parser` derrière une fonction de `pmd_file.rs` |
| `error.rs` et `src/ipc/index.ts`      | nouveaux `kind` (par exemple `pmdInvalid { erreurs }`, `pmdUnsupported`), testés des deux côtés      |
| `recovery.rs`, `drop.rs`, `launch.rs` | sorte PMD (6.1, 6.4)                                                                                 |
| `FileController`, `commands/mode.ts`  | état « PMD » ; mode formaté refusé ; « Enregistrer sous » en `.md` ou `.pmd`                         |
| `src/i18n/fr.ts`, `en.ts`             | messages de refus (un par code d'erreur de [R], avec repli générique), badge, bandeau                |
| `tauri.conf.json`                     | association `.pmd`                                                                                   |

Règles de sécurité concernées : 1 (enregistré seulement après une écriture réussie de
la version vérifiée), 2 (écriture atomique), 3 (aller-retour octet pour octet), 4 (le
mode formaté reste refusé, l'indicateur « modifié » ne bouge pas), 5 (refus plutôt que
perte), 6 (UTF-8). Chacune a ses tests (section 8).

## 7. Le mode formaté plus tard

- Problème : Milkdown relit le Markdown et le **réécrit entier** après une
  modification (règle 3 : seulement s'il y a eu modification). Il ne connaît ni les
  attributs (`{#id}`, que Celvrite écrit sur les titres visés par un lien), ni les
  directives, ni les échappements `\%PMD:`, ni les règles de [S] 3.6.
- Critère proposé, vérifiable : un corps est « du Markdown classique » si
  1. `pmd-parser` le lit sans erreur, **sans** attribut, directive (de bloc, feuille ou
     en ligne), définition de lien, ligne `\%PMD:`, case de tâche ni tableau dans une
     directive, et le fichier n'a ni `form`, ni `comments`, ni `layout`, ni
     `signature` ;
  2. **et** l'aller-retour Milkdown (lecture puis écriture du corps, sans modification
     faite par l'utilisateur) donne un corps dont la lecture par `pmd-parser`
     (`to_json`) est identique à celle de l'original.

  Le second point est le vrai test : il couvre ce que le premier oublie. Il coûte un
  passage par Milkdown à l'ouverture en mode formaté.

- Pour aller plus loin : nœuds Milkdown pour les attributs de titre et les directives
  (`remark-directive` existe pour micromark), puis la syntaxe propre au PMD. Non
  étudié en détail.
- Déduction : après la 0.4.0 (0.5.0), quand le mode brut aura été recetté.

## 8. Tests prévus

- Rust (`pmd_file.rs`) : découpe et assemblage, invariant d'enveloppe, test aléatoire,
  correspondance avec `pmd-parser` (section 3.3) ; un test par cas de la section 4 et
  de la section 5 ; numéros de ligne du corps dans les messages.
- Rust (`commands.rs`, `registry.rs`) : ouvrir puis enregistrer sans modification
  redonne les mêmes octets (fichier temporaire) ; refus : rien écrit, fichier
  inchangé, aucun fichier temporaire laissé ; « enregistré » seulement après écriture.
- TS : `FileController` (état PMD, refus, « modifié » conservé, mode formaté refusé,
  « Enregistrer sous » en `.md`) ; messages en français et en anglais pour chaque
  code ; badge et bandeau (`aria-label` compris).
- CI : le job `pmd` (outil `d2d8b89`) passe `pmd check` et `pmd pdf` sur les fichiers
  écrits par les tests Rust (dossier de sortie), en plus des références d'export.
- Recette Windows : ouvrir un `.pmd` par double-clic, modifier, enregistrer, rouvrir ;
  cas de refus ; fichier de la spécification avec commentaires, formulaire, formules.

## 9. Découpage proposé de la 0.4.0

| Étape | Contenu                                                                                                                                                                      | Visible dans l'application ? |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| 1     | cette étude                                                                                                                                                                  | non                          |
| 2     | Rust : dépendance `pmd-parser` (épinglée), `pmd_file.rs` (découpe, assemblage, vérification), fichiers de référence `tests/fixtures/pmd-edit/`, tests d'aller-retour, job CI | non                          |
| 3     | ouverture : dialogue, association, récents, dépôt, refus et bandeau, sorte PMD dans le registre, badge, mode formaté désactivé ; **lecture seule** partout à cette étape     | oui (ouvrir et lire)         |
| 4     | enregistrement : vérification, messages de refus, « Enregistrer sous » `.pmd` / `.md`, sauvegarde automatique, récupération, section `layout` (selon la question 3)          | oui (modifier)               |
| 5     | exports depuis un PMD, commandes désactivées, documents, notes, préparation de la sortie                                                                                     | oui                          |

Chaque étape : un bundle, revue, CI ; recette Windows après l'étape 4 et à la sortie.

## 10. Questions pour EsyrisX

1. **Lecture des fichiers** : `pmd-parser` en dépendance git épinglée au commit de
   l'outil de la CI (`d2d8b89`), plutôt qu'une copie dans le dépôt ou un lecteur à
   nous ? _Recommandation : oui, git épinglé ; mise à jour de l'outil et de la
   dépendance ensemble._
2. **Découpe** : couper l'enveloppe nous-mêmes (D1) et faire vérifier par `pmd-parser`
   (D3) ? _Recommandation : oui (D3)._
3. **Section `layout`** (rare : écrite par `pmd record`) quand le corps change : la
   retirer à l'enregistrement, comme le permet [L] 10.3, en le disant avant le premier
   enregistrement ; la réenregistrer avec `pmd-layout` (+1,47 Mo) ; ou ouvrir ces
   fichiers en lecture seule ? _Recommandation : la retirer, avec un avertissement ;
   rien ne change sans modification (règle 3)._
4. **Fichiers avec `comments` ou `signature`** : lecture seule (les commentaires sans
   citation glisseraient sans erreur vers un autre bloc ; une signature deviendrait
   fausse) ; ou modification permise avec refus sur `bad-comment` ?
   _Recommandation : lecture seule en 0.4.0, avec « Enregistrer sous » en `.md` ; voir
   plus tard un recalage des `at` (qui changerait la section `comments`)._
5. **Caractères absents des polices du fichier** : union des `cmap` (G1, exacte pour
   les fichiers de Celvrite, approchée ailleurs) ou `pmd-layout` (G3, exacte,
   +1,47 Mo) ? _Recommandation : G1 en 0.4.0, avec sa limite écrite ; G3 à revoir si
   la question 3 en a besoin._
6. **Fichier découpable mais non valide** : ouvrir le corps avec un bandeau
   d'erreurs, enregistrement en PMD seulement une fois valide ; ou lecture seule ; ou
   refus ? Enveloppe illisible, autre version, non UTF-8 : refus.
   _Recommandation : ouvrir avec bandeau (permet de réparer, sans risque)._
7. **Ligne `%PMD:` tapée dans le corps** : refus avec le numéro de ligne, ou
   échappement automatique en `\%PMD:` ? _Recommandation : refus, message qui dit
   d'écrire `\%PMD:`._
8. **« Enregistrer sous… »** : en `.pmd` (même enveloppe) et en `.md` (corps seul,
   pertes annoncées) ? _Recommandation : les deux ; `.md` est la sortie de secours._
9. **Dans un PMD ouvert** : images (insertion, dépôt) et export PMD désactivés, exports
   HTML et PDF permis avec les images `asset:` en pertes, `title` des métadonnées
   jamais modifié ? _Recommandation : oui pour tout._
10. **Association `.pmd` dans les installateurs** (double-clic), avec refus clair d'un
    `.pmd` qui n'est pas du PMD ? _Recommandation : oui._
11. **Mode formaté** : reporté après la 0.4.0, avec le critère de la section 7 ?
    _Recommandation : oui (0.5.0)._

## 11. Non vérifié

- Les 22 commits de `pmd-rs` après `d2d8b89` (changements de `pmd-parser` compris).
- Des `.pmd` produits par d'autres logiciels (aucun connu).
- `bad-cell` (cas 4.13) : lu dans [S] 3.5, pas essayé.
- Type MIME de PMD (aucun trouvé ; pas de recherche auprès de l'IANA).
- Poids réel de `pmd-parser` et de `pmd-layout` **dans** Celvrite (mesures sur un
  programme minimal).
- Comportement de l'association `.pmd` sur une machine où PageMaker est installé.
