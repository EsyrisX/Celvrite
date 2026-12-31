---
titre: Document de référence du rendu PDF
version: 0.6.0
mots-clés: [pdf, rendu, étude]
---

# Document de référence du rendu PDF

Ce document contient tout ce que Celvrite affiche, pour comparer le PDF exporté
(chaîne PMD) et le PDF d'« Imprimer… ». Texte en **gras**, en _italique_, en
_**gras italique**_, ~~barré~~, `code en ligne`, et une ligne coupée par deux espaces  
juste ici. Lettres accentuées : à â ç é è ê ë î ï ô ù û ü ÿ œ æ ; grec : α β γ Ω.

## Titres de niveau 2

### Titre de niveau 3

#### Titre de niveau 4

##### Titre de niveau 5

###### Titre de niveau 6

## Liens

Lien externe : [site de Celvrite](https://github.com/EsyrisX/Celvrite). Lien
automatique : <https://example.com>. Lien vers une ancre : [voir les tableaux](#tableaux).
Lien relatif : [le README](../../README.md). Adresse courriel : <contact@example.com>.

## Listes

- Premier point
- Deuxième point, assez long pour revenir à la ligne dans une page A4 avec des marges
  ordinaires, afin de voir l'alignement du retrait.
  - Sous-point
    - Sous-sous-point
- Troisième point

1. Un
2. Deux
   1. Deux point un
   2. Deux point deux
3. Trois

Cases à cocher :

- [x] Tâche faite
- [ ] Tâche à faire
- [ ] Tâche avec `code` et **gras**

## Citations

> Une citation simple, sur deux lignes dans la source,
> qui forme un seul paragraphe.
>
> > Une citation imbriquée.

---

## Code

En ligne : `const x = 1;` et `a < b && c > d`.

```typescript
// Indentation par espaces, ligne vide, tabulation.
export function somme(valeurs: number[]): number {
  let total = 0;
  for (const v of valeurs) {
    if (v > 0) {
      total += v;
    }
  }

  return total;
}
```

```python
def table(n):
	"""Tabulations de tête (un et deux)."""
	for i in range(n):
		print(i, i * i)
```

```rust
fn main() {
    let mots = vec!["un", "deux"];
    for (i, m) in mots.iter().enumerate() {
        println!("{i} : {m}");
    }
}
```

```
Bloc sans langage :
    quatre espaces de retrait
        huit espaces de retrait
```

```json
{ "nom": "Celvrite", "version": "0.6.0", "liste": [1, 2, 3], "actif": true }
```

## Tableaux

| Colonne à gauche                 | Au centre | À droite |
| :------------------------------- | :-------: | -------: |
| un                               |   deux    |        3 |
| texte plus long dans une cellule |  `code`   | **4,50** |
| α                                |     β     |        γ |

## Images

PNG : ![Schéma PNG](schema.png)

JPEG : ![Photo JPEG](photo.jpg)

SVG : ![Paysage SVG](paysage.svg)

## Notes

Une phrase avec une note[^1], puis une autre[^longue].

[^1]: Première note.

[^longue]: Note plus longue, avec du **gras** et un lien [exemple](https://example.com).

## Formules

En ligne : $E = mc^2$, puis $\frac{a}{b} + \sqrt{x^2 + y^2}$ et $\sum_{i=1}^{n} i = \frac{n(n+1)}{2}$.

En bloc :

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

$$
A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}
$$

## Diagrammes

```mermaid
flowchart LR
  A[Document] --> B{Export}
  B -->|PDF| C[pmd-layout]
  B -->|Imprimer| D[WebView]
```

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant C as Celvrite
  U->>C: Exporter en PDF
  C-->>U: Fichier écrit
```

Diagramme en erreur :

```mermaid
flowchart LR
  A -->
```

## HTML brut

<div>Du HTML brut, montré comme du texte.</div>

Fin du document.
