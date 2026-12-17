# Diagrammes Mermaid

Un organigramme simple :

```mermaid
flowchart LR
  A[Début] --> B{Choix}
  B -->|oui| C[Suite]
  B -->|non| D[Fin]
```

Configuration en tête, commentaires, lignes vides, indentation et tabulation :

```mermaid
---
title: Commande
config:
  theme: forest
---
flowchart TD
  %% un commentaire
    A --> B

	B --> C   
%%{init: {"flowchart": {"curve": "linear"}}}%%
```

Une séquence avec un titre accessible :

```mermaid
sequenceDiagram
  accTitle: Échange de messages
  accDescr: Alice salue Bob
  Alice->>Bob: Bonjour
  Bob-->>Alice: Salut
```

Un diagramme invalide reste dans le fichier tel quel :

```mermaid
flowchart LR
  A -- B -->
```

Clôtures différentes :

~~~mermaid
pie title Parts
  "A" : 40
  "B" : 60
~~~

````mermaid
flowchart LR
  A --> B
````

Bloc vide :

```mermaid
```

Majuscules dans le langage :

```Mermaid
graph TD
  X --> Y
```

Dans une liste :

- point

  ```mermaid
  flowchart LR
    P --> Q
  ```

> Dans une citation :
>
> ```mermaid
> flowchart LR
>   R --> S
> ```
