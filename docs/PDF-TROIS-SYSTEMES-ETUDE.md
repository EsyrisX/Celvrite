# Export PDF sur les trois systèmes : étude (0.5.0, étape 1)

Étude demandée par EsyrisX le 28/12/2026, **sans code de production**. Objectif de la
0.5.0 : exporter un document Markdown en PDF sous Windows, Linux et macOS, sans boîte
d'impression, avec le moteur `pmd-layout` déjà présent dans l'application (celui de
l'export PDF fidèle d'un PMD, X1 de la 0.4.0). Les autres candidats de la 0.5.0 sont
étudiés plus brièvement à la fin (chapitre 8).

Base : `v0.4.2` (`9e0ff43`). Outil de référence : `pmd` compilé au commit `d2d8b89`
(celui de `Cargo.toml` et de la CI). Machine d'essai : Linux, 2 cœurs. Les scripts
d'essai sont restés hors du dépôt : lancés depuis `tests/etude/` (exclu par
`.git/info/exclude`), puis rangés avec leurs sorties dans `build-report/etude/`
(ignoré par Git), pour que `pnpm check` ne les voie pas ; ils
appellent le vrai code de l'application (`producePmd`, `pdfFormat`, `htmlFormat`) et
leurs grandes lignes sont données à l'annexe A. Tout ce qui n'a pas pu être vérifié
est signalé comme tel.

## Résumé

- **Le chemin fonctionne déjà, morceau par morceau** : l'écrivain PMD de la 0.3.0
  produit un fichier que `pmd-layout` met en page en PDF ; les 18 documents de test
  donnent un PDF valide (sauf `01-basics`, refusé pour trois caractères absents des
  polices), en 3 à 12 ms chacun ; le document long de 68 pages en 53 à 57 ms. Aucune
  dépendance nouvelle : le binaire ne grossit pas (le PDF de `pmd-layout` y est
  depuis X1).
- **Ce que l'utilisateur gagne** : un vrai fichier PDF sous Linux et macOS (rien
  aujourd'hui) ; sous Windows, plus de boîte d'impression, un fichier 6 à 9 fois plus
  léger, au format A4, avec signets, titre, texte sélectionnable, liens internes et
  externes, PDF balisé.
- **Ce qu'il perd par rapport à l'impression actuelle sous Windows** : couleurs du
  code, formules (source affichée), diagrammes (source affichée), images GIF, WebP,
  BMP, ICO et AVIF, notes de bas de page (texte brut `[^1]`), et surtout **tout
  document qui contient un caractère hors des polices intégrées est refusé** (émojis,
  chinois, grec, cyrillique...).
- **Deux défauts trouvés pendant l'étude** :
  - une image SVG qui contient du texte (ou un dégradé) passe l'export PMD sans perte
    annoncée et `pmd check`, mais `pmd pdf` la refuse : un fichier exporté en 0.3.0
    peut donc ne pas avoir de PDF, et le nouvel export PDF échouerait (section 5.3) ;
  - les notes de bas de page sortent en texte brut (`[^1]`), alors que `pmd compile`
    les écrit proprement (section 1.4).
- **Recommandation** (décisions au chapitre 7) : nouvel export PDF partout, l'ancien
  gardé sous Windows sous le nom « Imprimer… » ; même question des pertes que l'export
  PMD ; refus clair pour un caractère manquant ; A4, numéros de page ; polices
  grecques et cyrilliques dans la 0.5.0 ; rester à `d2d8b89`.

## 1. Chemin technique et pertes, élément par élément

### 1.1 Le chemin

```
Markdown de l'onglet (lecture seule)
  → producePmd (src/export/pmd-writer.ts, 0.3.0) : document PMD en mémoire, pertes,
    ou refus (caractère sans glyphe, imbrication > 32)
  → question des pertes (même mécanisme que l'export PMD)
  → Rust : pmd_file::pdf (pmd-layout, comme X1) → write_pdf (écriture atomique)
```

Le document PMD n'est jamais écrit sur le disque : il ne sert que d'étape. Le même
fichier, écrit par l'export PMD, donne exactement le même PDF que `pmd pdf` (c'est ce
que vérifie déjà le test `export_pdf_identique_a_pmd_pdf` de X1 pour un PMD ouvert).

### 1.2 Mesure sur les documents de test

Commande (essai hors dépôt, annexe A) :

```bash
pnpm vitest run tests/etude/pdf-etude.test.ts      # pertes PDF actuel et PMD, PMD écrits
cd build-report/etude && python3 /tmp/runpmd.py *.pmd   # pmd pdf, temps, pages, taille
```

Les 18 fichiers PMD produits sont identiques octet pour octet aux références de
`tests/fixtures/pmd/` (`cmp`, aucune différence). Pertes annoncées par chaque chemin
(sortie de l'essai, clés `LossKind` ; « PDF actuel » = `pdfFormat.produce`, le HTML
imprimé par la WebView) :

| Document                   | PDF actuel (impression)                                                       | Nouveau PDF (chemin PMD)                                                                                                                                           |
| -------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01-basics                  | `unreadableImage` 1                                                           | **refusé** : `missingGlyphs` U+1F389 (🎉), U+4E2D (中), U+6587 (文)                                                                                                |
| 02-lists                   | aucune                                                                        | aucune                                                                                                                                                             |
| 03-blocks                  | aucune                                                                        | `codeColors` 1                                                                                                                                                     |
| 04-alternative-syntax      | aucune                                                                        | `codeColors` 1                                                                                                                                                     |
| 05-html                    | `rawHtml` 10                                                                  | `rawHtml` 10                                                                                                                                                       |
| 06-front-matter            | `frontMatter` 1                                                               | `frontMatterDropped` 1                                                                                                                                             |
| 07-footnotes               | aucune                                                                        | `footnotes` 2                                                                                                                                                      |
| 08-reference-links         | `unreadableImage` 1                                                           | `unreadableImage` 1                                                                                                                                                |
| 09-edge-cases              | aucune                                                                        | `math` 2                                                                                                                                                           |
| 10-wiki-links-and-tags     | `wikiLinks` 2                                                                 | `wikiLinks` 2                                                                                                                                                      |
| 11-emphasis-on-punctuation | aucune                                                                        | aucune                                                                                                                                                             |
| 12-empty-lines             | `rawHtml` 4                                                                   | `rawHtml` 4                                                                                                                                                        |
| 13-math                    | aucune                                                                        | `math` 14                                                                                                                                                          |
| 14-code                    | aucune                                                                        | `codeColors` 6, `diagram` 1                                                                                                                                        |
| 15-mermaid                 | `diagramError` 2 (sous jsdom, voir 1.5)                                       | `diagram` 10                                                                                                                                                       |
| 16-tables                  | aucune                                                                        | aucune                                                                                                                                                             |
| 17-images                  | `remoteImage` 1, `unreadableImage` 11                                         | `remoteImage` 1, `unreadableImage` 11                                                                                                                              |
| demo                       | aucune                                                                        | `codeColors` 3, `math` 3, `diagram` 1, `footnotes` 2                                                                                                               |
| piege                      | `unsafeLink` 1, `relativeLink` 1, `rawHtml` 4, `remoteImage` 1, `wikiLinks` 1 | `frontMatterDropped` 2, `unsafeLink` 1, `relativeLink` 1, `unknownAnchor` 1, `rawHtml` 4, `math` 2, `wikiLinks` 1, `footnotes` 1, `imageFormat` 1, `remoteImage` 1 |

### 1.3 Ce que donne chaque élément

Comparaison faite sur le document de démonstration, rendu des deux façons : nouveau
chemin (`pmd pdf`, pages converties en images par `pdftoppm` et relues) et chemin
actuel (HTML exporté imprimé par Chrome 158 sans interface, même moteur que WebView2 ;
`google-chrome --headless=new --print-to-pdf`). Vérifications complémentaires par
`pdftotext`, `pdfinfo`, `pdffonts` et `qpdf --qdf`.

| Élément                                                 | PDF actuel (Windows, impression)                                | Nouveau PDF (`pmd-layout`)                                      | Vérifié par                              |
| ------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------- |
| Texte, gras, italique, barré, code en ligne             | oui                                                             | oui (Noto Serif, Noto Sans Mono)                                | image de la page 1                       |
| Titres                                                  | oui                                                             | oui, et **signets du PDF** (un par titre)                       | `/Outlines`, `/Title (Text)`...          |
| Listes, listes de tâches                                | oui                                                             | oui, cases cochées dessinées                                    | image de la page 1                       |
| Citations, imbriquées                                   | oui                                                             | oui                                                             | image de la page 1                       |
| Tableaux, alignement des colonnes                       | oui (bordures, fond)                                            | oui (alignements gardés, sans bordures)                         | images des deux                          |
| Code                                                    | **coloré**                                                      | **sans couleurs** (`codeColors`), police à chasse fixe          | images des deux                          |
| Formules KaTeX                                          | **rendues**                                                     | **source affichée** (`$e^{i\pi} + 1 = 0$`, `math`)              | images, `pdftotext`                      |
| Diagrammes Mermaid                                      | **dessinés**                                                    | **source affichée** (`diagram`)                                 | images des deux                          |
| Images PNG, JPEG, SVG de formes                         | oui                                                             | oui (le paysage SVG de la démo est dessiné)                     | image de la page 3                       |
| Images SVG avec texte ou dégradé                        | oui                                                             | **échec du PDF** (section 5.3)                                  | essai `svgtext`                          |
| Images GIF, WebP, BMP, ICO, AVIF                        | oui (selon la WebView)                                          | **texte alternatif** (`imageFormat`)                            | pertes de `piege`                        |
| Images distantes, introuvables                          | texte alternatif                                                | texte alternatif                                                | pertes de `17-images`                    |
| Notes de bas de page                                    | rendues, liens aller-retour                                     | **texte brut** `[^1]` et `[^1]: …` (`footnotes`)                | `pdftotext` de `07-footnotes`            |
| Liens externes                                          | cliquables                                                      | cliquables (`/URI`)                                             | `qpdf` : 2 liens `/URI` dans la démo     |
| Liens internes (`#ancre`)                               | cliquables                                                      | cliquables (`/Dest (tables)`)                                   | `qpdf`                                   |
| Front matter                                            | affiché comme texte en tête                                     | `title` → titre du PDF ; le reste retiré (`frontMatterDropped`) | `pdfinfo` : `Title: Mon article`         |
| HTML brut                                               | texte                                                           | texte (`rawHtml`)                                               | pertes identiques                        |
| Liens wiki `[[...]]`                                    | texte                                                           | texte                                                           | pertes identiques                        |
| Caractères hors polices (émojis, CJK, grec, cyrillique) | affichés (polices du système)                                   | **export refusé**, caractères cités                             | `01-basics`                              |
| Texte sélectionnable, recherche                         | oui                                                             | oui (polices intégrées en sous-ensembles avec table Unicode)    | `pdffonts` : `emb yes, sub yes, uni yes` |
| PDF balisé (accessibilité)                              | selon le pilote d'impression                                    | oui (`/StructTreeRoot`)                                         | `qpdf`                                   |
| Format de page                                          | celui choisi dans la boîte d'impression (Letter sans interface) | A4, marges 25 mm (style de l'export PMD)                        | `pdfinfo`                                |

Le nouveau chemin perd donc ce que l'export PMD perd déjà, et rien de plus : la liste
de pertes de `producePmd` décrit exactement ce que le PDF ne montrera pas.

### 1.4 Notes de bas de page : mieux possible

`pmd compile` (la conversion Markdown vers PMD de `pmd-rs`, en Rust) écrit les notes
sous la forme `[1]` dans le texte, puis `[1] A short footnote.` :

```bash
$ pmd compile docs/demo.md /tmp/c.pmd && pmd pdf /tmp/c.pmd /tmp/c.pdf
/tmp/c.pmd: 3 pages, 177604 bytes
$ pdftotext /tmp/c.pdf - | grep -A3 "^Footnotes"
Footnotes
Footnotes are kept as they are[1], even with several paragraphs[long].
[1] A short footnote.
[long] A longer footnote.
```

L'écrivain de Celvrite pourrait faire de même (décision 5) : meilleur résultat pour le
PDF et pour l'export PMD, au prix de références `tests/fixtures/pmd/` à regénérer.
Remplacer l'écrivain TypeScript par `pmd compile` n'est pas proposé : ses pertes,
identifiants ASCII, refus et règles de sûreté (0.3.0) devraient être refaits et
retestés, et la 0.5.0 veut le même document que l'export PMD.

### 1.5 Limites de la mesure

- Les diagrammes ne se dessinent pas sous jsdom (`diagramError` 2 pour
  `15-mermaid` dans le PDF actuel) : dans l'application, ils sont dessinés.
- Le PDF actuel n'a pas été produit sous Windows (pas de Windows ici) : Chrome 158
  sans interface sous Linux en est l'équivalent le plus proche (même moteur que
  WebView2). Le format de page dépend de la boîte d'impression.

## 2. Choix à proposer à EsyrisX

Situation actuelle : sous Windows, « Exporter en PDF » ouvre la boîte d'impression de
WebView2 (« Microsoft Print to PDF ») ; sous Linux et macOS, l'impression ne fait rien,
Celvrite le dit et propose l'export HTML (6.13).

| Option                          | Windows                                                 | Linux, macOS | Pour                                                  | Contre                                                                                             |
| ------------------------------- | ------------------------------------------------------- | ------------ | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A. Remplacer partout            | nouveau seul                                            | nouveau      | un seul comportement, simple à tester                 | sous Windows, perte des couleurs, formules, diagrammes, et des documents à caractères hors polices |
| B. Garder l'ancien sous Windows | ancien seul                                             | nouveau      | rien ne change sous Windows                           | deux comportements selon le système, pour un même menu                                             |
| C. Les deux                     | nouveau (« Exporter en PDF ») et ancien (« Imprimer… ») | nouveau seul | personne ne perd rien ; le nom dit ce que fait chacun | une entrée de plus sous Windows                                                                    |

Recommandation : **C** (décision 1). Sous Linux et macOS, l'ancien ne fonctionne pas :
il disparaît du menu au profit du nouveau.

**Avant l'export**, dans tous les cas : la même question des pertes que l'export PMD
(`pmdLosses`, puis celles du rendu), avec un intitulé propre au PDF ; un refus
(caractère manquant, imbrication) affiché avant tout dialogue, sans rien écrire ; sous
Windows, le message de refus peut proposer « Imprimer… » (décision 3).

## 3. Mise en page

### 3.1 Ce que sait faire `pmd-layout` à `d2d8b89`

La section `@page` du style PMD (`LAYOUT.md`, section 3) accepte :

- `size` : `A4`, `A5`, `letter`, `legal`, avec `landscape` en option, ou deux
  longueurs ;
- `margin` : une à quatre longueurs ;
- six boîtes de marge (`@top-left` à `@bottom-right`, et `@page :first`), d'une ligne
  chacune, avec `counter(page)` et `counter(pages)` (styles `decimal`, `lower-roman`,
  `upper-roman`) et un texte libre, police et taille réglables.

Essai : style de la démo modifié (Letter, marges 20 mm et 18 mm, numéro « n / N » en
bas au centre, titre en haut à droite en 9 pt) :

```bash
$ pmd check /tmp/demo-numerotee.pmd
/tmp/demo-numerotee.pmd: ok
$ pmd pdf /tmp/demo-numerotee.pmd /tmp/demo-numerotee.pdf
/tmp/demo-numerotee.pdf: 3 pages, 25850 bytes
$ pdfinfo /tmp/demo-numerotee.pdf | grep "Page size"
Page size:       612 x 792 pts (letter)
```

Image de la page 1 relue : « Celvrite demo » en haut à droite, « 1 / 3 » en bas au
centre. Tout ce qu'il faut pour des numéros de page et un format choisi est donc déjà
là, sans code dans `pmd-layout` : seul le style que l'écrivain produit change.

Le style actuel de l'export (`@page { size: A4; margin: 25mm; }`, Noto Serif pour le
texte, Noto Sans Mono pour le code) est repris tel quel par défaut. Police : seules
les deux familles intégrées (décision 3 de la 0.3.0) ; une autre police demanderait
de l'intégrer aussi.

### 3.2 Mise à jour de `pmd-rs`

`pmd-rs` a 22 commits de plus que `d2d8b89` (dernier : `19c7a36`, 23/12/2026) ; le
sous-module `spec` est **inchangé** (`aad68c6`, PMD 0.1). Changements : nouvelle
crate `pmd-font` (lecture et découpe des polices, sortie de `pmd-layout`), `pmd
compile` complété (front matter lu comme du YAML, notes avec identifiants, polices
manquantes prises dans des Noto complètes), `pmd-layout` (texte sans taille retiré
du PDF, espaces insécables en fin de ligne, recherche des colonnes égales) et
`pmd-parser` (blocs de code, tableaux, mesure de croissance).

Essai : `pmd` compilé au dernier commit (`cargo build --release -p pmd-cli`, 58 s),
appliqué aux 19 fichiers PMD de l'essai (fixtures, démo, piège, document long) :

```text
identiques 19, différents 0
```

Une mise à jour n'apporterait donc rien de visible à ce chemin ; elle demanderait de
relire 3 109 lignes ajoutées, de changer les deux commits ensemble (décision 1 de la
0.4.0) et de régénérer les fichiers de l'outil. Recommandation : rester à `d2d8b89`
pour la 0.5.0 (décision 8).

## 4. Performance et taille

Document long : la démo répétée 29 fois (titres numérotés, notes renommées), soit
66 693 caractères et **68 pages** (le `long.pmd` de la recette 40, fourni par la
supervision, n'est pas dans le dépôt ; celui-ci a le même ordre de taille).

| Mesure                                                  | Résultat                                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `producePmd` (sous Node et jsdom), trois essais         | 402, 313, 293 ms ; fichier PMD de 423 990 octets                                            |
| `pmd pdf` (même code que `pmd_file::pdf`), trois essais | 57, 54, 53 ms ; 68 pages ; PDF de 228 643 octets                                            |
| Mémoire maximale de `pmd pdf` (processus entier)        | environ 14 Mo                                                                               |
| Export HTML du même document                            | 611 ms ; impression par Chrome : 81 pages Letter, 1 968 504 octets, 2,1 s lancement compris |
| Démo                                                    | `pmd pdf` 10 ms, 3 pages, 25 633 octets ; Chrome : 3 pages, 166 663 octets                  |
| Documents de test                                       | 3 à 12 ms chacun par `pmd pdf`                                                              |

Dans l'application, l'écrivain tourne dans la WebView, et le document PMD (environ
424 Ko ici) passe à Rust par la commande, qui écrit le PDF : le PDF ne revient pas au
front. Temps attendu sous une seconde pour 68 pages, à mesurer dans l'application à
l'étape 2.

**Taille** : aucune crate nouvelle. Le PDF de `pmd-layout` est dans le binaire depuis
X1 (mesuré à la 0.4.0 : 8 173 560 → 8 446 840 octets, puis 8 448 248 à la fin de la
0.4.0). L'écrivain et les polices sont déjà chargés à la demande (`check-bundle`).
Ajout attendu : une commande Rust et quelques textes ; les polices grecques et
cyrilliques, si elles sont retenues, ajouteraient au plus 72 à 76 Ko par face au
programme d'installation (tableau du chapitre 8.4).

## 5. Sécurité des données

### 5.1 Le document n'est jamais modifié

Même contrôleur que les autres exports (`ExportController`) : le texte est lu en
lecture seule, l'état « modifié » et les métadonnées ne changent pas. C'est déjà
testé pour l'export PMD (`tests/pmd-export-dom.test.ts`, « l'export PMD ne modifie
jamais le document ») et pour l'export d'un PMD ouvert (`tests/pmd-opened-export-dom
.test.ts`). Le nouvel export reçoit les mêmes tests.

### 5.2 Écriture

`export::write_pdf` (X1) : contenu vérifié (`%PDF-`), refus d'un fichier ouvert dans un
onglet, `fs_ops::write_atomic`. L'extension ajoutée après le dialogue ne remplace
jamais un fichier existant (X5 de la 0.4.0, `appendedNameExists`). Annuler la question
ou le dialogue : rien n'est écrit.

### 5.3 Refus clairs, et un trou trouvé

- **Caractère hors des polices** : `producePmd` refuse avant tout dialogue et cite
  les caractères (`01-basics` : U+1F389, U+4E2D, U+6587). Même règle pour le PDF.
- **Trou de la 0.3.0** : une image SVG qui contient du texte passe l'export PMD sans
  perte annoncée, mais pas le PDF :

  ```bash
  $ pnpm vitest run tests/etude/svgtext.test.ts --silent=false | grep résultat
  résultat : file {}
  $ pmd check build-report/etude/svgtext/doc.pmd
  build-report/etude/svgtext/doc.pmd: ok
  $ pmd pdf build-report/etude/svgtext/doc.pmd /tmp/x.pdf
  build-report/etude/svgtext/doc.pmd:0: PDF export: asset `image-1` is an SVG image
  with the element `text`, and only shapes with plain colours are drawn [not-implemented]
  ```

  `pmd-layout` (`drawing.rs`) ne dessine que les formes (`rect`, `circle`, `ellipse`,
  `line`, `polyline`, `polygon`, `path`) en couleurs unies ; texte, dégradés et motifs
  sont refusés. L'écrivain doit le savoir avant : image remplacée par son texte
  alternatif, avec une perte annoncée (décision 6). C'est aussi une correction de
  l'export PMD (le fichier serait valide pour `pmd check`, mais sans PDF possible).

## 6. Découpage proposé

| Étape | Contenu                                                                                                                                                                                                                                                  | Tests                                                                                                                                                       |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | étude (ce document)                                                                                                                                                                                                                                      | essais montrés ici                                                                                                                                          |
| 2     | moteur : commande Rust qui reçoit le document PMD produit par le front et écrit le PDF (`pmd_file::pdf`, `write_pdf`) ; écrivain : SVG non dessinables (décision 6, test d'abord), notes (décision 5), style de page (décision 4), polices (décision 10) | PDF identique à `pmd pdf` pour chaque fixture et la démo ; refus d'un caractère manquant sans rien écrire ; SVG avec texte annoncé ; temps du document long |
| 3     | intégration : menu selon la décision 1, question des pertes, refus avant tout dialogue, réglage de page si retenu, textes fr et en, `check-bundle`                                                                                                       | document jamais modifié (deux modes) ; annuler n'écrit rien ; ordre pertes → dialogue → écriture ; menu par système                                         |
| 4     | autres candidats retenus (chapitre 8), documents, préparation de la sortie                                                                                                                                                                               | selon le candidat                                                                                                                                           |

## 7. Décisions pour EsyrisX

1. **Ancien et nouveau export PDF.** Recommandation : option C (nouveau partout sous
   « Exporter en PDF », l'impression gardée sous Windows sous « Imprimer… », retirée
   sous Linux et macOS où elle ne fait rien).
2. **Question avant l'export.** Recommandation : celle de l'export PMD (même liste),
   avec un titre propre au PDF.
3. **Caractère hors des polices.** Recommandation : refus clair, caractères cités,
   rien d'écrit ; sous Windows, proposer « Imprimer… » dans le message.
4. **Page.** Recommandation : A4, marges 25 mm, numéro « n / N » en bas au centre ;
   un réglage A4 / Letter dans les paramètres ; pas d'autre réglage en 0.5.0.
5. **Notes de bas de page.** Recommandation : les écrire comme `pmd compile` (`[1]`
   dans le texte, liste à la fin), pour le PDF et l'export PMD (références
   regénérées, perte `footnotes` gardée : le format n'a pas de vraies notes).
6. **SVG non dessinables.** Recommandation : correction de l'écrivain (test d'abord) :
   SVG avec texte, dégradé ou motif remplacé par son texte alternatif, perte
   annoncée, pour l'export PMD comme pour le PDF.
7. **Formules et diagrammes en image.** Pas dans la 0.5.0 : `pmd-layout` refuse le
   texte dans un SVG, il faudrait des images PNG produites dans la WebView (non
   essayé). Recommandation : étude à part, plus tard.
8. **Version de `pmd-rs`.** Recommandation : rester à `d2d8b89` (19 PDF sur 19
   identiques au dernier commit).
9. **Autres candidats dans la 0.5.0** (chapitre 8). Recommandation : polices grecques
   et cyrilliques oui ; mode formaté pour les PMD, aperçu cliquable et sélectionnable,
   images dans un PMD : non, plus tard.
10. **Étendue des polices** (si 9 est accepté). Recommandation : grec et cyrillique
    ensemble, dans les cinq faces.

## 8. Autres candidats

### 8.1 Mode formaté (Milkdown) pour les PMD

Critère de la décision 11 de la 0.4.0 (section 7 de `PMD-EDITION-ETUDE.md`) : un PMD
dont le corps n'est que du Markdown classique. Même les exports de Celvrite écrivent
des attributs dès qu'un lien vise un titre (`## Tables {#tables}` dans `demo.pmd`,
seule ligne concernée ici), que Milkdown ne connaît pas et réécrirait. Il faudrait
d'abord un nœud Milkdown pour les attributs, puis l'aller-retour octet pour octet de
la règle 3. Gros chantier, rien ne presse : **hors 0.5.0**.

### 8.2 Aperçu avec liens cliquables et texte sélectionnable

Pages de `pmd svg` relues : aucun élément `<text>` ni `<a>` (glyphes en tracés), d'où
l'aperçu en images (C3). Pistes : une couche transparente posée sur l'image, avec les
zones des liens et le texte placés par la mise en page (à chercher dans l'API de
`pmd-layout` ; le commit `ee3d9ab`, « Find the places that links in a page point to »,
ne concerne que `pmd compile`) ; ou afficher le PDF lui-même (lecteur PDF à intégrer,
CSP à revoir). Chacune touche à la sécurité de l'aperçu : **étude à part, hors 0.5.0**.

### 8.3 Insertion d'images dans un PMD

Une image d'un PMD est une section `%PMD:asset` hors du corps (dans `report.pmd`, les
sections `asset` suivent le style, avant `comments`) : l'insérer modifie la queue du
fichier, alors que la 0.4.0 garantit que seul le corps change (décisions 2 et 3).
L'écrivain sait déjà intégrer une image (export PMD) ; il faudrait l'étendre à un PMD
ouvert, avec l'invariant d'enveloppe révisé et la section `layout` réenregistrée.
Faisable, mais **hors 0.5.0** (le PDF est prioritaire).

### 8.4 Polices grecques et cyrilliques

Mesuré à la 0.3.0 (`src/export/fonts/README.md`, octets par face) :

| Face                     | Actuel | + grec | + cyrillique | + les deux |
| ------------------------ | -----: | -----: | -----------: | ---------: |
| Noto Serif régulier      | 54 244 | 81 152 |       96 088 |    126 200 |
| Noto Serif italique      | 59 004 | 80 124 |      113 500 |    135 028 |
| Noto Serif gras          | 54 332 | 81 288 |       96 176 |    126 296 |
| Noto Serif gras italique | 59 040 | 80 108 |      113 412 |    134 924 |
| Noto Sans Mono           | 36 884 | 45 476 |       60 092 |     68 728 |

Les polices sont chargées à la demande : le paquet initial ne change pas. Chaque
fichier PMD exporté grossit d'environ 72 à 76 Ko par face Noto Serif utilisée (96 à
101 Ko une fois en base64 dans le fichier), 32 Ko pour la chasse fixe (43 Ko). Le gain est direct pour le nouveau PDF : moins de documents
refusés. Script de découpe déjà en place (`scripts/subset-pmd-fonts.mjs`, jeu
`charset.txt`). **Dans la 0.5.0** recommandé (décisions 9 et 10). Émojis et
écritures CJK restent refusés (polices bien plus lourdes).

### 8.5 SignPath

Hors 0.5.0 (décision d'EsyrisX).

## Annexe A : essais

Fichiers hors du dépôt : lancés depuis `tests/etude/` (exclu par
`.git/info/exclude`), rangés ensuite dans `build-report/etude/scripts/` ; sorties dans
`build-report/etude/` (les deux ignorés par Git). Pour les relancer, les recopier
dans `tests/etude/` :

- `pdf-etude.test.ts` : pour chaque fixture, la démo et le piège, appelle
  `pdfFormat.produce` (PDF actuel) et `producePmd` (avec les services de
  `tests/helpers/pmd.ts`), écrit les pertes (`pertes.json`) et les fichiers PMD ;
- `long-etude.test.ts` : document long (démo × 29), temps de `producePmd` et de
  l'export HTML ;
- `svgtext.test.ts` : image SVG avec un élément `text` ;
- `/tmp/runpmd.py` : `pmd pdf` sur chaque fichier, temps, mémoire (`getrusage`),
  pages (`pdfinfo`), taille.

Outils : `pmd` `d2d8b89` (`/tmp/pmdinst/bin/pmd`), `pmd` `19c7a36` (compilé pour la
section 3.2), Chrome 158 sans interface, poppler (`pdfinfo`, `pdftotext`, `pdftoppm`,
`pdffonts`), `qpdf`.
