# Corpus de fidélité du mode formaté

Chaque `NOM.md` est un document de référence. `NOM.rich.md` est ce que le mode formaté
(Milkdown 7.25, presets CommonMark + GFM) produit **après une édition** : analyse puis
sérialisation complète. Le test `tests/fixtures.test.ts` vérifie trois choses :

1. **Bascule sans édition** (brut, formaté, brut, et enregistrement en mode formaté) :
   le fichier est restitué **à l'octet près**, quel que soit son contenu, y compris
   front matter, HTML, fins de fichier sans saut de ligne. Le mode formaté ne
   sérialise rien tant qu'on n'a rien modifié.
2. **Avec édition** : la sortie est exactement `NOM.rich.md`.
3. **Stabilité** : repasser la sortie dans le mode formaté ne la change plus.

Ces fichiers ne sont pas formatés par Prettier (`.prettierignore`) et `.editorconfig`
n'y supprime pas les espaces finaux : leurs octets exacts comptent.

Régénérer après une mise à jour de Milkdown, puis **relire le diff** et mettre à jour
ce fichier :

```bash
UPDATE_FIXTURES=1 pnpm vitest run tests/fixtures.test.ts
```

## Normalisations sans perte (le rendu reste identique)

Après une édition en mode formaté, le Markdown est réécrit sous une forme canonique.
Le document affiché (HTML) est le même ; seule l'écriture change.

| Avant                                    | Après                                | Fixture |
| ---------------------------------------- | ------------------------------------ | ------- |
| Ligne horizontale `---` ou `___`         | `***`                                | 01, 04  |
| Titre souligné (`===`, `---`)            | Titre `#` / `##`                     | 04      |
| Titre de lien ou d'image entre apostrophes (`'titre'`) | Entre guillemets (`"titre"`) | 17 |
| Code indenté de 4 espaces                | Bloc délimité par ` ``` `            | 04      |
| Bloc délimité par `~~~`                  | ` ``` `                              | 04      |
| Clôture de bloc plus longue que nécessaire (` ```` ` sans ` ``` ` dans le bloc) | ` ``` ` : la plus courte qui convient ; le contenu est inchangé | 15 |
| Retour à la ligne par deux espaces       | Barre oblique inverse `\` en fin     | 04      |
| Tableau                                  | Colonnes alignées avec des espaces   | 03      |
| Entités (`&copy;`, `&amp;`, `&nbsp;`...) | Caractère direct (`©`, `&`, insécable) | 03    |
| Échappements inutiles (`1\.` en milieu de ligne) | Retirés                      | 03      |
| Texte qui ressemblerait à du HTML (`&lt;b&gt;`) | Échappé : `\<b>` (reste du texte) | -    |
| Lien wiki `[[Page]]` (hors CommonMark)   | `\[\[Page]]` : même rendu CommonMark, mais les liens wiki (Obsidian, etc.) sont cassés : **avertissement** | 10 |
| `#tag` en début de ligne                 | `\#tag` : même rendu CommonMark, mais les tags (Obsidian, etc.) sont cassés ; pas d'avertissement (trop fréquent, simple échappement) | 10 |
| Espaces en fin de ligne de fin de paragraphe | Retirés                          | 09      |
| Plusieurs lignes vides consécutives      | Une seule                            | 09      |
| Pas de saut de ligne en fin de fichier   | Un saut de ligne final ajouté        | 09      |
| Italique ou gras sur une ponctuation collée à un mot (le « . » de « entier. ») | Lettre précédente écrite en entité : `entie&#x72;*.*`. Même rendu ; `entier*.*` ne serait pas de l'italique en CommonMark. Source moins lisible, non corrigé | 11 |
| Ligne `<br />` seule (paragraphe vide écrit par Milkdown avant F1), lignes vides multiples | Supprimées : deux blocs restent séparés par une seule ligne vide. Un `<br />` au milieu d'un paragraphe est conservé | 12 |
| Bloc `$$` non fermé (fin du document ou de son conteneur, citation par exemple) | Reçoit sa clôture `$$` (même lecture que pour un bloc de code non fermé) ; résultat stable | test I2 |
| `$` dans le texte d'un lien suivi d'un `$` après le lien (`[$](u) et $x$`) | Constat, non corrigé : micromark lit d'abord une formule (priorité sur les liens, comme le code en ligne) ; le lien devient du texte (`\[$]\(<u>) et $x$`). Aucun `\$` ajouté ni retiré ; résultat stable | test « constat » |
| Formule MODIFIÉE (pas les autres) | Regénérée sous la forme `$…$` (ou `$$…$$` si un chiffre suit, ou si la formule contient un `$`) ; une formule non modifiée garde son écriture exacte | - |

Paragraphes vides (Entrée plusieurs fois en mode formaté) : non enregistrés,
comportement Markdown standard (F1). Milkdown les écrivait en `<br />` par défaut.

Nouvelles listes à puces créées en mode formaté : marqueur `-` (réglage
`bullet: "-"` de la sortie Milkdown ; le défaut de remark serait `*`).

Formules (phase 5, 5.2, fixtures 09 et 13) : **conservées à l'identique** après une
édition ailleurs dans le document, en ligne (`$x$`, `$$x$$`, espaces compris) et en
bloc (clôture `$$` ou plus longue), dans un tableau (`$a \| b$`), une liste, une
citation. Plus d'avertissement « formules » (retiré de `risks.ts`). Règle de lecture,
la même que Pandoc : une formule en ligne ne commence ni ne finit par un espace, ne
finit pas par `\`, et un `$` simple fermant n'est pas suivi d'un chiffre. Donc
« 5 $ et 10 $ », « $5 and $10 », « 3$ ou 4$ », `$3$4` restent du texte, écrit tel quel
(sans `\$`). **`$` du texte (I1)** : un `\$` écrit par l'auteur est toujours
conservé, et un `$` écrit sans `\` le reste (`\$5 et $x$`, `\$x \$y`, `$\$5$`,
`\$a et b$` sont identiques après l'aller-retour). Un `$` tapé en mode formaté
n'est écrit `\$` que s'il ouvrirait une formule, selon Pandoc (suivi d'un
non-blanc, puis un `$` plus loin dans le paragraphe précédé d'un non-blanc et non
suivi d'un chiffre) ou selon la relecture de MarkLite ; seul l'ouvrant est échappé
(taper « $5 et » devant `$x$` donne `\$5 et $x$`). Attention, comme dans Pandoc : deux montants dans la même phrase
peuvent former une formule (« $10, et 3$ » : `$` suivi d'un chiffre, puis `$` après
un chiffre) ; écrire `\$` dans ce cas. Limites connues, rares : une fausse formule qui s'étend sur plusieurs
lignes, ou dont le contenu croise de la mise en forme (`*a $ b* c$`), est relue comme
du texte littéral (la mise en forme à l'intérieur n'est pas interprétée).

Images (phase 5, 5.5, fixture 17) : l'affichage ne modifie jamais le Markdown ; la
cible est écrite telle quelle (relative, absolue, `file:///`, encodage `%20` compris),
ainsi que le texte alternatif, le titre (seules ses apostrophes deviennent des
guillemets), l'image dans un lien et l'image distante.

Tableaux (phase 5, 5.4, fixture 16) : seul le réalignement des colonnes change
(espaces de remplissage, largeur du séparateur ; `:-`, `-:` dans une colonne d'un
caractère, `:--`, `:-:`, `--:` dans une plus large). Les alignements, les `\|` (aussi
dans du code en ligne), les lignes et cellules vides écrites par l'auteur et les
tableaux réduits à leur en-tête sont conservés. Un `|` tapé dans une cellule est
écrit `\|`.

Diagrammes Mermaid (phase 5, 5.3, fixture 15) : un bloc ` ```mermaid ` reste un bloc
de code ; sa source est **conservée à l'identique** après une édition ailleurs
(en-tête `---`, `%%` et `%%{init}%%`, lignes vides, indentation, tabulations, espaces
en fin de ligne), qu'il soit valide, invalide ou vide, dans une liste ou une
citation, avec un langage écrit `Mermaid`. Seule la clôture suit la règle des blocs
de code (`~~~` et ` ```` ` inutile deviennent ` ``` `).

Blocs de code (phase 5, 5.1, fixture 14) : **conservés à l'identique**, langage et
info complète compris (` ```json title="config.json" `, que Milkdown perdait
auparavant), sans langage, langage inconnu, bloc ` ```` ` contenant un bloc ` ``` `.
La coloration est un affichage (décorations) : elle ne modifie jamais le document.

Conservés tels quels (vérifié) : marqueurs de liste `-`, `*`, `+`, numéros de départ
(`3.`), listes de tâches, `__gras__` et `_italique_`, liens automatiques, images,
HTML brut (fixture 05, identique), notes de bas de page y compris sur plusieurs
paragraphes (fixture 07, identique).

## Pertes réelles (avertissement avant le mode formaté)

Ces éléments sont **modifiés ou perdus** si on édite en mode formaté. MarkLite
avertit avant d'entrer dans ce mode (`src/markdown/risks.ts`) :

| Élément                      | Ce qui se passe après une édition                          | Fixture |
| ---------------------------- | ---------------------------------------------------------- | ------- |
| Front matter YAML (`---`)    | Détruit : devient une ligne horizontale et un titre         | 06      |
| Liens de référence `[a][b]`  | Convertis en liens en ligne ; les définitions disparaissent | 08      |
| Liens wiki `[[Page]]`        | Échappés en `\[\[Page]]` : le lien ne fonctionne plus       | 10      |
| HTML brut                    | Conservé, mais affiché comme du code, sans mise en forme    | 05      |

Le HTML est restitué fidèlement sur le corpus ; il figure dans l'avertissement parce
qu'il n'est pas rendu en mode formaté (affiché comme texte, pour la sécurité : il n'est
jamais interprété).

## Collage en mode formaté

Le texte brut collé en mode formaté est interprété comme du Markdown (module
`clipboard` de Milkdown, `src/editor/rich.ts`), sauf dans un bloc de code où il reste
littéral. Le HTML collé est filtré par le schéma ProseMirror : seuls les éléments connus
sont gardés, sans script ni attribut d'événement. Tests : `tests/paste-dom.test.ts`.

L'avertissement avant le mode formaté ne porte que sur le **document ouvert** (à
l'ouverture et au passage en mode formaté) : rien n'est vérifié au moment d'un collage.
Un front matter collé en mode formaté est donc interprété comme du Markdown ordinaire,
sans avertissement :

| Collé                                         | Après enregistrement                         |
| --------------------------------------------- | -------------------------------------------- |
| `---` / `titre: Essai` / `---` / `# Document` | `***` / `## titre: Essai` / `# Document`     |

(`---` seul devient une ligne horizontale ; une ligne de texte suivie de `---` est un
titre souligné de niveau 2 en CommonMark.) Pour coller un front matter, passer en mode
brut.
