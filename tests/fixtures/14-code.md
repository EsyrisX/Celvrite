# Blocs de code

Avec langage :

```javascript
function carre(x) {
  return x * x; // commentaire
}
```

```python
def carre(x):
    """Documentation."""
    return x ** 2
```

Alias courant :

```ts
const n: number = 42;
```

Sans langage :

```
texte brut, pas de couleurs
```

Langage inconnu :

```brainfrak
+++[>++<-]
```

Info avec attributs :

```json title="config.json"
{ "cle": [1, 2, true, null] }
```

Code qui ressemble à du HTML dangereux :

```html
<script>alert("non")</script>
<img src=x onerror="alert(1)">
```

Bloc à quatre accents graves contenant un bloc à trois :

````markdown
```js
console.log("imbriqué");
```
````

Code en ligne : `x = $y$` et un `$` seul.

Diagramme (pas de couleurs, rendu en phase 5, étape 2) :

```mermaid
graph TD
  A --> B
```
