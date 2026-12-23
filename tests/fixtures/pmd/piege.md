---
title: Document piégé
author: EsyrisX
date: 2026-12-23
keywords: [pmd, export]
tags: essai
layout: post
---
# Document piégé {inutile}

Un paragraphe avec un cœur, une espace fine insécable et des « guillemets ».
%PMD:end en début de ligne dans le texte.
\%PMD:body déjà échappé.

Ligne avec un retour chariot seulpuis la suite.

Fin de phrase avec emphase sur la ponctuation : entie&#x72;*.*

Lien [dangereux](javascript:alert(1)), lien [relatif](autre.md), lien [sûr](https://example.org "Titre"),
[ancre présente](#tableaux), [ancre absente](#nulle-part) et <https://example.com>.

Lien par [référence][ref] ; [définition inutilisée] reste du texte.

[ref]: https://example.net/ref
[inutilisee]: https://example.net/jamais

<div class="x">HTML brut en bloc</div>

Du <b>HTML</b> en ligne et un commentaire <!-- caché -->.

Formule en ligne $\int_0^1 x\,dx$ et en bloc :

$$
a \, b \; c
$$

::: note
Pas une directive, :abbr[x]{y=z} non plus.
:::

Un tilde ~seul~ et ~~barré~~.

## Tableaux

| Code | Valeur |
|:--|--:|
| `a|b` | 1 € |
| `c\|d` | 2 |
| trop | de | cellules |
| seule |

## Titre qui finit par #

## Langage C\#

- [ ] tâche
- [x] faite
  1. imbriquée

3. commence à trois
4. suite

```text
%PMD:end dans un bloc de code
\%PMD:style déjà échappé
```

Image locale : ![paysage](landscape.svg), GIF : ![animé](anim.gif), distante : ![loin](https://example.org/a.png).

Une note[^1] et un lien wiki [[Page]].

[^1]: Texte de la note.

## Été à l'école

## Cœur d'Œuvre

## ?!

## ?!

## 2026 : bilan

## Été à l'école

Liens Q1 : [école](#été-à-lécole), [œuvre](#cœur-dœuvre), [ponctuation](#-1), [bilan](#2026--bilan), [double](#été-à-lécole-1).
