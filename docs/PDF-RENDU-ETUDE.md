# Rendu du PDF exporté : étude (0.6.0, étape 1)

Objectif décidé par EsyrisX : le PDF exporté (chaîne PMD, `pmd-layout`) doit avoir le
même rendu que le PDF d'« Imprimer… » (impression de la WebView2 sous Windows), en
restant plus léger, sans fenêtre d'impression, sur les trois systèmes. « Imprimer… »
reste disponible. S'y ajoutent la copie du code depuis le PDF (3 bis) et un bouton
« Copier » sur les blocs de code (9).

Étude sans code de production et sans nouvelle dépendance. Toutes les mesures ont été
faites le 31/12/2026 ; méthode, outils et versions en annexe A.

**Base du dépôt** : `v0.5.1` (`7139537`). `origin/version/0.6.0` n'existait pas
encore au moment de l'étude.

## Résumé

- **Ce qui manque aujourd'hui** (document de référence, section 1) : diagrammes,
  formules, couleurs du code, couleurs et filets du thème, et la police (Noto Serif au
  lieu d'une police sans empattement). Le front matter est retiré, les notes sont des
  `[1]` au lieu d'appels en exposant, les puces sont les mêmes à tous les niveaux. Deux
  vrais documents sur trois sont **refusés** pour un seul caractère absent des polices
  (`→`, `⚙`).
- **Atteignable avec PMD tel qu'il est** (`aad68c6`, `pmd-layout` `d2d8b89`) : la
  police (Noto Sans), les couleurs et filets du thème, le front matter, les flèches (une
  face de secours), et les diagrammes et formules **en formes vectorielles** (texte
  converti en contours). Une variante qui assemble tout cela (capture
  `pdf-rendu/rendu-proposition.png`) pèse **2,0 fois moins** que l'impression sur le
  document de référence (115 631 contre 226 127 octets), 2,3 fois moins sur la démo,
  4,0 fois moins sur l'étude des mises à jour, 1,17 fois moins sur le README, fait de
  captures d'écran (impression mesurée avec une police TrueType pour le corps, comme
  Segoe UI ; section 4).
- **Pas atteignable sans changer PMD** : la coloration syntaxique (aucun élément dans
  un bloc de code), la position verticale d'une formule en ligne (une image se pose
  sur la ligne de base, sans `vertical-align`), les appels de note en exposant, les
  coins arrondis, les puces par niveau. Trois propositions aux auteurs de PMD, section
  8.3.
- **Copie du code depuis le PDF** : aujourd'hui l'indentation est perdue partout, y
  compris dans le PDF d'« Imprimer… » (sauf MuPDF pour les espaces). Une correction
  dans `pmd-layout` (espaces écrites et `/ActualText` par ligne) rend le bloc
  **identique dans poppler**, garde les espaces dans MuPDF (SumatraPDF), et devrait
  convenir à Acrobat et à Edge (moteur d'Adobe), à vérifier sous Windows. **PDFium et
  pdf.js (Firefox) perdent l'indentation quoi que contienne le PDF** : l'objectif
  « identique dans Firefox » n'est pas atteignable depuis le PDF.
- **Bouton « Copier »** : faisable en mode formaté sans aucune permission Tauri
  (`navigator.clipboard.writeText` au clic), et dans l'export HTML avec un script de
  465 octets autorisé par son empreinte dans la CSP ; essayé dans Chrome : 6 blocs sur
  6 copiés à l'identique, aucun bouton sans JavaScript, rien à l'impression.
- Décisions pour EsyrisX : 14, section 8.5.

## 1. Inventaire des écarts

### 1.1 Document de référence

[`pdf-rendu/reference.md`](pdf-rendu/reference.md) contient tout ce que Celvrite
affiche : front matter, titres 1 à 6, gras, italique, barré, code en ligne, saut de
ligne forcé, accents et grec, liens (externe, automatique, ancre, relatif, courriel),
listes imbriquées, cases à cocher, citations imbriquées, filet, cinq blocs de code
(TypeScript avec ligne vide, Python à tabulations, Rust, sans langage, JSON), tableau
aligné, images PNG, JPEG et SVG, deux notes, trois formules en ligne et deux en bloc,
deux diagrammes et un diagramme en erreur, HTML brut. Images à côté : `schema.png`,
`photo.jpg`, `paysage.svg`.

Les deux PDF ont été produits par le code de Celvrite (annexe A) :

- **« Imprimer… »** : la page de `htmlFormat.produce` (même rendu que
  `printFormat`, même feuille d'impression), imprimée en A4 par Chrome 158 sans
  interface (`Page.printToPDF`, marges de la page, sans en-têtes) ;
- **PDF actuel** : `producePmd` en A4 (`PDF_PAGE.a4`), puis `pmd pdf` `d2d8b89`
  (même code que `export_markdown_pdf`, vérifié par le test de fidélité de la 0.5.0).

Captures (50 ppp, cinq pages chacune) :

- « Imprimer… » : [`pdf-rendu/rendu-imprimer.png`](pdf-rendu/rendu-imprimer.png)
- PDF actuel : [`pdf-rendu/rendu-pdf-actuel.png`](pdf-rendu/rendu-pdf-actuel.png)
- Proposition (section 8, tout ce que PMD permet) :
  [`pdf-rendu/rendu-proposition.png`](pdf-rendu/rendu-proposition.png)

**Limite de la mesure.** Ce n'est pas la WebView2 elle-même : même moteur (Blink,
Chromium 158), mais polices de Linux et rédacteur PDF de Chromium (« Enregistrer au
format PDF »). Sur cette machine, `system-ui` est **Inter**, une police OpenType à
contours CFF, que Chromium écrit en polices **Type 3** (une procédure de dessin par
glyphe, plus lourde) ; Segoe UI, sous Windows, est en TrueType. Les poids de la section
4 sont donc donnés deux fois : corps en Inter (Type 3) et corps en Liberation Sans
(TrueType, plus proche de Windows) ; la comparaison retenue est la seconde, la plus
prudente. Code : DejaVu Sans Mono au lieu de Consolas ; diagrammes : Liberation Sans
(Arial sous Windows). Avec « Microsoft Print to PDF », le rédacteur est celui de
Windows et le poids change encore. Décision 14 : un vrai PDF d'« Imprimer… » de
`reference.md`, fait sous Windows, confirmerait les chiffres.

### 1.2 Élément par élément

Références : [L] `LAYOUT.md` et [S] `SPEC.md` de la spécification
([`aad68c6`](https://github.com/portable-markdown/spec/tree/aad68c6774784d691399dc9e8d56916895a8176b)),
[P] `crates/pmd-layout/src/` de
[`pmd-rs` `d2d8b89`](https://github.com/portable-markdown/pmd-rs/tree/d2d8b89101725925fecb42447e7e737c010c9bab).

| Élément                              | « Imprimer… »                                                                             | PDF actuel                                                                                  | Écart                      | Ce que PMD permet pour le combler                                                                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Police du texte                      | sans empattement du système (Segoe UI sous Windows)                                       | Noto Serif                                                                                  | famille                    | `@font-face` d'une police embarquée [L 3.5] : Noto Sans 2.015 (OFL), même découpe que les polices actuelles                                              |
| Page                                 | 11 pt, marges 18 × 16 mm, **réduction de toute la page** si un tableau ou du code dépasse | 11 pt, marges 25 mm, « n / N » en bas                                                       | marges, numéros            | `@page { margin }` [L 3.6] ; les numéros de page restent un plus du PDF                                                                                  |
| Titres                               | filet sous h1 et h2, h6 gris                                                              | gras, sans filet                                                                            | filets, couleur            | `border-bottom`, `color` [L 3.3]                                                                                                                         |
| Gras, italique, barré, saut de ligne |                                                                                           |                                                                                             | aucun                      |                                                                                                                                                          |
| Code en ligne                        | fond gris clair, texte brun (`#9a3412`), coins arrondis                                   | mono noir                                                                                   | couleur, fond              | `color`, `background-color` d'un élément en ligne [L 6.8] ; **pas de coins arrondis** (aucune propriété)                                                 |
| Bloc de code                         | fond, bordure, coins arrondis, **coloration** (lowlight)                                  | fond gris, sans couleur (perte `codeColors`)                                                | couleurs des mots, bordure | fond et bordure : oui [L 3.3]. **Couleurs des mots : non** : un bloc de code est un `pre` de texte, sans élément dedans [L 3.1, 6.1]                     |
| Liens                                | soulignés, couleur du texte (feuille d'impression)                                        | soulignés                                                                                   | aucun                      |                                                                                                                                                          |
| Lien relatif                         | texte seul                                                                                | texte seul (perte `relativeLink`)                                                           | aucun                      |                                                                                                                                                          |
| Listes                               | puces disque, cercle, carré selon le niveau                                               | `•` à tous les niveaux                                                                      | forme des puces            | **non** : `list-style-type` n'a que `disc`, `decimal`, `none` [L 3.3, 7.1]                                                                               |
| Cases à cocher                       | case grise du navigateur                                                                  | case dessinée (`check`)                                                                     | dessin                     | `check` prend bordure, fond, couleur [L 7.1]                                                                                                             |
| Citations                            | barre 4 px `#d0d7de`, texte gris                                                          | barre 2 pt grise                                                                            | couleurs                   | `border-inline-start`, `color`                                                                                                                           |
| Filet                                | 2 px `#d0d7de`                                                                            | 0,5 pt noir                                                                                 | couleur, épaisseur         | `border-top` de `hr`                                                                                                                                     |
| Tableaux                             | bordures `#d0d7de`, en-tête `#f6f8fa`, alignements                                        | bordures grises, en-tête `#e8e8e8`, lignes alternées                                        | teintes                    | `th`, `td`, `tr.alt` [L 7.2]                                                                                                                             |
| Images PNG, JPEG                     | oui                                                                                       | oui                                                                                         | aucun                      | [L 5]                                                                                                                                                    |
| Image SVG                            | oui                                                                                       | formes seulement ; SVG avec texte, dégradé, filtre : texte alternatif (perte `svgNotDrawn`) | SVG avec texte             | `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `path`, groupes, couleurs unies, traits, opacités, transformations [P `drawing.rs` l. 1 à 6] |
| Notes                                | appels en exposant, liste numérotée en fin, retours `↩`                                   | `[1]` dans le texte, notes en fin                                                           | exposant, retour           | **pas d'exposant** (aucun décalage de ligne de base pour du texte) ; un lien de retour en texte serait possible                                          |
| Formules KaTeX                       | rendues                                                                                   | source TeX (perte `math`)                                                                   | tout                       | image : PNG ou SVG en formes (section 2) ; **décalage vertical** d'une formule en ligne (2.4)                                                            |
| Diagrammes Mermaid                   | rendus (SVG, ombres)                                                                      | source (perte `diagram`)                                                                    | tout                       | SVG converti en formes, texte en contours (section 2)                                                                                                    |
| Diagramme en erreur                  | code                                                                                      | code                                                                                        | aucun                      |                                                                                                                                                          |
| Front matter                         | encadré gris                                                                              | **retiré** (perte `frontMatterDropped`)                                                     | absent                     | un `pre` avec une classe, comme un bloc de code                                                                                                          |
| HTML brut                            | texte gris                                                                                | texte                                                                                       | couleur                    | `color`                                                                                                                                                  |
| Caractères hors des polices          | police du système                                                                         | **export refusé**                                                                           | refus                      | faces de secours [L 3.5] : flèches avec Noto Sans Math (section 1.3) ; émojis impossibles (police en couleur : `bad-font`)                               |
| Droite à gauche                      | rendu                                                                                     | refusé                                                                                      | refus                      | non (section 6)                                                                                                                                          |
| PDF balisé                           | oui (Chrome 158 ; WebView2 à vérifier)                                                    | oui [P `tags.rs`]                                                                           | aucun                      |                                                                                                                                                          |

### 1.3 Vrais documents refusés

`README.md` et `docs/MISES-A-JOUR-ETUDE.md` sont **refusés** par l'export PDF actuel
(`missingGlyphs`) : `⚙` (U+2699) dans le premier, `→` (U+2192) dans le second. Le jeu
de caractères des polices embarquées (`src/export/fonts/charset.txt`, 713 caractères)
n'a ni flèches ni symboles, et **Noto Sans et Noto Serif 2.015 n'ont pas de glyphe
pour U+2190 à U+21FF** : les découper avec les flèches ne change pas un octet (111 788
octets pour Noto Sans Regular, avec ou sans).

Noto Sans Math 3.000 (OFL,
[`NotoSansMath-v3.000.zip`](https://github.com/notofonts/math/releases/download/NotoSansMath-v3.000/NotoSansMath-v3.000.zip),
SHA-256 `ac351837…48356`) les a. Découpée avec `subset-font` 2.10.0 (l'outil de
`scripts/subset-pmd-fonts.mjs`) :

| Plage                                    | Face découpée (octets) |
| ---------------------------------------- | ---------------------: |
| Flèches U+2190 à U+21FF                  |                 12 256 |
| Opérateurs mathématiques U+2200 à U+22FF |                 45 144 |
| Signes techniques U+2300 à U+23FF        |                 21 060 |
| Les trois                                |                 75 564 |

`⚙` n'y est pas (Noto Sans Symbols 2). Placée en seconde famille
(`font-family: "Noto Sans", "Noto Sans Math"`), la face ne sert qu'aux caractères que
la première n'a pas [L 3.5], et le PDF n'en garde que les glyphes utilisés.

Pour mesurer les poids malgré le refus, les deux documents ont été exportés une fois
le caractère remplacé (`⚙` par `*`, `→` par `->`), dans des copies supprimées ensuite.

## 2. Diagrammes et formules

### 2.1 Ce que donne la WebView

- **Mermaid 13.0.0** : `renderDiagram` (export, thème neutre) rend un SVG propre :
  chemins, rectangles et **texte SVG** (`<text>`, sans `foreignObject`), couleurs en
  attributs, plus des ombres portées (`filter`, `feDropShadow`, opacité 0,06, décalage
  de 4 px). `pmd-layout` refuse `<text>` et `filter`.
- **KaTeX 0.19.1** : du **HTML** positionné par CSS, avec ses propres polices (woff2)
  et quelques SVG (racines, délimiteurs étirés). Pas de SVG d'ensemble.

### 2.2 Solutions comparées

Mesures sur le document de référence (5 formules, 2 diagrammes). Coût = poids du PDF
moins celui du PDF actuel (70 570 octets), l'autre sorte d'élément restant en source.

| Solution                |               Formules (5) | Diagrammes (2) | Netteté                        | Texte de remplacement | Portable                          |
| ----------------------- | -------------------------: | -------------: | ------------------------------ | --------------------- | --------------------------------- |
| Source (aujourd'hui)    |                          0 |              0 |                                |                       | oui                               |
| PNG 2× (192 ppp)        |                    +20 623 |        +48 148 | floue au zoom ; ombres gardées | oui                   | Mermaid : oui ; KaTeX : non (2.3) |
| PNG 1× / 3× (tout)      | 101 359 / 178 220 au total |                | 1× floue à l'écran ; 3× lourde | oui                   | idem                              |
| **Formes vectorielles** |                **+21 522** |    **+24 662** | nette à tout zoom              | oui                   | oui (2.3)                         |

Tout en formes : 116 882 octets ; tout en PNG 2× : 139 474. Zoom à 150 ppp, formes en
haut, PNG 2× en bas : [`pdf-rendu/zoom-formes-et-png.png`](pdf-rendu/zoom-formes-et-png.png)
(on y voit aussi la parenthèse droite d'une matrice rognée en PNG).

Formes vectorielles mesurées ainsi (annexe A) : diagrammes, texte converti en contours
par `usvg` 0.51.0 avec la police réellement utilisée, ombres retirées ; formules,
imprimées seules par Chrome puis converties en contours (`pdftocairo -svg`, `usvg`).
**Ce n'est pas le chemin de Celvrite** (2.3), mais le contenu est le même : les
contours des glyphes. `pmd pdf` les accepte tous, une fois `filter` et `clip-path`
retirés.

### 2.3 Comment Celvrite produirait chaque solution

- **PNG d'un diagramme** : dessiner le SVG dans un `canvas` puis `toBlob`. Sans
  `foreignObject`, un `canvas` n'est pas « marqué » : portable (à vérifier sous
  WebKitGTK et WKWebView à la recette).
- **PNG d'une formule** : KaTeX est du HTML ; pour le dessiner dans un `canvas`, il
  faut l'envelopper dans un SVG `foreignObject`, ce qui **marque le `canvas` sous
  WebKit** (export refusé sous Linux et macOS). Une bibliothèque de capture HTML serait
  une dépendance. **Non retenu.**
- **Formes, diagrammes** : remplacer chaque `<text>` par les contours de ses glyphes,
  lus dans la police embarquée (table `glyf`, avancées `hmtx`), sans dépendance :
  `src/export/sfnt.ts` lit déjà les tables. Pour que le dessin soit le même sur les
  trois systèmes, Mermaid doit mesurer et dessiner avec cette même police (Noto Sans,
  chargée en `FontFace` le temps de l'export), et non Arial, Liberation Sans ou
  Helvetica selon le système. Ombres : une copie décalée et translucide de la forme
  (`fill-opacity`, que `pmd-layout` dessine).
- **Formes, formules** : relever dans le DOM la position et la police de chaque
  caractère (`Range.getClientRects`, ligne de base déduite de l'ascendante de la
  police), les filets (barres de fraction) et les SVG de KaTeX, puis écrire un SVG de
  contours. Il faut pour cela les polices **TTF** de KaTeX (20 fichiers, 513 664
  octets) en plus des woff2 déjà livrés (259 792 octets), ou un décodeur woff2 (Brotli :
  dépendance).

Dans tous les cas, le SVG produit passe par `svgDrawable` (`svg-drawable.ts`, qui
refait le parcours de `drawing.rs`) avant d'être donné à PMD.

### 2.4 Formule en ligne : position verticale

Une image en ligne pose son bas sur la ligne de base [L 5, « Placement »]. Les trois
formules en ligne du document descendent de **5,0, 9,1 et 9,1 px** sous la ligne de
base (mesuré dans la page : boîte du dessin moins un repère posé sur la ligne de base) :
en image, elles sont remontées d'autant (3,8 à 6,8 pt). Laisser déborder la partie
basse est impossible : un SVG est dessiné dans un objet de formulaire rogné à sa boîte
(`/BBox [0 0 w h]`, [P `pdf.rs` l. 937]). Seul un `vertical-align` pour les images
(proposition 2, section 8.3) le corrigerait. Les formules en bloc ne sont pas touchées.

### 2.5 Texte de remplacement et erreurs

- **PDF balisé** : le texte de remplacement de l'image devient `/Alt` de l'élément
  `/Figure` (vérifié avec `qpdf` : source TeX pour une formule, « Diagram
  (flowchart-v2) » pour un diagramme, texte de l'interface au moment de l'essai).
  Piège relevé : dans PMD, `\` devant une ponctuation est un échappement [S 3.3] ;
  `\,` devient `,`. Le texte de remplacement doit être échappé.
- **Jamais de page blanche silencieuse** : une formule ou un diagramme qu'on ne sait
  pas convertir (erreur de syntaxe, SVG refusé par `svgDrawable`, police sans glyphe)
  reste en source, comme aujourd'hui, et compte dans les pertes annoncées avant
  l'export (`diagram`, `math`, `diagramError`). Un diagramme en erreur est déjà
  montré en code dans les deux chemins.

## 3. Couleurs et code coloré

### 3.1 Ce que PMD permet

Couleur du texte, fond, bordures et marges par élément, avec classes et identifiants
[L 3.2, 3.3]. Le thème de l'impression (`EXPORT_CSS` et `PRINT_CSS`,
`src/export/styles.ts`) se traduit presque entièrement :

```css
body {
  color: #1f2328;
}
h1,
h2 {
  border-bottom: 0.75pt solid #d0d7de;
  padding-bottom: 0.3em;
}
h6 {
  color: #59636e;
}
code {
  color: #9a3412;
  background-color: #f6f8fa;
}
pre {
  background-color: #f6f8fa;
  border: 0.75pt solid #d0d7de;
  padding: 0.8em 1em;
}
blockquote {
  color: #59636e;
  border-inline-start: 3pt solid #d0d7de;
  padding-inline-start: 1em;
}
hr {
  border-top: 1.5pt solid #d0d7de;
}
th {
  background-color: #f6f8fa;
}
```

Ce qui ne se traduit pas : coins arrondis, puces par niveau, et surtout **les couleurs
des mots dans un bloc de code**. Un `pre` contient du texte, pas des éléments [L 3.1] ;
seul un paragraphe peut contenir des directives en ligne (`:kw[for]`), mais il fusionne
les espaces et retire ceux de tête [L 6.1] : l'indentation serait perdue. La
remplacer par des espaces insécables changerait le texte copié (3 bis). **La
coloration syntaxique demande un changement de PMD** (proposition 1, section 8.3).

### 3.2 Thème proposé et coût

Le thème de l'impression, avec Noto Sans à la place de Noto Serif et les marges de
l'impression : **69 387 octets** au lieu de 70 570 sur le document de référence. Les
couleurs ne coûtent rien de mesurable, et les sous-ensembles de Noto Sans sont plus
petits que ceux de Noto Serif :

| Face (jeu de 713 caractères) | Noto Serif (actuel) | Noto Sans |
| ---------------------------- | ------------------: | --------: |
| Regular                      |             126 200 |   111 788 |
| Italic                       |             135 028 |   117 436 |
| Bold                         |             126 296 |   111 892 |
| Bold Italic                  |             134 924 |   117 240 |
| Total                        |             522 448 |   458 356 |

Noto Sans 2.015 : même dépôt, même version et même découpe que les faces actuelles
([`NotoSans-v2.015.zip`](https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSans-v2.015/NotoSans-v2.015.zip),
SHA-256 `0c34df07…958f5`).

## 3 bis. Copier-coller depuis le PDF

### 3 bis.1 Constat

Cause, dans `pmd-layout` : chaque mot est placé à sa position, et une espace n'est
écrite qu'**après** un mot, quand le suivant est plus loin ou sur une autre ligne
([P `pdf.rs` l. 381 à 405, `space_after`]). L'indentation n'est jamais écrite, et le
dernier mot d'une ligne de code reçoit une espace en trop.

Blocs de code du document de référence (16 lignes indentées, dont 3 par
tabulations), lignes retrouvées à l'identique :

| PDF                      | poppler 24.02.0 | PDFium 156.0.8076.0 |              MuPDF 1.28.7 | pdf.js 5.7.284 |
| ------------------------ | --------------: | ------------------: | ------------------------: | -------------: |
| PDF actuel               |            0/16 |                0/16 |                      0/16 |           0/16 |
| « Imprimer… » (Chromium) |            0/16 |                0/16 | 13/16 (espaces seulement) |           0/16 |

PDFium et MuPDF ajoutent en plus une espace en fin de chaque ligne du PDF actuel.
**Le PDF d'« Imprimer… » ne fait guère mieux** : aujourd'hui, ni l'un ni l'autre ne
permet de copier un bloc de code indenté.

Moteurs et lecteurs : poppler (lecteurs de Linux) ; PDFium (Chrome, et l'ancien
lecteur d'Edge) ; MuPDF (SumatraPDF) ; pdf.js (Firefox). Le lecteur intégré d'Edge
utilise désormais le moteur d'Adobe Acrobat : déploiement commercial depuis octobre
2025, ancien moteur retiré en juin 2026
([annonce de Microsoft](https://techcommunity.microsoft.com/blog/edgeinsider/microsoft-edge-and-adobe-partner-to-improve-the-pdf-experience/3733481)).
Acrobat et Edge ne sont pas essayables ici. Extraction faite par les API des moteurs,
proches de ce que copie le lecteur (pdf.js : `getTextContent`, base de la sélection
de Firefox).

### 3 bis.2 Solutions essayées

Petit bloc Python (3 lignes à tabulations, 2 à espaces, 1 ligne vide), écrit de cinq
façons dans un PDF fait à la main (Courier) ; fichiers gardés pour la recette sous
Windows dans [`pdf-rendu/copie/`](pdf-rendu/copie/).

| Variante                                                                                                                  | poppler                     | PDFium   | MuPDF                                      | pdf.js |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------- | -------- | ------------------------------------------ | ------ |
| 1. Placé sans espaces (comme `pmd-layout`)                                                                                | rien                        | rien     | rien                                       | rien   |
| 2. Espaces écrites (tabulation en espaces)                                                                                | rien                        | 1 espace | **espaces**                                | rien   |
| 3. `/ActualText` sur la ligne                                                                                             | **tout sauf la ligne vide** | rien     | rien                                       | rien   |
| 4. `/ActualText` sur l'indentation                                                                                        | idem                        | rien     | rien                                       | rien   |
| 5. **Combinée** : espaces écrites dans un `/ActualText` de la ligne, qui porte aussi les sauts des lignes vides suivantes | **bloc identique**          | rien     | espaces, 1 tabulation sur 3, sauts en trop | rien   |

« rien » : l'indentation disparaît (PDFium la réduit à une espace). **Aucune variante
ne garde la ligne vide, sauf la cinquième dans poppler.**

### 3 bis.3 Proposition

- **Dans `pmd-layout`** (à proposer aux auteurs, proposition 3, section 8.3) : en
  `pre`, écrire les espaces de tête comme glyphes d'espace (ils ne peignent rien),
  entourer chaque ligne d'un `/ActualText` qui donne le texte exact (tabulations, et
  sauts des lignes vides qui suivent), et ne plus écrire d'espace après le dernier
  mot d'une ligne de code. `pmd-layout` sait déjà écrire `/ActualText` ([P `pdf.rs`
  l. 563 à 568]). Aucun caractère qui change le texte copié (pas d'espace insécable).
- **Résultat attendu** : identique dans poppler (mesuré), espaces gardées dans MuPDF
  (mesuré), probablement identique dans Acrobat et Edge (qui suivent `/ActualText` ;
  à vérifier avec `pdf-rendu/copie/5-combine.pdf`). **Firefox et PDFium : pas de
  correction possible depuis le PDF.** La copie fidèle passe alors par le bouton
  « Copier » du HTML exporté, ou par le fichier Markdown lui-même.
- **Test automatique prévu** : sur `tests/fixtures/pmd-pdf/14-code.pmd`, extraction
  par `pdftotext` (poppler, dans le job `pmd` de la CI) et comparaison octet pour
  octet avec les blocs du document ; MuPDF en second si on accepte `pymupdf` en CI.

## 4. Poids

| Document                           | « Imprimer… », corps TrueType | « Imprimer… », corps Inter (Type 3) |      PDF actuel |     Proposition | Imprimer (TrueType) / proposition |
| ---------------------------------- | ----------------------------: | ----------------------------------: | --------------: | --------------: | --------------------------------: |
| `pdf-rendu/reference.md` (5 pages) |                       226 127 |                             277 772 |          70 570 |         115 631 |                          **2,0×** |
| `docs/demo.md` (3 pages)           |                       130 855 |                             165 492 |          26 556 |          56 050 |                          **2,3×** |
| `docs/MISES-A-JOUR-ETUDE.md`       |               436 510 (10 p.) |                     529 094 (10 p.) | 105 716 (16 p.) | 108 093 (14 p.) |                          **4,0×** |
| `README.md` (12 à 13 pages)        |                       832 915 |                             902 798 |         710 659 |         710 417 |                         **1,17×** |

Octets. « Proposition » : thème de l'impression, Noto Sans, formules et diagrammes en
formes vectorielles. Les captures de la section 1 sont celles du corps en Inter. Le
README est fait de captures d'écran : ses images pèsent
522 734 octets chez Chromium et 624 967 chez `pmd-layout`, qui recompresse les PNG
transparents avec son propre `deflate` sans les filtres de ligne du PNG ([P
`pdf.rs` l. 964 et suivantes, `flate.rs`]) : amélioration à proposer aux auteurs.

Le PDF de Chromium est lourd par ses flux de page (193 683 octets contre 67 734 pour
l'étude, corps en Inter) et par son balisage : sans balisage (corps en Inter), 235 458
octets pour le document de référence et 314 914 pour l'étude.

**Réponse à l'objectif** : la proposition reste **2,0 à 4,0 fois plus légère**
qu'« Imprimer… » sur les documents de texte (2,4 à 4,9 fois avec Inter), et un peu
plus légère sur un document fait d'images. Chaque formule coûte environ 4 Ko, chaque diagramme environ 12 Ko.

## 5. Reproductibilité

- `producePmd` puis `pmd pdf` sur le même document : **mêmes octets** (vérifié avec
  `cmp`, deux exports à une seconde d'écart). Le PDF de `pmd-layout` n'a ni date ni
  identifiant.
- PDF de Chromium : différent à chaque impression (`/CreationDate`, `/ModDate`, `/ID`).
- Aucune ressource externe ni réseau : polices embarquées, Mermaid et KaTeX livrés avec
  Celvrite. Le PNG dépend du moteur (anticrénelage différent sous WebView2, WebKitGTK et
  WKWebView) : **pas reproductible d'un système à l'autre**. Les formes vectorielles le
  sont si la mise en page de Mermaid et de KaTeX utilise les mêmes polices embarquées
  (Noto Sans, polices de KaTeX) ; les mesures de texte de deux moteurs peuvent encore
  différer d'une fraction de pixel. Test proposé : même SVG d'entrée, mêmes contours en
  sortie (fonction pure, sous Node).

## 6. Ce qui ne pourra pas être identique

- **Écriture de droite à gauche** : `pmd-layout` `d2d8b89` refuse l'hébreu
  (`not-implemented`) et l'arabe (`unsupported-script`) ([P `text.rs`,
  `check_script`]) ; « Imprimer… » les rend.
- **Coloration syntaxique, puces par niveau, coins arrondis, appels de note en
  exposant, position verticale des formules en ligne** : absents de PMD (sections 1
  à 3).
- **Police** : Segoe UI et Consolas ne sont pas redistribuables ; Noto Sans et Noto
  Sans Mono en sont proches, pas identiques.
- **Émojis** (polices en couleur refusées par PMD : `bad-font`) et **chinois,
  japonais, coréen** (polices de plusieurs mégaoctets) : `⚙` et les autres symboles
  hors de Noto Sans Math restent refusés.
- **Coupure des pages** : polices et métriques différentes, et Chromium réduit toute
  la page quand un tableau dépasse (10 pages contre 14 pour l'étude), là où `pmd-layout`
  garde 11 pt et signale la ligne trop large.
- **Copie du code dans Firefox et les lecteurs à PDFium** (3 bis).

## 7. Rôle d'« Imprimer… »

Il reste disponible sous Windows. Ce qu'il garde :

- la coloration syntaxique, les puces par niveau, les coins arrondis, les appels de
  note en exposant, la position exacte des formules en ligne ;
- l'écriture de droite à gauche, les émojis, les écritures d'Asie et tout caractère
  qu'a une police du système ;
- l'impression **sur papier** et les options du dialogue (imprimante, recto verso,
  pages choisies).

À dire dans la documentation (README, section des limites, et aide de la question des
pertes) : « Exporter en PDF » est le chemin conseillé (plus léger, mêmes octets à
chaque export, sur les trois systèmes) ; « Imprimer… » sert pour le papier et pour ce
que PMD ne sait pas faire, au prix d'un fichier plus lourd. La question des pertes,
qui propose déjà « Imprimer… » pour un refus (I4), resterait la même.

## 8. Effets, découpage et décisions

### 8.1 Taille de Celvrite

| Changement                                                   |               Effet sur le binaire |
| ------------------------------------------------------------ | ---------------------------------: |
| Noto Sans à la place de Noto Serif (PDF et export PMD)       |                     −64 092 octets |
| Noto Sans en plus de Noto Serif (PDF seulement)              |                    +458 356 octets |
| Face de secours des flèches (Noto Sans Math découpée)        |                     +12 256 octets |
| TTF de KaTeX (formules en formes)                            |                    +513 664 octets |
| Conversion en formes (TypeScript, chargée au premier export) | quelques dizaines de Ko, à mesurer |

Aucune dépendance npm ou Rust nouvelle dans la voie proposée ; le paquet chargé au
démarrage ne change pas (export chargé à la demande).

### 8.2 Tests et CI

- **Références PMD** : changer la police ou le thème change les 18 fichiers de
  `tests/fixtures/pmd/` et les PDF de référence (test
  `export_pdf_markdown_identique_a_pmd_pdf`) : à régénérer, une fois.
- **Nouveaux tests sous Node** : conversion du texte en contours (SVG d'entrée,
  contours attendus), passage par `svgDrawable`, échappement du texte de
  remplacement, pertes annoncées quand une conversion échoue.
- **Navigateur** : la mise en page de KaTeX et de Mermaid demande un vrai moteur
  (jsdom ne mesure pas le texte). Proposé : un job de CI avec Chrome sans interface
  qui exporte `pdf-rendu/reference.md` et vérifie le PDF (nombre de pages, aucune
  perte `math` ou `diagram`, extraction du texte). Durée estimée, non mesurée : une à
  deux minutes (ici, rendu et impression d'un document : moins d'une seconde, plus le
  démarrage de Chrome et de Vite).
- **Copie** : `pdftotext` sur `14-code.pmd` (3 bis), dès que `pmd-rs` aura la
  correction.

### 8.3 Propositions aux auteurs de PMD

1. **Couleurs dans un bloc de code** : par exemple des plages nommées dans un bloc de
   code (`{spans="kw:0-6 str:20-25"}`, stylées par `.kw { color }`), ou des
   directives en ligne permises dans un bloc qui garde les espaces. Sans cela, pas de
   coloration syntaxique.
2. **`vertical-align` pour les images en ligne** (longueur sous la ligne de base),
   pour les formules ; et le même décalage pour du texte, pour les appels de note en
   exposant.
3. **Copie du code** : espaces de tête écrites, `/ActualText` par ligne de `pre`, pas
   d'espace après le dernier mot (3 bis.3) ; et, à part, garder les filtres de ligne
   des PNG transparents (section 4).

### 8.4 Découpage proposé

1. **Thème et police** : Noto Sans, couleurs et filets de l'impression, marges, front
   matter montré, face de secours des flèches ; références régénérées.
2. **Diagrammes en formes** : police embarquée pour Mermaid à l'export, texte en
   contours, ombres en formes translucides, pertes si échec.
3. **Formules en formes** : relevé du DOM de KaTeX, TTF de KaTeX, décalage vertical
   accepté (ou attente de la proposition 2).
4. **Bouton « Copier »** (section 9), indépendant des trois autres.
5. **Copie depuis le PDF** : quand `pmd-rs` aura la correction (mise à jour du commit
   épinglé, avec ses propres vérifications).

Chaque étape avec sa recette Windows ; documentation d'« Imprimer… » à la première.

### 8.5 Décisions pour EsyrisX

1. **Police du PDF** : Noto Sans. _Recommandé_ : oui, et la même pour l'export PMD
   (binaire plus léger de 64 Ko, un seul jeu de polices).
2. **Thème de l'impression** dans le PDF (couleurs, filets, marges). _Recommandé_ :
   oui.
3. **Front matter** montré en encadré, comme à l'impression. _Recommandé_ : oui.
4. **Flèches** : face de secours Noto Sans Math découpée aux flèches (12 Ko).
   _Recommandé_ : oui ; opérateurs mathématiques en plus seulement sur demande
   (45 Ko).
5. **Diagrammes** : formes vectorielles (net, moitié du poids du PNG). _Recommandé_ :
   formes.
6. **Formules** : formes vectorielles, avec les TTF de KaTeX (+514 Ko au binaire).
   _Recommandé_ : formes ; le PNG n'est pas portable pour KaTeX.
7. **Formules en ligne remontées de 4 à 7 pt** (3,8 à 6,8 pt mesurés) en attendant
   PMD. _Recommandé_ :
   accepter, le dire dans les limites, et proposer `vertical-align` aux auteurs.
8. **Ombres des diagrammes** : copie décalée translucide. _Recommandé_ : oui.
9. **Propositions aux auteurs de PMD** (8.3, les trois). _Recommandé_ : oui, par
   EsyrisX ou la supervision.
10. **Objectif de copie** : identique dans poppler et Acrobat/Edge, espaces dans
    SumatraPDF ; Firefox hors d'atteinte depuis le PDF. _Recommandé_ : accepter cette
    limite et la documenter.
11. **Bouton « Copier »**, mode formaté : sans permission Tauri (section 9).
    _Recommandé_ : oui.
12. **Bouton « Copier »**, export HTML : script de 465 octets autorisé par son
    empreinte. _Recommandé_ : oui.
13. **Bouton « Copier » dans la 0.6.0** ou à part. _Recommandé_ : dans la 0.6.0, en
    première étape (petit, indépendant, utile tout de suite).
14. **Vrai PDF d'« Imprimer… »** de `pdf-rendu/reference.md` sous Windows (rédacteur
    choisi par EsyrisX), pour confirmer poids et rendu. _Recommandé_ : oui, avant la
    première étape.

## 9. Bouton « Copier » sur les blocs de code

### 9.1 Mode formaté

- **Où** : la vue des blocs de code (`codeBlockView`, `src/editor/rich-mermaid.ts`),
  qui habille déjà tous les blocs : un bouton hors du contenu modifiable
  (`contenteditable="false"`, en dehors de `contentDOM`), avec `stopEvent` et
  `ignoreMutation` pour que l'éditeur l'ignore.
- **Quoi** : `node.textContent` du bloc, donc le code exact (indentation, tabulations,
  lignes vides), sans les accents graves ni le langage.
- **Règles 3 et 4** : le clic ne crée aucune transaction ; le document, son Markdown
  et l'indicateur « modifié » ne changent pas. Test : clic, puis même texte sérialisé
  et aucune transaction envoyée.
- **Accessible** : visible au survol et quand le curseur est dans le bloc ;
  atteignable au clavier (bouton focalisable, et commande « Copier le bloc de code »
  dans le menu, avec raccourci, quand le curseur est dans un bloc) ; `aria-label` et
  textes dans `fr.ts` et `en.ts` ; « Copié » affiché, et annoncé par une zone
  `aria-live` polie.
- **Permission** : **aucune permission Tauri**. `navigator.clipboard.writeText`,
  appelé dans le clic (geste de l'utilisateur), écrit du texte et ne lit rien ; la page
  de l'application devrait être un contexte sûr (`*.localhost` sous Windows ; schéma
  propre de Tauri sous Linux et macOS), à vérifier sur les trois systèmes. Repli si l'API
  manque ou refuse (WebKitGTK, WKWebView, à vérifier à la recette) : greffon officiel
  `clipboard-manager`, avec la seule permission `clipboard-manager:allow-write-text`
  (jamais la lecture) ; nouvelle dépendance, donc nouvelle décision.

### 9.2 Export HTML

Prototype essayé dans Chrome 158 (annexe A) :

```js
for (const p of document.querySelectorAll("pre:not([class])")) {
  const c = p.querySelector("code") || p,
    b = document.createElement("button");
  b.type = "button";
  b.className = "ml-copy";
  b.textContent = "Copier";
  b.setAttribute("aria-label", "Copier le code");
  b.onclick = () =>
    navigator.clipboard.writeText(c.textContent).then(() => {
      b.textContent = "Copié";
      setTimeout(() => {
        b.textContent = "Copier";
      }, 1500);
    });
  const w = document.createElement("div");
  w.className = "ml-code";
  p.before(w);
  w.append(b, p);
}
```

- **465 octets** de script et 306 octets de style, intégrés au fichier ; textes dans la
  langue de l'interface au moment de l'export.
- **CSP** : la page interdit tout script (`default-src 'none'`). On n'ajoute que
  `script-src 'sha256-…'`, l'empreinte de ce script, calculée à l'export : aucun autre
  script ne peut tourner, même si un document en contenait un (le HTML brut reste
  échappé). Essai : aucun refus de la CSP.
- **Résultat** : 6 boutons (les blocs de code, y compris le diagramme en erreur ; ni
  le front matter ni le HTML brut, qui ont une classe), **6 copies sur 6 identiques à
  la source**, « Copié » affiché.
- **Sans JavaScript** : aucun bouton, page complète (8 blocs `pre` présents).
- **Impression de ce HTML** : `@media print { .ml-copy { display: none } }` ; vérifié,
  aucun « Copier » dans le PDF imprimé. Le bloc est enveloppé dans un `div` : les règles
  d'impression des `pre` restent valables.
- Ouvert depuis le disque (`file://`) : vérifié dans Chrome (`writeText` disponible,
  copie faite) ; Firefox, Edge et Safari à vérifier à la recette.

### 9.3 Hors périmètre

Code en ligne, citations et autres blocs : non demandé, non prévu.

### 9.4 Tests prévus

- Mode formaté (jsdom) : bouton présent sur chaque bloc sauf diagramme affiché ; clic
  qui appelle `writeText` avec le texte exact (tabulations, lignes vides) ; aucune
  transaction ; « Copié » puis retour ; textes des deux langues ; échec de `writeText`
  annoncé sans rien changer.
- Export HTML : empreinte de la CSP égale à celle du script écrit ; script présent
  seulement s'il y a un bloc de code ; aucun bouton dans le HTML sans JavaScript ;
  règle d'impression présente.

### 9.5 Dans la 0.6.0 ou à part

Petit, indépendant du PDF, utile tout de suite : **dans la 0.6.0, en première étape**
(décision 13).

## Annexe A : méthode

Fichiers hors du dépôt, lancés depuis `tests/etude/` (exclu par
`.git/info/exclude`), sorties dans `build-report/etude/` (ignoré par Git) :

- `harness.html`, `harness.ts` : page servie par Vite (port 1420) qui appelle
  `htmlFormat.produce` sur un document, Mermaid compris ;
- `cdp.mjs` : pilote Chrome par son protocole de débogage (WebSocket de Node 22) ;
  rend la page, l'imprime en A4 (`Page.printToPDF`, `preferCSSPageSize`, sans en-têtes,
  balisé ou non) ; `BODYFONT="Liberation Sans"` remplace la police du corps par une
  police TrueType (section 4) ;
- `pmd-etude.test.ts` : `producePmd` en A4 avec les services de `tests/helpers/pmd.ts`,
  puis `pmd pdf` ;
- `capture.mjs` : captures PNG des formules et diagrammes (feuille d'impression
  appliquée, 1×, 2×, 3×), boîte du dessin, profondeur sous la ligne de base, SVG des
  diagrammes ;
- `vecmath.mjs` : chaque formule imprimée seule, puis `pdftocairo -svg` et `usvg` ;
- `variantes.py`, `theme.py` : variantes du PMD (images, formes, thème, Noto Sans) ;
- `poids.py`, `compo.py` : poids, pages, composition (polices, images, contenu) ;
- `extract.py`, `indent.py` : extraction du texte par poppler, PDFium, MuPDF et
  pdf.js ; PDF d'essai de l'indentation ;
- `copier.mjs` : bouton « Copier » dans le HTML exporté, clic simulé, presse-papiers
  relu.

Outils et versions : Celvrite `v0.5.1` (`7139537`) ; `pmd` `d2d8b89` ; spécification
`aad68c6` ; Google Chrome for Testing 158.0.8127.107 ; Node 22.23.5 ; KaTeX 0.19.1 ;
Mermaid 13.0.0 ; `usvg` 0.51.0 ; poppler 24.02.0 (`pdftotext`, `pdfinfo`,
`pdftoppm`, `pdftocairo`) ; `qpdf` ; PDFium 156.0.8076.0 (pypdfium2 5.14.0) ; MuPDF
1.28.7 (PyMuPDF 2.3) ; pdf.js 5.7.284 (pdfjs-dist) ; `subset-font` 2.10.0 ; Noto
Sans 2.015 ; Noto Sans Math 3.000 ; polices du système Inter (corps de
l'impression, écrite en Type 3), Liberation Sans et DejaVu Sans Mono. Tous ces outils ont été installés hors du dépôt, pour la mesure seulement.
