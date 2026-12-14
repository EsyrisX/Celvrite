# Recette manuelle Windows

À faire par Jonathan, sur Windows 10 ou 11, avec l'application compilée en mode release
(`pnpm tauri build`, puis l'installateur `.msi` ou `.exe` de
`src-tauri/target/release/bundle/`). Pas avec `pnpm tauri dev` : on teste ce que
l'utilisateur installera.

Durée : environ 20 minutes. À refaire à chaque phase : les cas des phases précédentes
servent de test de non-régression.

Pour chaque cas, noter **OK**, **KO** (avec ce qui s'est passé) ou **non testé**.
Une phase n'est validée que si tous les cas sont OK ou expliqués.

## Préparation (une seule fois)

Créer un dossier `C:\recette-marklite\` contenant les fichiers ci-dessous.
**Tous les fichiers se créent avec le Bloc-notes, jamais avec MarkLite**, et **en
Markdown brut** : le Bloc-notes de Windows 11 a un mode Markdown mis en forme (barre
d'état : « Formaté ») qui échappe la syntaxe à l'enregistrement (`---` devient `\---`,
`# Titre` devient `\# Titre`). Avant de taper, cliquer sur « Formaté » dans la barre
d'état pour revenir à l'affichage du Markdown brut ; à défaut, créer le fichier en `.txt`
puis le renommer en `.md`.

- `simple.md` : quelques lignes de Markdown, créé avec le Bloc-notes, enregistré en
  **UTF-8** (fins de ligne CRLF, celles de Windows).
- `bom.md` : même contenu, enregistré avec le Bloc-notes en **UTF-8 avec BOM**.
- `ansi.md` : un texte avec des accents (« éèà »), enregistré en **ANSI**. Vérifier
  avec `Format-Hex .\ansi.md` que l'on voit l'octet `E9` (é en ANSI), et **pas**
  `C3 A9` (é en UTF-8) : sinon le fichier n'est pas en ANSI et le cas 1.8 ne teste rien.
- `lecture-seule.md` : un fichier quelconque, puis clic droit, Propriétés, cocher
  **Lecture seule**.
- `front-matter.md` : le contenu du bloc ci-dessous, **sans aucun espace en début de
  ligne et sans ligne vide au-dessus** : la toute première ligne du fichier doit être
  exactement `---`. Contrôle : `Format-Hex .\front-matter.md | Select-Object -First 1`
  doit commencer par `2D 2D 2D 0D 0A` ; un `5C` (barre oblique inverse) au début
  signifie que le Bloc-notes a échappé le texte.

```
---
titre: Essai
---

# Document
```

- `gros.md` : un fichier Markdown de plus de 100 Ko (copier-coller un long texte
  plusieurs fois).

Pour vérifier les octets d'un fichier, ouvrir PowerShell dans le dossier :

```powershell
Format-Hex .\simple.md | Select-Object -First 3   # 0D 0A = CRLF ; EF BB BF au début = BOM
Get-FileHash .\simple.md                            # empreinte, pour comparer avant / après
```

## Phase 1 : fichiers et mode brut

| # | Cas | Attendu |
|---|---|---|
| 1.1 | Lancer l'application | Fenêtre ouverte en moins de 2 s, titre « Sans titre - MarkLite » |
| 1.2 | Ctrl+O, ouvrir `simple.md` | Contenu affiché, coloration Markdown, nom du fichier dans le titre |
| 1.3 | Noter `Get-FileHash simple.md`, puis Ctrl+S sans rien modifier | Empreinte identique (fichier inchangé) |
| 1.4 | Modifier une ligne | « ● » apparaît dans le titre |
| 1.5 | Ctrl+Z jusqu'au texte d'origine | Le « ● » disparaît |
| 1.6 | Modifier, Ctrl+S, rouvrir dans le Bloc-notes | Modification présente, fichier toujours en CRLF (`Format-Hex` : `0D 0A`) |
| 1.7 | Ouvrir `bom.md`, modifier, Ctrl+S | BOM conservé (`EF BB BF` au début) |
| 1.8 | Ouvrir `ansi.md` | Refus avec un message clair en français, fichier non modifié |
| 1.9 | Ouvrir `lecture-seule.md`, modifier, Ctrl+S | Message d'erreur clair, le document reste marqué modifié, fichier intact |
| 1.10 | Ctrl+N, taper du texte, Ctrl+S | Dialogue « Enregistrer sous » ; un nom sans extension donne un fichier `.md` |
| 1.11 | Ouvrir `simple.md` dans Word ou Excel (fichier verrouillé), puis modifier et Ctrl+S dans MarkLite | Message d'erreur clair ou enregistrement réussi ; jamais de fichier vide ou tronqué |
| 1.12 | Enregistrer un fichier dans un dossier **OneDrive** synchronisé | Enregistrement réussi, pas de fichier `.marklite-tmp` qui traîne |
| 1.13 | Modifier, puis fermer la fenêtre (croix) | Question « Enregistrer ? » ; **Annuler** garde la fenêtre ouverte, **Ne pas enregistrer** ferme |
| 1.14 | Modifier, cliquer plusieurs fois vite sur la croix | Une seule question |
| 1.15 | Modifier, Alt+F4 | Même question qu'en 1.13 |
| 1.16 | Thème sombre de Windows (Paramètres, Personnalisation, Couleurs) | L'application suit le thème |
| 1.17 | Explorateur : après les essais, afficher les fichiers cachés dans `C:\recette-marklite\` | Aucun fichier `.marklite-tmp` restant |

## Phase 2 : mode formaté

| # | Cas | Attendu |
|---|---|---|
| 2.1 | Ouvrir `simple.md`, Ctrl+E | Indicateur de chargement la première fois, puis rendu formaté (titres, listes, gras) |
| 2.2 | Ctrl+E de nouveau, sans rien modifier, puis Ctrl+S | `Get-FileHash` identique à avant : **zéro octet modifié** |
| 2.3 | Mode formaté : modifier un mot, revenir en brut (Ctrl+E) | La modification est visible en brut ; « ● » présent |
| 2.4 | Juste après 2.3, Ctrl+Z en mode brut | Retour au texte d'avant la modification faite en mode formaté |
| 2.5 | Mode formaté : Ctrl+B sur un mot | Le mot passe en gras ; Ctrl+E ne met **pas** de code en ligne (il bascule de mode) |
| 2.6 | Mode formaté : cocher une case d'une liste de tâches `- [ ]` | La case se coche, « ● » apparaît, en brut on voit `- [x]` |
| 2.7 | Mode formaté : clic sur un lien `https://...` | La fenêtre de l'application ne navigue pas vers le site |
| 2.8 | Ouvrir `front-matter.md`, Ctrl+E | Avertissement en français (front matter) ; **Rester en mode brut** ne change rien |
| 2.9 | Ouvrir `gros.md`, Ctrl+E | Avertissement de taille ; si on continue, noter le temps d'affichage : ______ s |
| 2.10 | Mode formaté actif, ouvrir `front-matter.md` | Retour automatique en brut avec un message d'information |
| 2.11 | Curseur au milieu d'un long document, Ctrl+E dans les deux sens | Le curseur reste à peu près au même endroit |
| 2.12 | Mode formaté avec des modifications, fermer la fenêtre | Question « Enregistrer ? » comme en 1.13 |
| 2.13 | En brut, taper un paragraphe contenant `<b>texte</b>`, puis Ctrl+E | Avertissement « HTML brut » ; après **Passer en mode formaté**, `<b>texte</b>` est affiché comme du texte, pas interprété |
| 2.14 | Gestionnaire des tâches, onglet Processus, au repos, après 2.1 : déplier le groupe MarkLite | Mémoire **totale du groupe** (MarkLite + processus WebView2) : ______ Mo ; processus principal seul : ______ Mo |

## Résultat

- Version testée (commit) : ______
- Windows (version) : ______
- Date : ______
- Cas KO : ______
