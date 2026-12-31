# Recette manuelle Windows

À faire par EsyrisX, sur Windows 10 ou 11, avec l'application compilée en mode release
(`pnpm tauri build`, puis l'installateur `.msi` ou `.exe` de
`src-tauri/target/release/bundle/`). Pas avec `pnpm tauri dev` : on teste ce que
l'utilisateur installera.

Depuis la 0.5.0 (décision D11), les installateurs des artefacts de `release.yml` et des
releases ont des **noms stables, sans numéro de version** : `Celvrite-windows-x64-setup.exe`
(recommandé), `Celvrite-windows-x64-en-US.msi` et `Celvrite-windows-x64-fr-FR.msi`. La
version se lit dans « À propos de Celvrite » (en bas des Paramètres) et dans le titre
de la page de la release. Les sections des versions précédentes gardent les noms de
leur époque (`Celvrite_0.4.0_x64-setup.exe`…), qui sont ceux de leurs releases.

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
- `front-matter.md` : **le créer avec PowerShell**, pas avec le Bloc-notes (le Bloc-notes
  de Windows 11 en mode « Formaté » ajoute des `\` et des lignes vides). Dans
  `C:\recette-marklite` :
  `[IO.File]::WriteAllText("$PWD\front-matter.md", "---`r`ntitre: Essai`r`n---`r`n`r`n# Document`r`n")`
  Contrôle : `Format-Hex .\front-matter.md` doit commencer par `2D 2D 2D 0D 0A 74`
  (un `5C` au début signifie que le fichier a été échappé).
  **Ne jamais enregistrer ce fichier depuis le Bloc-notes** ; en cas de doute, le recréer
  avec la commande.
- `gros.md` : **le créer avec PowerShell** (environ 150 000 caractères, nettement
  au-dessus du seuil de 100 Ko) :
  `[IO.File]::WriteAllText("$PWD\gros.md", "# Gros`n`n" + ("Ligne de texte pour le test de taille.`n" * 4000))`
  Contrôle : `[IO.File]::ReadAllText("$PWD\gros.md").Length` affiche plus de 150 000.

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

## Phase 3 : barre de mise en forme (étape 1 : tâches 3.1 à 3.4)

Fichier de travail : une copie de `simple.md` (`barre.md`), créée au Bloc-notes en
Markdown brut, avec au moins un titre, trois paragraphes et une liste.

| # | Cas | Attendu |
|---|---|---|
| 3.1 | Ouvrir `barre.md`, regarder la barre, puis Ctrl+E et regarder de nouveau | Même barre dans les deux modes, chaque bouton a une infobulle (nom, et raccourci pour Annuler / Rétablir) |
| 3.2 | Mode brut : sélectionner un mot, cliquer **Gras** | Le mot devient `**mot**`, le bouton Gras apparaît enfoncé, « ● » dans le titre |
| 3.3 | Juste après 3.2 : **un seul** Ctrl+Z | Le texte redevient exactement l'original ; le « ● » disparaît |
| 3.4 | Refaire 3.2 et 3.3 avec Italique, Barré, Code en ligne, en brut puis en formaté | Même comportement dans les deux modes ; un seul Ctrl+Z annule chaque commande |
| 3.5 | Mode brut : sélectionner trois lignes, cliquer **Liste à puces**, puis **Liste numérotée**, puis **Liste de tâches** | Chaque ligne reçoit le bon marqueur (`- ` ; puis `1. `, `2. `, `3. ` ; puis `- [ ] `) ; un seul Ctrl+Z annule chaque étape |
| 3.6 | Citation, Bloc de code, Ligne horizontale, dans les deux modes | Insérés au bon endroit ; un seul Ctrl+Z les annule |
| 3.7 | Menu **Style du paragraphe** à la souris : Titre 2, puis Paragraphe | La ligne devient `## ...` puis redevient un paragraphe |
| 3.8 | Même menu au clavier : Tab jusqu'au menu, Entrée, flèches, Entrée ; puis rouvrir et Échap | Le titre choisi est appliqué ; Échap ferme le menu sans rien changer |
| 3.9 | Déplacer le curseur dans un mot en gras, puis dans une liste, puis dans un titre 3 | Gras enfoncé, puis Liste enfoncée, puis « Titre 3 » affiché par le menu ; idem en mode formaté |
| 3.10 | Ouvrir un document sans rien modifier : **Annuler** et **Rétablir** | Grisés tant qu'il n'y a rien à annuler ou rétablir ; actifs ensuite |
| 3.11 | Tab depuis le premier bouton de la barre | Le focus passe d'un bouton à l'autre dans l'ordre, sans sauter de bouton |
| 3.12 | Noter `Get-FileHash barre.md` ; ouvrir, cliquer dans le texte, survoler les boutons, Ctrl+E deux fois, Ctrl+S sans rien modifier | Empreinte identique : afficher la barre et déplacer le curseur ne modifient rien |
| 3.13 | Mode formaté : une commande, puis Ctrl+Z, puis Ctrl+S | `Get-FileHash` identique à l'origine |


## Phase 3 : insertions, raccourcis et zoom (étape 2 : tâches 3.5 à 3.8)

Préparation : dans `C:\recette-marklite\`, un sous-dossier `images\` avec une image
`photo.png` et une image `ma photo (1).png` ; si possible une image sur un autre lecteur
(clé USB, `D:`). `barre.md` doit être enregistré dans `C:\recette-marklite\`.

| # | Cas | Attendu |
|---|---|---|
| 3.14 | Sélectionner un mot, Ctrl+K, saisir `https://exemple.fr`, Entrée (dans les deux modes) | Dialogue avec le focus dans le champ ; le mot devient un lien ; le focus revient au texte |
| 3.15 | Ctrl+K, saisir `javascript:alert(1)`, Entrée ; puis Échap | Refus avec un message clair, dialogue toujours ouvert ; Échap ferme sans rien changer |
| 3.16 | Bouton Image, champ « Adresse ou chemin de l'image » : `https://exemple.fr/a.png` | `![...](https://exemple.fr/a.png)` inséré ; en mode formaté, l'image distante ne s'affiche pas (normal) |
| 3.17 | Bouton Image, « Choisir un fichier… » : `images\photo.png`, puis `images\ma photo (1).png` | `images/photo.png` puis `images/ma%20photo%20%281%29.png` (barres obliques `/`, pas `\`) |
| 3.18 | Choisir une image sur un autre lecteur (`D:`), si disponible | Adresse `file:///D:/...` et message d'information |
| 3.19 | Ctrl+N (document jamais enregistré), bouton Image, choisir un fichier | Message invitant à enregistrer d'abord le document ; rien n'est inséré |
| 3.20 | Bloc de code : choisir `python` ; puis saisir `py thon` | Bloc `` ```python `` ; `py thon` refusé avec un message |
| 3.21 | Tableau de 3 lignes (sous l'en-tête) × 2 colonnes, dans les deux modes ; en formaté, ajouter puis supprimer une ligne et une colonne | Tableau GFM valide en mode brut (ligne d'en-tête et séparateur) ; ajouts et suppressions corrects, un seul Ctrl+Z chacun |
| 3.22 | Formule : en mode brut, insérer une formule en ligne puis en bloc ; puis regarder la barre en mode formaté | `$...$` et `$$...$$` insérés en brut ; **pas** de bouton Formule en mode formaté (normal jusqu'à la phase 5) |
| 3.23 | Diagramme Mermaid dans les deux modes | Bloc `` ```mermaid `` inséré |
| 3.24 | Ctrl+B puis encore Ctrl+B sur un mot, idem Ctrl+I, dans les deux modes | Gras / italique appliqués une fois, puis retirés ; jamais rien d'autre (pas de code en ligne, pas de double application) |
| 3.25 | Zoom : Ctrl+molette, Ctrl+plus, Ctrl+moins, puis Ctrl+0 ; insister au-delà des bornes | Seul le texte du document change de taille (la barre reste identique) ; 50 % à 300 % ; Ctrl+0 revient à 100 % ; un seul zoom, pas de zoom de toute la fenêtre |
| 3.26 | Réduire la fenêtre à sa largeur minimale | La barre passe sur plusieurs lignes, tous les boutons restent accessibles |
| 3.27 | Mode formaté : créer une nouvelle liste à puces, puis Ctrl+E | Marqueur `- ` en mode brut |
| 3.28 | Noter `Get-FileHash barre.md` ; ouvrir, ouvrir puis fermer (Échap) chaque dialogue d'insertion, Ctrl+E deux fois, Ctrl+S | Empreinte identique |

## Phase 3 : lignes vides et sauts de ligne en mode formaté (étape F)

| # | Cas | Attendu |
|---|---|---|
| 3.29 | Mode formaté : à la fin d'un paragraphe, Entrée deux fois puis taper un mot ; puis Entrée trois fois puis un mot ; Ctrl+E | En mode brut, une seule ligne vide entre les paragraphes, **aucun** `<br />` ; au Ctrl+E suivant, pas d'avertissement « HTML brut » |
| 3.30 | Créer au Bloc-notes (Markdown brut) `lignes.md` contenant `Bonjour.`, une ligne vide, `<br />`, une ligne vide, `Fin.` ; noter `Get-FileHash` ; ouvrir dans MarkLite, Ctrl+E (accepter l'avertissement), Ctrl+E, Ctrl+S | Empreinte identique (aucune modification sans édition) ; puis, après avoir modifié un mot en mode formaté et enregistré, la ligne `<br />` a disparu |
| 3.31 | Mode formaté : Maj+Entrée dans un titre, puis dans une cellule de tableau, puis dans un paragraphe | Titre et cellule : rien ne se passe (le titre garde son `#` en mode brut) ; paragraphe : saut de ligne, écrit `\` en fin de ligne en mode brut |

## Phase 4 : onglets et fichiers récents (étape 1)

Préparation : `simple.md`, `barre.md`, `front-matter.md` et un nouveau `autre.md` (créés
au Bloc-notes, en Markdown brut) dans `C:\recette-marklite\`.

| # | Cas | Attendu |
|---|---|---|
| 4.1 | Ouvrir `simple.md`, puis `barre.md`, puis `autre.md` | Trois onglets ; le titre de la fenêtre suit l'onglet actif ; le chemin complet s'affiche en infobulle sur l'onglet |
| 4.2 | Ouvrir de nouveau `barre.md` | Pas de nouvel onglet : l'onglet existant est activé |
| 4.3 | Dans `barre.md`, modifier un mot, Ctrl+S, puis rouvrir `barre.md` par Ouvrir | Toujours l'onglet existant (pas de doublon après un enregistrement) |
| 4.4 | Fermer tous les onglets sauf un vide « Sans titre » non modifié, puis Ouvrir `simple.md` | Le fichier s'ouvre **dans** l'onglet vide (pas d'onglet en plus) |
| 4.5 | Modifier `simple.md`, passer à `barre.md`, revenir | La modification est là ; « ● » seulement sur l'onglet `simple.md` |
| 4.6 | Noter `Get-FileHash front-matter.md` ; l'ouvrir, Ctrl+E (accepter), passer à un autre onglet, revenir, plusieurs fois, puis Ctrl+S | Empreinte identique (aucune modification sans édition) ; l'onglet revient bien en mode formaté |
| 4.7 | Onglet en mode formaté : taper un mot, passer à un autre onglet, revenir, Ctrl+Z | Le mot est toujours là ; **Ctrl+Z ne l'annule pas** : c'est la limite acceptée (historique du mode formaté perdu en changeant d'onglet) |
| 4.8 | Fermer (croix de l'onglet) un onglet modifié : **Annuler**, puis **Ne pas enregistrer** | Annuler : l'onglet reste ; Ne pas enregistrer : l'onglet se ferme, le fichier sur disque est inchangé |
| 4.9 | Fermer un onglet modifié et choisir **Enregistrer** | Enregistré puis fermé |
| 4.10 | Deux onglets modifiés, dont un « Sans titre » ; fermer la fenêtre (croix, puis Alt+F4) | Une seule question qui nomme les deux documents. **Annuler** : rien ne change. **Tout enregistrer** puis Annuler dans « Enregistrer sous » : **rien ne se ferme**. **Ne rien enregistrer** : la fenêtre se ferme |
| 4.11 | Onglet `autre.md` : Enregistrer sous… en choisissant `barre.md` (ouvert dans un autre onglet) | Refus avec un message clair ; aucun fichier modifié |
| 4.12 | Clavier : Tab jusqu'à la barre d'onglets, flèches gauche / droite, Origine, Fin | L'onglet actif change ; le focus suit |
| 4.13 | Créer 20 onglets : bouton « + » (ou Ctrl+N) puis taper une lettre dans chacun (un onglet vide est réutilisé), puis réduire la fenêtre à sa largeur minimale | Barre d'onglets défilable, l'onglet actif reste visible, chaque onglet reste fermable |
| 4.14 | Menu **Récents** | Les fichiers ouverts, le plus récent en premier, sans doublon, 10 au plus ; un clic ouvre le fichier (ou active son onglet) |
| 4.15 | Fermer MarkLite, le relancer, menu Récents | La liste est conservée |
| 4.16 | Supprimer `autre.md` dans l'Explorateur, puis le choisir dans Récents | Message « Le fichier n'existe plus », et il disparaît de la liste |
| 4.17 | Ctrl+K, saisir `javascript&colon;alert(1)`, puis `&#106;avascript:alert(1)` | Les deux sont refusés avec un message clair |
| 4.18 | Ouvrir 10 onglets, dont 5 passés en mode formaté ; Gestionnaire des tâches, onglet Processus, groupe MarkLite **déplié** | Additionner **toutes** les lignes du groupe, y compris « Microsoft Edge WebView2 » : ______ Mo (si les lignes WebView2 n'y sont pas, onglet Détails : `MarkLite.exe` + les `msedgewebview2.exe` apparus au lancement de MarkLite) |

## Phase 4 : barre d'état, rechercher / remplacer, raccourcis (étape 2)

Préparation, dans PowerShell (fichiers impossibles à créer au Bloc-notes) :

```powershell
[IO.File]::WriteAllText("C:\recette-marklite\cr.md", "ligne 1`rligne 2`rligne 3")
[IO.File]::WriteAllText("C:\recette-marklite\mixte.md", "ligne 1`r`nligne 2`nligne 3`r`n")
```

| # | Cas | Attendu |
|---|---|---|
| 4.19 | Ouvrir `simple.md`, `bom.md`, `mixte.md`, `cr.md`, en passant d'un onglet à l'autre | Barre d'état propre à chaque onglet : « UTF-8 » ou « UTF-8 avec BOM » ; « CRLF » ; « mixte » pour `mixte.md` ; pour `cr.md`, le message « CR isolés : convertis en LF au prochain enregistrement » |
| 4.20 | `cr.md` : modifier, Ctrl+S | Le message des CR isolés disparaît |
| 4.21 | Taper, déplacer le curseur, sélectionner du texte, puis Ctrl+E | Mots, caractères, « Ligne x, colonne y » et le mode (« Brut » / « Formaté ») suivent |
| 4.22 | Mode brut : Ctrl+F, taper `chat` (dans un texte qui le contient plusieurs fois) | Le panneau s'ouvre avec le curseur dans le champ ; « n résultats » ; les résultats sont surlignés ; Entrée / Maj+Entrée passent au suivant / précédent (« 2 sur n »…) |
| 4.23 | Respecter la casse, puis Mot entier | Le nombre de résultats change en conséquence (ex. `Chat` et `chats` exclus) |
| 4.24 | Expression régulière cochée, taper `ch(a\|i)t` | Pas de recherche à la frappe (« Entrée pour chercher ») ; Entrée lance la recherche |
| 4.25 | Expression régulière : taper `ch(at` puis Entrée | Message « Expression régulière invalide » ; rien ne plante |
| 4.26 | Ctrl+H, remplacer `chat` par `chien`, **Tout remplacer**, puis **un seul** Ctrl+Z dans le texte | « n remplacements » ; un seul Ctrl+Z rend le texte d'origine |
| 4.27 | Expression régulière `(\w+)@(\w+)` remplacée par `$2 chez $1` sur `jean@exemple` | Devient `exemple chez jean` |
| 4.28 | Recherche ouverte, Ctrl+E | En mode formaté, les résultats restent surlignés ; la case Expression régulière est grisée (mode brut seulement) |
| 4.29 | Noter `Get-FileHash barre.md` ; rechercher un mot dans les deux modes **sans remplacer**, Échap, Ctrl+S | Empreinte identique (le surlignage ne modifie rien) |
| 4.30 | Ctrl+Tab, Ctrl+Tab, Ctrl+Maj+Tab avec 3 onglets | Onglet suivant, suivant (retour au premier après le dernier), puis précédent |
| 4.31 | Ctrl+W sur un onglet non modifié, puis sur un onglet modifié | Le premier se ferme ; le second pose la même question que la croix de l'onglet |
| 4.32 | Dans le champ de recherche : Ctrl+B, Ctrl+I, Ctrl+K | Rien ne se passe dans le document |

## Phase 4 : thème, mode concentration, paramètres (étape 3)

| # | Cas | Attendu |
|---|---|---|
| 4.33 | Windows en thème sombre (Paramètres, Personnalisation, Couleurs) ; lancer MarkLite plusieurs fois | Aucun éclair blanc au démarrage ; barre de titre sombre |
| 4.34 | Avec plusieurs onglets, ouvrir des fichiers, redimensionner la fenêtre, ouvrir et fermer les dialogues natifs (Ouvrir, Enregistrer sous) | Plus d'écran blanc ou noir (observation de la phase 2) |
| 4.35 | Bouton **⚙ Paramètres** : Thème « Clair », puis « Sombre », puis « Comme le système » | Le changement s'applique **aussitôt** à tout : texte, mode formaté, barres, dialogues, panneau de recherche, surlignages, barre de titre |
| 4.36 | Dans le panneau : changer le thème et la taille, puis **Annuler** | Tout revient comme avant |
| 4.37 | Police « Avec empattement », taille 20, **Enregistrer** ; fermer puis relancer MarkLite | Réglages conservés ; un bloc de code reste en chasse fixe |
| 4.38 | Taille `5`, puis `abc` | Message d'erreur clair, valeur refusée |
| 4.39 | Zoom par défaut 150 %, Enregistrer ; zoomer avec Ctrl+molette puis Ctrl+0 ; relancer | Ctrl+0 revient à 150 % ; au lancement, 150 % |
| 4.40 | **Réinitialiser**, puis Enregistrer | Valeurs d'origine rétablies et gardées |
| 4.41 | Mode des nouveaux documents : « Formaté », Enregistrer ; Ctrl+N | Le nouveau document est en mode formaté |
| 4.42 | Même réglage, ouvrir `front-matter.md` puis `gros.md` | Les deux s'ouvrent en mode **brut**, avec le message d'information, sans attente |
| 4.43 | Tout le panneau au clavier : Tab, flèches, Entrée, Échap | Tout est atteignable ; Échap ferme comme Annuler ; le focus revient au texte |
| 4.44 | Le panneau mentionne la sauvegarde automatique | « à venir (phase 6) », sans case à cocher |
| 4.45 | **Ctrl+Maj+F** (ou bouton Concentration) | Seul le texte reste ; le titre de la fenêtre garde le « ● » si le document est modifié |
| 4.46 | En mode concentration : Ctrl+F (panneau ouvert), puis Échap, puis Échap | Premier Échap : ferme la recherche ; second : quitte le mode concentration |
| 4.47 | En mode concentration : Ctrl+S, Ctrl+E, Ctrl+Tab, Ctrl+W, F5 | Tout fonctionne normalement ; F5 ne fait toujours rien |
| 4.48 | Sortir du mode concentration | Onglets, curseur et texte inchangés |

## Phase 4 : nouvel essai de 4.42 (étape G)

Version à installer : artefact Windows du run CI de la révision `660e440`.
Avant de commencer : **Paramètres**, « Mode des nouveaux documents » sur « Formaté »,
Enregistrer, puis **fermer MarkLite**. Chaque cas part d'un MarkLite fraîchement lancé,
où ni `front-matter.md` ni `gros.md` ne sont déjà ouverts. Recréer d'abord ces deux
fichiers avec les commandes PowerShell de la préparation (voir plus haut).

| # | Cas | Attendu |
|---|---|---|
| G.1 | Lancer MarkLite, **Ouvrir** `front-matter.md`, puis **Ouvrir** `gros.md` | Les deux en mode **brut**, avec le message d'information, sans attente |
| G.2 | Relancer ; **dès que la fenêtre apparaît**, ouvrir `front-matter.md` par le menu **Récents** | Mode **brut**, avec le message |
| G.3 | Relancer ; ouvrir `simple.md` (ou tout fichier ordinaire, sans front matter et de moins de 100 Ko) | Mode **formaté**, sans message |
| G.4 | Après G.1 : ouvrir un autre fichier, puis revenir sur l'onglet de `gros.md` | Le message d'information disparaît dès qu'on change de document ; un seul message à la fois |
| G.5 | Ouvrir `front-matter.md` (brut), passer en formaté avec **Ctrl+E** en acceptant l'avertissement, puis **Ouvrir** à nouveau `front-matter.md` | L'onglet existant est réactivé **tel quel**, en formaté, sans message. C'est le comportement voulu (le fichier est déjà ouvert), pas le défaut 4.42 |
| G.6 | Ouvrir l'Explorateur à l'adresse `%LOCALAPPDATA%\io.github.marklite\logs` | Le fichier `marklite.log` existe ; il contient des lignes `ouvrir`, `mode.prepareForContent.décision`… et **aucun texte** de vos documents (seulement des chemins, tailles, modes) |

Si G.1 ou G.2 échoue : fermer MarkLite, puis envoyer `marklite.log` (dossier de G.6)
avec le numéro du cas.

## Fin de la phase 4 : passage de non-régression rapide

À faire sur la même version, en dernier : 1.6 et 1.13 (enregistrement CRLF, fermeture),
2.2 et 2.8 (zéro octet, avertissement), 3.3 et 3.24 (une seule annulation, Ctrl+B),
4.3 et 4.10 (même fichier après enregistrement, fermeture de la fenêtre), R.1 et R.4.

## Phase 5 : coloration du code et formules (étapes H, 1 et 1 bis)

Version à installer : artefact Windows du run CI de la révision `c4be334`.

Préparation : dans `C:\recette-marklite`, ouvrir PowerShell et coller ce bloc **en
entier** (les guillemets simples de `@'` et `'@` évitent que PowerShell interprète
les `$`), puis faire une copie de contrôle :

````powershell
$t = @'
# Formules et code

Formule en ligne $E = mc^2$ et prix 5 $ et 10 $.

Échappé par l'auteur : \$5 et $x$.

$$
\int_0^1 x\,dx = \frac{1}{2}
$$

Invalide : $\frac{1}{$ et boucle $\def\a{\a}\a$.

| Grandeur | Formule    |
| -------- | ---------- |
| Énergie  | $E = mc^2$ |

```rust
fn main() {
    let x = 42; // commentaire
    println!("{}", x);
}
```

```python
def carre(n):
    return n * n  # commentaire
```

```inconnu
texte sans couleur
```
'@
[IO.File]::WriteAllText("$PWD\formules.md", $t)
Copy-Item .\formules.md .\formules-avant.md
````

| # | Cas | Attendu |
|---|---|---|
| 5.1 | Paramètres : mode des nouveaux documents « Brut », Enregistrer ; fermer et relancer MarkLite. Paramètres : passer à « Formaté », Enregistrer. Sans ouvrir d'autre onglet, ouvrir `simple.md` | Il s'ouvre en mode **formaté** dans l'onglet de départ (correction H3) |
| 5.2 | Mode par défaut « Formaté » ; ouvrir `formules.md` | S'ouvre en **formaté**, **sans** avertissement ni message (les formules ne sont plus un risque) |
| 5.3 | Regarder le document | Formules rendues (exposant de `mc²`, intégrale centrée, formule dans le tableau) ; « 5 $ et 10 $ » et « $5 » restent du texte ; les deux formules invalides apparaissent en rouge, sans blocage |
| 5.4 | Regarder les blocs de code, puis Paramètres, thème « Sombre », puis « Clair » | Rust et Python colorés (mots-clés, commentaires, nombres) ; le bloc `inconnu` en texte simple ; lisible dans les deux thèmes, formules comprises |
| 5.5 | `Get-FileHash .\formules.md` ; dans MarkLite, Ctrl+E deux fois, puis Ctrl+S ; `Get-FileHash .\formules.md` | Empreinte **identique** (aucun octet modifié sans édition) |
| 5.6 | En formaté, ajouter « modifié » à la fin du titre ; Ctrl+S ; puis `Compare-Object (Get-Content .\formules.md) (Get-Content .\formules-avant.md)` | **Seule la ligne du titre** diffère : formules, `\$5`, « 5 $ et 10 $ », tableau et code identiques |
| 5.7 | En formaté, cliquer sur la formule `E = mc^2` de la première ligne : la source apparaît ; la changer en `E = mc^3`, Entrée | La formule est rendue avec l'exposant 3 ; Ctrl+E : la ligne contient `$E = mc^3$` |
| 5.8 | Même chose, mais Échap au lieu d'Entrée | Modification annulée, formule inchangée |
| 5.9 | Cliquer sur l'intégrale, modifier la source, **Ctrl+Entrée** | Bloc mis à jour ; en brut, toujours entre deux lignes `$$` |
| 5.10 | En formaté, à la fin d'un paragraphe : bouton **∑** (formule en ligne), taper `x^2`, Entrée ; puis bouton **∑¶** (formule en bloc), taper `y^2`, Ctrl+Entrée | Deux formules rendues ; en brut : `$x^2$` et un bloc `$$` / `y^2` / `$$` |
| 5.11 | Ctrl+Z après 5.10 | Les insertions sont annulées, sans toucher au reste du document |
| 5.12 | En formaté, taper au clavier : `Prix 5 $ et 10 $` puis, sur une autre ligne, `$a$` ; Ctrl+E | En brut : `Prix 5 $ et 10 $` **sans** `\` ; `\$a$` (seul le premier `$` est échappé : ce que vous avez tapé reste du texte, ce n'est pas une formule) |
| 5.13 | Ouvrir `gros.md` (156 008 caractères) avec le mode par défaut « Formaté » | Toujours brut avec le message (non-régression de 4.42) |
| 5.14 | Fermer sans enregistrer après une modification | La question d'enregistrement apparaît toujours (non-régression) |

## Phase 5 : diagrammes Mermaid et tableaux (étape 2)

Version à installer : artefact Windows du run CI de la révision `2c9b9ad` (ou plus
récente sur `revue`).

Préparation : dans `C:\recette-marklite`, coller ce bloc PowerShell **en entier** :

````powershell
$t = @'
# Diagrammes et tableaux

```mermaid
flowchart LR
  A[Début accentué] --> B{Choix ?}
  B -->|oui| C[Fin]
```

```mermaid
sequenceDiagram
  accTitle: Échange
  Alice->>Bob: Bonjour
  Bob-->>Alice: Salut
```

```mermaid
flowchart TD
  A -->
  ??? invalide
```

| Gauche | Centre | Droite |
| :----- | :----: | -----: |
| `a\|b` | x \| y |      3 |
'@
[IO.File]::WriteAllText("$PWD\diagrammes.md", $t)
Copy-Item .\diagrammes.md .\diagrammes-avant.md
````

| # | Cas | Attendu |
|---|---|---|
| 5.15 | Mode par défaut « Formaté » ; ouvrir `diagrammes.md` | Les deux premiers diagrammes s'affichent (cases, flèches, losange, acteurs) **avec tout leur texte**, accents compris ; le troisième montre sa source et « Diagramme invalide : erreur de syntaxe ligne 3… » ; aucun blocage |
| 5.16 | Paramètres : thème « Sombre », puis « Clair » | Les diagrammes sont redessinés et restent lisibles dans les deux thèmes |
| 5.17 | `Get-FileHash .\diagrammes.md` ; Ctrl+E deux fois ; Ctrl+S ; `Get-FileHash` à nouveau | Empreinte **identique** |
| 5.18 | En formaté, ajouter « X » à la fin du titre ; Ctrl+S ; `Compare-Object (Get-Content .\diagrammes.md) (Get-Content .\diagrammes-avant.md)` | **Seule la ligne du titre** diffère (sources des diagrammes et tableau identiques). Remarque : MarkLite réaligne les colonnes des tableaux à l'enregistrement (normalisation documentée) ; le fichier de préparation est déjà écrit dans cet alignement (colonne « Droite » alignée à droite) |
| 5.19 | Cliquer sur le premier diagramme : la source s'ouvre ; remplacer `Fin` par `Arrivée` ; **Ctrl+Entrée** | Le diagramme est redessiné avec « Arrivée » ; Ctrl+E : la source contient `C[Arrivée]` entre ` ```mermaid ` et ` ``` ` |
| 5.20 | Même chose avec **Échap** au lieu de Ctrl+Entrée | Modification annulée |
| 5.21 | Bouton **◇→** (Diagramme) à la fin du document ; taper `flowchart LR` puis, à la ligne, `X --> Y` ; Ctrl+Entrée | Un nouveau diagramme X → Y s'affiche |
| 5.22 | Dans le tableau, cellule « Centre » de l'en-tête : bouton **⇥** ; puis Ctrl+E | La ligne de séparation montre `-----:` sous « Centre » ; le bouton ⇥ apparaît enfoncé quand le curseur est dans cette colonne |
| 5.23 | Dans une cellule : **Ctrl+Maj+Entrée**, puis **Ctrl+Alt+Entrée** | Une ligne puis une colonne sont ajoutées ; le tableau reste correct en brut (même nombre de `\|` par ligne) |
| 5.24 | **Ctrl+Maj+Retour arrière**, puis **Ctrl+Alt+Retour arrière** | La ligne puis la colonne sont supprimées |
| 5.25 | Dans la dernière cellule du tableau : **Tab**, taper `a`, puis Ctrl+E | Une nouvelle ligne a été créée et contient `a` |
| 5.26 | Dans une cellule, taper au clavier AZERTY : `@ # { [ \| \` (AltGr+6 pour la barre, AltGr+8 pour la barre oblique) | Les caractères s'écrivent normalement (aucun raccourci déclenché par AltGr) ; en brut, la barre verticale est écrite `\|` et le tableau n'est pas cassé |
| 5.27 | Supprimer toutes les lignes de données (Ctrl+Maj+Retour arrière), puis essayer de supprimer les colonnes jusqu'à la dernière | Il reste l'en-tête seul ; la dernière colonne n'est **pas** supprimée |
| 5.28 | Rouvrir `formules.md` (étape 1) | Toujours correct : formules, code, aucun message (non-régression) |

## Phase 5 : images locales et glisser-déposer (étape 3)

Version à installer : artefact Windows du run CI de la révision `2198e9d` (ou plus
récente sur `revue`).

Préparation : dans `C:\recette-marklite`, coller ce bloc PowerShell **en entier**.
Il copie un fond d'écran de Windows, fabrique un faux PNG, un PNG de 21 Mo et un SVG
piégé, puis crée `images.md` :

````powershell
New-Item -ItemType Directory -Force .\images | Out-Null
$src = Get-ChildItem C:\Windows\Web\Wallpaper\Windows\*.jpg | Select-Object -First 1
Copy-Item $src.FullName .\images\photo.jpg
Copy-Item $src.FullName ".\images\ma photo.jpg"
Copy-Item $src.FullName .\images\deuxieme.jpg
Set-Content .\images\faux.png "ceci n'est pas une image"
$b = New-Object byte[] (21MB); $sig = 0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A
for ($i = 0; $i -lt 8; $i++) { $b[$i] = $sig[$i] }
[IO.File]::WriteAllBytes("$PWD\images\gros.png", $b)
Set-Content .\images\piege.svg '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" onload="alert(1)"><script>alert(2)</script><rect width="120" height="40" fill="orange"/></svg>'
$t = @'
# Images

Relative : ![photo](images/photo.jpg)

Avec espace : ![photo 2](images/ma%20photo.jpg)

Absolue : ![absolue](C:/recette-marklite/images/photo.jpg)

URL file : ![url](file:///C:/recette-marklite/images/photo.jpg)

Faux PNG : ![faux](images/faux.png)

Trop lourde : ![gros](images/gros.png)

SVG piégé : ![svg](images/piege.svg)

Distante : ![web](https://example.com/x.png)

Réseau : ![unc](//127.0.0.1/c$/Windows/win.ini.png)

Absente : ![absente](images/absente.png)

Sonde : ![sonde](%5C%3F%3F%5CSOURCE)
'@
$t = $t -replace 'SOURCE', ($src.FullName -replace '\\', '%5C')
[IO.File]::WriteAllText("$PWD\images.md", $t)
"Photo utilisée : $($src.FullName)"
````

| # | Cas | Attendu |
|---|---|---|
| 5.29 | Mode par défaut « Formaté » ; ouvrir `images.md` | Les 4 premières images (relative, avec espace, absolue, URL `file:///`) s'affichent |
| 5.30 | Regarder les autres lignes | Cadres avec texte alternatif et raison : « faux : ce fichier n'est pas une image reconnue », « gros : image trop lourde (plus de 20 Mo) », « web : image distante non chargée (aucune connexion réseau) », « unc : chemin réseau refusé », « absente : image introuvable » ; aucun blocage |
| 5.31 | Ligne « SVG piégé » | Un rectangle orange s'affiche ; **aucune** fenêtre d'alerte, ni à l'ouverture, ni en passant la souris dessus |
| 5.32 | Ligne « Sonde » (chemin `\??\…` encodé, qui vise la même photo) | **Pas d'image** : un cadre « sonde : … » (raison au choix : refusé, introuvable…). **Si la photo s'affiche, noter KO** : c'est un défaut de sécurité à corriger |
| 5.33 | `Get-FileHash .\images.md` ; Ctrl+E deux fois ; Ctrl+S ; `Get-FileHash` | Empreinte **identique** |
| 5.34 | Ctrl+N (nouveau document jamais enregistré) ; en brut, taper `![a](images/photo.jpg)` puis, à la ligne, `![b](C:/recette-marklite/images/photo.jpg)` ; Ctrl+E | `a` : cadre « enregistrez le document pour afficher les images à chemin relatif » ; `b` s'affiche |
| 5.35 | Dans `images.md` (enregistré, mode formaté) : glisser `images\deuxieme.jpg` depuis l'Explorateur au milieu du document | L'image est insérée **à l'endroit du dépôt** et s'affiche ; Ctrl+E : le lien est `images/deuxieme.jpg` (relatif) |
| 5.36 | Même chose en mode brut, puis en déposant **deux** images à la fois | Liens insérés au point de dépôt, dans l'ordre, tous relatifs |
| 5.37 | Dans le document jamais enregistré de 5.34 : déposer `photo.jpg` | Lien `file:///C:/recette-marklite/images/photo.jpg` et message « Document jamais enregistré : l'image est insérée avec son chemin absolu… » |
| 5.38 | Déposer `simple.md` sur la fenêtre ; puis le déposer de nouveau | Il s'ouvre dans un onglet ; la deuxième fois, cet onglet est simplement réactivé |
| 5.39 | Déposer un fichier `.txt` et un dossier | Rien n'est inséré ; message « Ignoré (seuls les images et les fichiers Markdown sont acceptés) : … » |
| 5.40 | Taper du texte sans enregistrer ; depuis Edge, glisser une image d'une page web, puis un lien, sur l'éditeur, puis sur la barre d'outils et la barre d'état | La page de MarkLite n'est **jamais remplacée** ni rechargée ; le texte tapé est toujours là ; la question d'enregistrement apparaît toujours à la fermeture |
| 5.41 | Déposer `photo.jpg` sur la barre d'outils (hors de l'éditeur) | Rien n'est perdu ; la page reste en place |
| 5.42 | Rouvrir `formules.md` et `diagrammes.md` | Toujours corrects (non-régression des étapes 1 et 2) |

## Fin de la phase 5 : passage de non-régression rapide

Refaire : 2.2, 4.10, 5.5, 5.13, 5.17, puis R.1 à R.6.


## Phase 6 : intégration système (étape 1)

Version à installer : artefact Windows `marklite-Windows` du run CI de la révision
`fe67854`. **Désinstaller d'abord** toute version précédente de MarkLite
(Paramètres Windows, Applications), puis installer avec l'installateur `.exe`
(NSIS) de l'artefact.

Préparation, dans `C:\recette-marklite` :

````powershell
Copy-Item .\simple.md .\simple.markdown
[IO.File]::WriteAllText("$PWD\enorme.md", "# Énorme`n`n" + ("Ligne de texte pour le test de taille.`n" * 660000))
"{0:N1} Mo" -f ((Get-Item .\enorme.md).Length / 1MB)
$exe = Get-ChildItem $env:LOCALAPPDATA, $env:ProgramFiles -Recurse -Filter "marklite*.exe" -ErrorAction SilentlyContinue | Where-Object Name -notmatch "uninstall" | Select-Object -First 1
$exe.FullName
````

La commande affiche environ 24,5 Mo puis le chemin de `marklite.exe` (gardé dans
`$exe` pour le cas 6.10 ; à refaire si la fenêtre PowerShell est fermée).

| # | Cas | Attendu |
|---|---|---|
| 6.1 | Explorateur : clic droit sur `simple.md`, « Ouvrir avec » | MarkLite est proposé |
| 6.2 | MarkLite fermé ; double-clic sur `simple.md` (si Windows demande l'application, choisir MarkLite) | MarkLite démarre et ouvre le fichier, dans le mode par défaut |
| 6.3 | MarkLite fermé, mode par défaut « Formaté » ; double-clic sur `front-matter.md` | Ouvert en **brut** avec le message (même règle que « Ouvrir ») |
| 6.4 | MarkLite ouvert puis **réduit** ; double-clic sur `diagrammes.md` | Nouvel onglet ; la fenêtre revient au premier plan ; **une seule** fenêtre MarkLite (barre des tâches) |
| 6.5 | Double-clic de nouveau sur `diagrammes.md` | L'onglet existant est réactivé, pas de doublon |
| 6.6 | Sélectionner `simple.md`, `formules.md` et `images.md` dans l'Explorateur, puis Entrée | Un onglet par fichier, une seule fenêtre |
| 6.7 | Double-clic sur `simple.markdown` | Ouvert normalement |
| 6.8 | Double-clic sur `enorme.md` | Question « Fichier volumineux » ; **Échap** : rien n'est ouvert. Recommencer, **Entrée** : le fichier s'ouvre (en brut, avec le message de taille) |
| 6.9 | Ouvrir `enorme.md` par le menu « Ouvrir » | Même question avant l'ouverture |
| 6.10 | Modifier un document sans enregistrer ; cliquer sur la croix de la fenêtre (question d'enregistrement affichée) ; pendant la question, double-clic sur `simple.md` | La question reste affichée ; **Annuler** : `simple.md` s'ouvre ensuite dans un onglet |
| 6.11 | Fermer MarkLite. Dans PowerShell : `& $exe.FullName absent.md` | MarkLite démarre avec un message clair (fichier introuvable) et reste utilisable |
| 6.12 | Double-clic sur `ansi.md` (fichier en ANSI de la phase 1) | Refus avec le message habituel, fichier non modifié |
| 6.13 | Désinstaller MarkLite ; double-clic sur `simple.md` | MarkLite ne s'ouvre plus : Windows propose une autre application. Réinstaller ensuite pour la suite |
| 6.14 | (Facultatif) Même chose avec l'installateur `.msi` de l'artefact : 6.2 et 6.13 | Même comportement |

## Phase 6 : surveillance du fichier, récupération, sauvegarde automatique (étape 2)

Version à installer : artefact Windows du run CI de la révision `9c6c662` (ou plus
récente sur `revue`). Désinstaller la version précédente, installer le `.exe`.

Préparation, dans `C:\recette-marklite` (PowerShell, à garder ouvert pendant toute la
section) :

````powershell
[IO.File]::WriteAllText("$PWD\surveille.md", "# Surveillé`n`nPremière ligne.`n")
[IO.File]::WriteAllText("$PWD\autre.md", "# Autre`n`nTexte.`n")
[IO.File]::WriteAllText("$PWD\auto.md", "# Auto`n`nTexte.`n")
Set-ItemProperty .\lecture-seule.md IsReadOnly $true
````

Deux commandes servent plus loin ; les copier depuis ces blocs (pas depuis le tableau) :

````powershell
# Pour 6.26 : réécrire autre.md avec un front matter (quatre lignes)
Set-Content .\autre.md "---`ntitre: X`n---`n`n# Autre"
````

````powershell
# Pour 6.28 : recréer autre.md en UTF-8 (il est en ANSI après 6.27)
[IO.File]::WriteAllText("$PWD\autre.md", "# Autre`n`nTexte.`n")
````

Pour modifier un fichier « par un autre programme » : `Add-Content .\surveille.md "Ligne externe"`.
Pour voir le contenu réel du fichier : `Get-Content .\surveille.md`.

### Fichier modifié ailleurs

| # | Cas | Attendu |
|---|---|---|
| 6.15 | Ouvrir `surveille.md` sans le modifier ; dans PowerShell : `Add-Content .\surveille.md "Ligne externe"` | Dans la seconde, MarkLite affiche « Ligne externe », message « … modifié par un autre programme : rechargé … » ; pas de ● |
| 6.16 | Taper « mon texte » dans MarkLite (sans enregistrer) ; puis `Add-Content .\surveille.md "Deuxième externe"` | Question « Fichier modifié par un autre programme » avec « Garder ma version », « Recharger (perdre mes modifications) », « Décider plus tard ». Rien n'est rechargé avant la réponse |
| 6.17 | Répondre « Garder ma version » ; Ctrl+S ; `Get-Content .\surveille.md` | Votre texte est gardé ; après Ctrl+S, le fichier contient votre version (avec « mon texte »), sans question supplémentaire |
| 6.18 | Taper de nouveau du texte ; `Add-Content .\surveille.md "Troisième externe"` ; répondre « Recharger (perdre mes modifications) » | Le texte du fichier s'affiche (avec « Troisième externe ») ; plus de ● |
| 6.19 | Même situation qu'en 6.16, mais appuyer sur **Échap** à la question | Rien n'est rechargé : vos modifications restent |
| 6.20 | Ouvrir aussi `autre.md` ; dans `surveille.md`, taper du texte ; passer sur l'onglet `autre.md` ; `Add-Content .\surveille.md "Onglet inactif"` | Aucune question tant que vous êtes sur `autre.md` ; en revenant sur `surveille.md`, la question apparaît |
| 6.21 | Taper du texte dans `surveille.md` ; cliquer sur la fenêtre PowerShell (MarkLite en arrière-plan) ; `Add-Content .\surveille.md "Arrière-plan"` ; revenir dans MarkLite | La question n'apparaît qu'au retour dans MarkLite |
| 6.22 | `surveille.md` sans modification ; l'ouvrir aussi dans le Bloc-notes, ajouter une ligne, Ctrl+S dans le Bloc-notes | MarkLite recharge et affiche la ligne |
| 6.23 | Dans MarkLite, taper un mot puis Ctrl+S, **dix fois de suite** rapidement | Jamais de question « modifié par un autre programme » ni de message « rechargé » (nos propres enregistrements ne comptent pas) |
| 6.24 | `Remove-Item .\surveille.md` | Message « … supprimé ou renommé … Le texte est gardé … » ; l'onglet a un ● ; Ctrl+S recrée le fichier (`Get-Content` le montre) |
| 6.25 | `Rename-Item .\surveille.md surveille2.md` | Même message ; Ctrl+S recrée `surveille.md` (les deux fichiers existent ensuite) |
| 6.26 | Mode par défaut « Formaté » ; ouvrir `autre.md` (formaté, sans modification) ; lancer la commande « Pour 6.26 » de la préparation | Rechargé, et repassé en **brut** : les lignes `---` et `titre: X` sont visibles telles quelles, la barre d'état indique « Brut ». (Le message affiché peut être celui du rechargement : un seul message à la fois.) |
| 6.27 | `autre.md` sans modification ; `[IO.File]::WriteAllBytes("$PWD\autre.md", [byte[]](0x23,0x20,0xE9,0x0A))` (é en ANSI) | Pas de rechargement : message « … n'a pas pu être rechargé ; votre texte est gardé … » |

### Récupération après plantage

Pour simuler un plantage : `Stop-Process -Name marklite -Force` (aucune question,
MarkLite est tué).

| # | Cas | Attendu |
|---|---|---|
| 6.28 | Lancer la commande « Pour 6.28 » de la préparation. L'ouvrir et y taper « à récupérer » ; Ctrl+N et taper « sans titre à récupérer » ; attendre **5 s** ; `Stop-Process -Name marklite -Force` ; relancer MarkLite | Une question « Récupération après un arrêt inattendu » par document, avec la date de la copie. « Récupérer » pour les deux : deux onglets marqués ●, textes retrouvés |
| 6.29 | Après 6.28, Ctrl+S dans l'onglet `autre.md` ; `Get-Content .\autre.md` | Le fichier contient « à récupérer » (l'onglet était bien rattaché au fichier) |
| 6.30 | Refaire une modification non enregistrée, attendre 5 s, tuer MarkLite, relancer ; répondre « Ignorer » ; fermer normalement, relancer | Plus aucune question au deuxième lancement (la copie est effacée) |
| 6.31 | Même chose avec « Plus tard » ; relancer encore une fois | La question revient au lancement suivant |
| 6.32 | Modifier `autre.md`, attendre 5 s, tuer MarkLite ; `Add-Content .\autre.md "Changé entre-temps"` ; relancer | Le message de récupération signale « Attention : le fichier a changé depuis cette copie » |
| 6.33 | Modifier un document, fermer MarkLite normalement en répondant « Ne pas enregistrer » ; relancer | Aucune question de récupération |
| 6.34 | Modifier un document puis **Ctrl+S**, attendre 5 s, tuer MarkLite, relancer | Aucune question pour ce document |

### Sauvegarde automatique dans le fichier

| # | Cas | Attendu |
|---|---|---|
| 6.35 | Paramètres : « Sauvegarde automatique » est sur « Désactivée » par défaut ; la passer sur « Activée », Enregistrer | Réglage gardé après un redémarrage |
| 6.36 | Ouvrir `auto.md`, taper un mot, ne plus rien toucher pendant 6 s ; `Get-Content .\auto.md` | Le ● disparaît ; le fichier contient le mot |
| 6.37 | Ctrl+N, taper du texte, attendre 6 s | Rien n'est enregistré, aucun dialogue « Enregistrer sous » (document sans titre) |
| 6.38 | Ouvrir `lecture-seule.md`, taper du texte, attendre 6 s, puis taper encore et attendre 6 s | **Un seul** message « Sauvegarde automatique … impossible … suspendue … » ; pas de nouveau message la deuxième fois |
| 6.39 | Dans `auto.md` : taper du texte ; `Add-Content .\auto.md "Externe"` ; à la question, « Décider plus tard » ; attendre 6 s ; `Get-Content .\auto.md` | La sauvegarde automatique n'a **pas** écrasé le fichier (« Externe » est toujours dedans) |
| 6.40 | Repasser « Sauvegarde automatique » sur « Désactivée » ; taper dans `auto.md`, attendre 6 s | Le ● reste ; rien n'est écrit |

À la fin : `Set-ItemProperty .\lecture-seule.md IsReadOnly $false` si besoin pour d'autres
essais, puis refaire R.1 à R.6.

## Phase 6 : exports HTML et PDF, barre d'outils fixe (étape 3)

Version à installer : artefact Windows du run CI de la révision `9dfb7f2` (ou plus
récente sur `revue`). Désinstaller la version précédente, installer le `.exe`.

Préparation, dans `C:\recette-marklite` : un document piégé, à copier tel quel :

````powershell
$t = @'
# Document piégé

Lien : [cliquer](javascript:alert(1)) et [correct](https://exemple.org).

<script>alert("bloc")</script>

<img src="x" onerror="alert(2)">

Texte <span onclick="alert(3)">gestionnaire</span>.
'@
[IO.File]::WriteAllText("$PWD\piege.md", $t)
````

| # | Cas | Attendu |
|---|---|---|
| 6.41 | Ouvrir `formules.md` ; basculer plusieurs fois brut / formaté (Ctrl+E) en regardant la barre d'outils | **Aucun bouton ne bouge** ; le bouton de mode garde la même largeur. En brut, les boutons de tableau et d'alignement sont grisés ; au survol : « Disponible en mode formaté » |
| 6.42 | En brut, parcourir la barre avec Tab, s'arrêter sur un bouton grisé, Entrée | Le bouton grisé est atteint, rien ne se passe |
| 6.43 | `formules.md` : bouton **Exporter**, « Exporter en HTML… », enregistrer `formules.html` ; ouvrir le fichier dans Edge | Formules rendues, code coloré, tableau correct, thème clair |
| 6.44 | Même chose avec `diagrammes.md` | Les diagrammes sont dans la page, **avec leur texte** ; le diagramme invalide apparaît comme du code |
| 6.45 | `images.md` : Exporter en HTML | Question « Export : éléments perdus ou modifiés » listant notamment les images distantes et les images illisibles ; « Exporter quand même » ; copier le `.html` sur le Bureau et l'ouvrir dans Edge : les photos s'affichent (intégrées au fichier) |
| 6.46 | Refaire 6.45 mais répondre **Annuler** | Aucun fichier écrit |
| 6.47 | `Get-FileHash .\formules.md` ; exporter en HTML ; `Get-FileHash .\formules.md` | Empreinte identique ; aucun ● n'apparaît sur l'onglet |
| 6.48 | Ctrl+N, taper `![a](images/photo.jpg)`, exporter en HTML | La liste des pertes signale l'image à chemin relatif (document jamais enregistré) |
| 6.49 | Ouvrir `piege.md`, l'exporter en HTML (accepter les pertes), ouvrir le fichier dans Edge ; cliquer sur « cliquer », survoler « gestionnaire » | **Aucune alerte** ; « cliquer » n'est pas un lien ; « correct » est un lien ; le HTML brut apparaît comme du texte |
| 6.50 | `formules.md` : « Exporter en PDF (imprimer)… » ; imprimante « Microsoft Print to PDF » ; enregistrer ; ouvrir le PDF | Formules, code et tableau corrects ; un bloc de code n'est pas coupé entre deux pages s'il tient sur une page |
| 6.51 | Taper du texte sans enregistrer, puis lancer l'export PDF et **fermer** la fenêtre d'impression sans imprimer | MarkLite reste en place, le texte tapé est toujours là, le ● aussi |
| 6.52 | Refaire 6.26 (front matter ajouté de l'extérieur à un document ouvert en formaté) | Passage en brut ; **un seul** message, qui dit à la fois « rechargé » et pourquoi le document est en brut |

## Fin de la phase 6 : passage de non-régression rapide

Refaire : 2.2, 4.10, 5.5, 5.17, 6.2, 6.4, 6.15, 6.23, 6.28, puis R.1 à R.6.

## Phase 7 : Velin, nom et identité visuelle (étapes 1 et 1 bis)

Version à installer : artefact Windows `velin-Windows` du run CI de la révision
`221d306`. À partir de cette phase, l'application s'appelle **Velin** : processus
`velin`, journaux dans `%LOCALAPPDATA%\io.github.esyrisx.velin\logs`, données
(fichiers récents, copies de récupération) dans `%APPDATA%\io.github.esyrisx.velin`.
Dans les cas des phases précédentes, lire « Velin » à la place de « MarkLite ».

Préparation, **avec MarkLite encore installé**, dans `C:\recette-marklite` :

1. Ouvrir MarkLite, ouvrir `simple.md` puis `autre.md` (ils entrent dans les récents).
2. Dans `autre.md`, taper « copie de MarkLite » sans enregistrer ; attendre **5 s** ;
   `Stop-Process -Name marklite -Force`. Ne **pas** relancer MarkLite.
3. Vérifier que l'ancien dossier contient la copie :

````powershell
Get-ChildItem "$env:APPDATA\io.github.marklite" -Recurse | Select-Object FullName
````

   On doit voir `recent.json` et un fichier `recovery\copy-….json`.
4. Désinstaller MarkLite (Paramètres Windows, Applications). Si le désinstalleur
   propose de supprimer les données de l'application, **laisser la case décochée**.
5. Installer Velin avec l'installateur `.exe` (NSIS) de l'artefact.

| # | Cas | Attendu |
|---|---|---|
| 7.1 | Menu Démarrer, puis l'installateur dans Paramètres, Applications | « Velin » partout, avec la nouvelle icône (aussi dans la barre des tâches et sur la fenêtre) ; plus aucune trace de « MarkLite » |
| 7.2 | Premier lancement de Velin | Question « Récupération après un arrêt inattendu » pour `autre.md` ; « Récupérer » : onglet marqué ●, texte « copie de MarkLite » retrouvé |
| 7.3 | Après 7.2, menu « Récents » | `simple.md` et `autre.md` y sont (repris de MarkLite) |
| 7.4 | Fermer l'onglet `autre.md` en répondant « Ne pas enregistrer » ; fermer Velin ; relancer | **Aucune** question de récupération (la copie de MarkLite n'est pas recopiée : correction B1) |
| 7.5 | Fermer Velin. `Get-ChildItem "$env:APPDATA\io.github.marklite" -Recurse` puis `Test-Path "$env:APPDATA\io.github.esyrisx.velin\migration-marklite.done"` | L'ancien dossier est intact (copie toujours là) ; la deuxième commande affiche `True` |
| 7.6 | Paramètres (⚙) | Réglages par défaut (remis à zéro une fois, c'est prévu) ; tout en bas, « À propos de Velin » : logo, version, licence MIT, adresse du dépôt sélectionnable à la souris |
| 7.7 | Paramètres : thème « Clair » | Fond blanc, texte foncé, accent **bleu électrique** (onglet actif, bouton « Mode formaté », focus, liens) ; le mot « Velin » du logo s'affiche proprement (police Arial sous Windows) |
| 7.8 | Thème « Sombre » | Fond **bleu nuit**, accent **vert menthe** ; logo clair dans « À propos » ; textes, coloration du code et résultats de recherche (Ctrl+F) bien lisibles |
| 7.9 | Thème « Comme le système », puis changer le thème de Windows (Paramètres, Personnalisation, Couleurs) | Velin suit Windows sans redémarrer |
| 7.10 | Ouvrir `diagrammes.md` en mode formaté, dans les deux thèmes | Diagrammes aux couleurs de Velin, lisibles dans les deux thèmes |
| 7.11 | Exporter `diagrammes.md` en HTML et l'ouvrir dans le navigateur | Page neutre comme avant : ni logo ni couleurs de Velin |
| 7.12 | Fenêtre à pleine largeur puis réduite à environ 1000 px ; passer du mode brut au mode formaté | Le symbole et « Velin » restent au début de la barre ; **aucun bouton ne bouge** entre les deux modes |
| 7.13 | Paramètres dans une petite fenêtre (environ 800 × 600) | Le panneau défile ; ses boutons restent atteignables |
| 7.14 | Double-clic sur `simple.md` dans l'Explorateur (si Windows demande, choisir Velin) | Velin ouvre le fichier |
| 7.15 | Simuler un plantage : modifier `simple.md`, attendre 5 s, `Stop-Process -Name velin -Force`, relancer | Question de récupération comme en 6.28 (le nouveau nom du processus fonctionne) |
| 7.16 | `Get-ChildItem "$env:LOCALAPPDATA\io.github.esyrisx.velin\logs"` | Un fichier `velin.log` ; il mentionne la migration du premier lancement |

## Phase 7 : langue de l'interface (étapes 2 et 2 bis)

Version à installer : artefact Windows `velin-Windows` du run CI qui suit la révision
`6354399` sur la branche `revue`. Il contient un installateur NSIS
(`Velin_0.1.0_x64-setup.exe`, dans la langue de Windows) et **deux** MSI
(`…_en-US.msi` et `…_fr-FR.msi`). Désinstaller d'abord la version précédente de Velin,
puis installer le `.exe`.

Les boutons des fenêtres natives de Windows (« Ouvrir », « Annuler » dans la fenêtre
d'ouverture de fichier, par exemple) restent dans la langue de Windows : c'est normal.
Seuls le titre de ces fenêtres et le nom du filtre (« Markdown ») viennent de Velin.

| # | Cas | Attendu |
|---|---|---|
| 7.17 | Installation avec le `.exe` sur Windows en français | Installateur en français |
| 7.18 | Paramètres Windows, Applications : Velin | Éditeur affiché : **EsyrisX** (plus « github ») |
| 7.19 | Lancer Velin ; Paramètres (⚙) | Interface en français ; nouveau réglage « Langue » en haut, sur « Comme le système », avec l'indication « Appliquée au prochain démarrage de Velin » |
| 7.20 | « Langue » : English ; fermer le panneau | Message « La nouvelle langue sera appliquée au prochain démarrage » ; l'interface **reste** en français pour l'instant ; les autres réglages (thème, police...) n'ont pas changé |
| 7.21 | Fermer Velin, le relancer | Toute l'interface en anglais : barre (New, Open, Recent, Save...), infobulles des boutons de mise en forme (survoler 4 ou 5 boutons), barre d'état (« words, characters »), titre de la fenêtre (« Untitled - Velin ») |
| 7.22 | Ctrl+F, puis Ctrl+H ; Ctrl+K ; Paramètres ; menu Export | Recherche, remplacement, dialogue de lien, paramètres (avec « About Velin ») et menu d'export en anglais ; **aucun** texte français oublié |
| 7.23 | Ctrl+O | Titre de la fenêtre d'ouverture en anglais (les boutons restent en français, voir plus haut) |
| 7.24 | Ouvrir `ansi.md` | Message de refus en anglais |
| 7.25 | Ouvrir `enorme.md` (phase 6) | Question sur le fichier volumineux en anglais, taille en « MB » |
| 7.26 | Modifier un document, attendre 5 s, `Stop-Process -Name velin -Force`, relancer | Question de récupération en anglais, date au format anglais (mois/jour/année) |
| 7.27 | Mode formaté sur un document qui a un tableau et une formule | Menus et infobulles du tableau et de la formule en anglais |
| 7.28 | Exporter `notes.md` en HTML (un fichier avec une note de bas de page : `Texte[^1]` puis `[^1]: Note.`), ouvrir dans le navigateur | Export correct ; le texte du document n'est pas traduit (seul le lien de retour de la note est en anglais) |
| 7.29 | « Langue » : Comme le système ; relancer | Retour au français partout ; documents et réglages intacts |
| 7.30 | (Facultatif) Langue de Windows en anglais (ou installer le `…_en-US.msi` à la place du `.exe`) | Velin en anglais avec « Comme le système » ; MSI anglais : installateur en anglais, éditeur EsyrisX |

Préparation pour 7.28, dans `C:\recette-marklite` :

````powershell
[IO.File]::WriteAllText("$PWD\notes.md", "# Notes`n`nUn texte en français[^1].`n`n[^1]: Une note.`n")
````

## Phase 7 : documentation et mentions légales (étape 3)

Version à installer : artefact Windows `velin-Windows` du run CI qui suit la révision
`ea9d208` sur la branche `revue`. Désinstaller d'abord la version précédente de Velin,
puis installer le `.exe`.

| # | Cas | Attendu |
|---|---|---|
| 7.31 | Ouvrir <https://github.com/EsyrisX/Velin/blob/revue/README.md> | README en anglais lisible : logo, six captures affichées, liens internes (demo, CONTRIBUTING, TRADEMARKS, THIRD-PARTY-NOTICES) qui fonctionnent ; aucune information personnelle |
| 7.32 | Dans Velin : Paramètres, « À propos de Velin » (en français), puis la même chose en anglais (cas 7.20 et 7.21) | Une ligne mentionne `THIRD-PARTY-NOTICES.md`, installé avec Velin, dans les deux langues |
| 7.33 | `Get-ChildItem "$env:LOCALAPPDATA\Velin", "$env:ProgramFiles\Velin" -Filter THIRD-PARTY-NOTICES.md -Recurse -ErrorAction SilentlyContinue` | Le fichier est trouvé dans le dossier d'installation ; il s'ouvre dans Velin |
| 7.34 | Ouvrir `docs/demo.md` du dépôt (le télécharger depuis GitHub avec l'image `docs/images/landscape.svg` dans un sous-dossier `images`) ; mode formaté, puis retour en mode brut sans rien modifier | Tout s'affiche (tableaux, code, formules, diagramme, image, notes) ; aucun « ● » ; à la fermeture, aucune question |
| 7.35 | Désinstaller Velin | `THIRD-PARTY-NOTICES.md` est supprimé avec l'application (même commande qu'en 7.33 : rien) |

## Phase 7 : allègement du démarrage (étape 4)

Version à installer : artefact Windows `velin-Windows` du run CI qui suit la révision
`f1dda6f` sur la branche `revue`. Désinstaller d'abord la version précédente de Velin,
puis installer le `.exe`.

Ce qui change : la recherche, les dialogues d'insertion, les paramètres et l'export ne
sont plus chargés au démarrage, mais à leur première ouverture. Chaque cas ci-dessous
se fait **juste après un lancement de Velin** (fermer et relancer entre deux cas si
besoin), pour tester la toute première ouverture.

| # | Cas | Attendu |
|---|---|---|
| 7.36 | Lancer Velin trois fois de suite (fermer entre chaque) | La fenêtre s'affiche aussi vite qu'avant (impression générale), déjà prête : la coloration du Markdown en mode brut est là dès le premier texte tapé |
| 7.37 | Ouvrir `simple.md` en mode brut ; appuyer très vite **Ctrl+F puis Ctrl+H** | Une seule barre de recherche, avec la ligne « Remplacer » ; la recherche fonctionne |
| 7.38 | Relancer ; appuyer très vite **trois fois Ctrl+K** | Un seul dialogue de lien ; Échap le ferme ; le texte n'a pas changé |
| 7.39 | Relancer ; boutons image, tableau et bloc de code de la barre (un par lancement ou à la suite) | Chaque dialogue s'ouvre au premier clic, rapidement |
| 7.40 | Relancer ; double-clic rapide sur ⚙ | Un seul panneau de paramètres |
| 7.41 | Relancer ; menu « Exporter », HTML puis PDF | Le menu s'ouvre au premier clic ; les deux exports fonctionnent comme avant |
| 7.42 | Relancer ; Ctrl+E (mode formaté) sur `diagrammes.md` | Comme avant : diagrammes, formules et tableaux affichés |
| 7.43 | Changer la langue (English), relancer, refaire 7.37 et 7.38 | Même comportement, textes en anglais ; remettre ensuite la langue voulue |

## Phase 7 : publication de la v0.1.0 (étape 5) et fin de la phase 7

Cette recette se fait sur les installateurs **du brouillon de release** créé par
`release.yml` après la pose de l'étiquette `v0.1.0` (page Releases du dépôt, brouillon
« Velin 0.1.0 », visible seulement par EsyrisX). Ne publier le brouillon qu'une fois
tous les cas OK.

Préparation : télécharger dans un dossier vide le `.exe`, les deux `.msi` et
`SHA256SUMS.txt` du brouillon, puis dans ce dossier :

````powershell
$sums = Get-Content .\SHA256SUMS.txt | ForEach-Object { $h, $n = $_ -split '\s+', 2; [pscustomobject]@{ Name = $n; Hash = $h.ToUpper() } }
Get-ChildItem -File | Where-Object Name -ne SHA256SUMS.txt | ForEach-Object {
  $attendu = ($sums | Where-Object Name -eq $_.Name).Hash
  "{0} : {1}" -f $_.Name, ($(if ((Get-FileHash $_.FullName -Algorithm SHA256).Hash -eq $attendu) { "OK" } else { "DIFFÉRENT" }))
}
````

| # | Cas | Attendu |
|---|---|---|
| 7.44 | Commande de la préparation | Chaque fichier téléchargé affiche « OK » |
| 7.45 | Page du brouillon | Titre « Velin 0.1.0 » ; 7 installateurs et `SHA256SUMS.txt` ; notes en anglais (fichier à télécharger, SmartScreen, Gatekeeper, vérification SHA-256) ; liens vers CHANGELOG et README qui pointent vers `EsyrisX/Velin` |
| 7.46 | Désinstaller toute version de Velin ; installer le `.exe` du brouillon | Avertissement SmartScreen « éditeur inconnu » (attendu, installateur non signé) ; « Informations complémentaires », « Exécuter quand même » : installation normale |
| 7.47 | Paramètres Windows, Applications | « Velin », version 0.1.0, éditeur EsyrisX |
| 7.48 | Paramètres de Velin, « À propos de Velin » | Version 0.1.0 ; adresse du dépôt `https://github.com/EsyrisX/Velin` |
| 7.49 | Passage de non-régression : 1.1 à 1.4, 2.2, 3.14, 4.10, 4.19, 5.5, 5.17, 6.2, 6.4, 6.15, 6.23, 6.28, 6.41, 7.7, 7.8, 7.21 (anglais) puis retour au français, 7.37, 7.38, puis R.1 à R.6 | Tous OK |
| 7.50 | (Facultatif) Désinstaller, installer `Velin_0.1.0_x64_fr-FR.msi`, lancer, ouvrir `simple.md` | Installation et ouverture normales |

Après la recette : sur la page du brouillon, « Publish release ». Prévenir la
supervision, qui fera la vérification finale et donnera la commande de l'étiquette
`phase-7-validated`.

## Version 0.1.1 (maintenance) : recette du brouillon de release

Cette recette se fait sur les installateurs **du brouillon** « Velin 0.1.1 », créé par
`release.yml` après la pose de l'étiquette `v0.1.1`. L'application elle-même ne change
pas : on vérifie surtout la mise à jour depuis la 0.1.0 et les nouveaux documents.

Préparation : Velin **0.1.0** installé (celui de la release publiée), avec au moins
deux fichiers dans les récents et un réglage changé (par exemple le thème « Sombre »).
Télécharger le `.exe`, les deux `.msi` et `SHA256SUMS.txt` du brouillon dans un dossier
vide, puis lancer la commande de vérification de la préparation des cas 7.44 à 7.50.

| # | Cas | Attendu |
|---|---|---|
| 11.1 | Commande de vérification des sommes | Chaque fichier téléchargé affiche « OK » |
| 11.2 | Page du brouillon | Titre « Velin 0.1.1 » ; 7 installateurs et `SHA256SUMS.txt` ; notes en anglais : « What's new in 0.1.1 » (version de maintenance, paquets Linux), configuration Linux minimale, « Upgrading from an earlier version » ; plus de texte « first public release » ni « Upgrading from MarkLite » |
| 11.3 | **Sans désinstaller la 0.1.0**, lancer `Velin_0.1.1_x64-setup.exe` (SmartScreen : « Exécuter quand même ») | L'installateur met à jour la version installée, sans erreur |
| 11.4 | Paramètres Windows, Applications | **Une seule** entrée Velin, version 0.1.1, éditeur EsyrisX |
| 11.5 | Lancer Velin | Thème et autres réglages conservés ; fichiers récents conservés ; « À propos de Velin » : version 0.1.1 |
| 11.6 | Ouvrir `simple.md`, le modifier, Ctrl+S, fermer, rouvrir | Enregistrement et réouverture normaux |
| 11.7 | Passage rapide : 2.2, 4.10, 5.17, 6.28, 7.37, puis R.1 à R.6 | Tous OK |
| 11.8 | Ouvrir <https://github.com/EsyrisX/Velin/tree/version/0.1.1> en thème GitHub sombre, puis clair (Settings, Appearance) | Logo du README lisible dans les deux thèmes (logo clair sur fond sombre, logo foncé sur fond clair) |
| 11.9 | (Facultatif) Désinstaller, installer `Velin_0.1.1_x64_fr-FR.msi`, lancer | Installation et lancement normaux |

Après la recette : « Publish release » sur la page du brouillon, puis prévenir la
supervision.

## Version 0.1.2 (documentation) : recette du brouillon de release

Cette recette se fait sur les installateurs **du brouillon** « Velin 0.1.2 ». Seule la
documentation change : on vérifie la mise à jour depuis la 0.1.1 et les nouvelles
sections du README. Préparation : Velin **0.1.1** installé ; télécharger le `.exe`,
les deux `.msi` et `SHA256SUMS.txt` du brouillon dans un dossier vide, puis lancer la
commande de vérification de la préparation des cas 7.44 à 7.50.

| # | Cas | Attendu |
|---|---|---|
| 12.1 | Commande de vérification des sommes | Chaque fichier téléchargé affiche « OK » |
| 12.2 | Page du brouillon | Titre « Velin 0.1.2 » ; 7 installateurs et `SHA256SUMS.txt` ; notes : « What's new in 0.1.2 » (version de documentation) et une section « Code signing policy » qui indique que les installateurs ne sont **pas encore signés** |
| 12.3 | Sans désinstaller, lancer `Velin_0.1.2_x64-setup.exe` | Mise à jour sans erreur ; une seule entrée Velin 0.1.2 dans Paramètres, Applications, éditeur EsyrisX |
| 12.4 | Lancer Velin | Réglages et fichiers récents conservés ; « À propos de Velin » : version 0.1.2 |
| 12.5 | Passage rapide : 2.2, 4.10, 6.28, 7.37, puis R.1 à R.6 | Tous OK |
| 12.6 | Ouvrir <https://github.com/EsyrisX/Velin/tree/version/0.1.2> : sections « Code signing policy », « Privacy » et « Uninstalling » | Lisibles ; liens internes fonctionnels ; aucune information personnelle (seulement EsyrisX) |

Après la recette : « Publish release » sur la page du brouillon, puis prévenir la
supervision.

## Version 0.2.0 : Celvrite (renommage) : recette du brouillon de release

Cette recette se fait sur les installateurs **du brouillon** « Celvrite 0.2.0 », créé
par `release.yml` après la pose de l'étiquette `v0.2.0` (dépôt déjà renommé en
`EsyrisX/Celvrite`). Celvrite est une **nouvelle application** : son installateur ne
remplace pas Velin. Processus `celvrite`, journaux dans
`%LOCALAPPDATA%\io.github.esyrisx.celvrite\logs`, données dans
`%APPDATA%\io.github.esyrisx.celvrite`.

Préparation, **avec Velin 0.1.1 installé** (celui de la release publiée) :

1. Dans Velin : thème « Sombre » ; ouvrir `simple.md` puis `autre.md` (récents).
2. Dans `autre.md`, taper « copie de Velin » sans enregistrer ; attendre **5 s** ;
   `Stop-Process -Name velin -Force`. Ne pas relancer Velin.
3. Télécharger le `.exe`, les deux `.msi` et `SHA256SUMS.txt` du brouillon dans un
   dossier vide, puis lancer la commande de vérification des cas 7.44 à 7.50.

| # | Cas | Attendu |
|---|---|---|
| 20.1 | Commande de vérification des sommes | Chaque fichier téléchargé affiche « OK » |
| 20.2 | Page du brouillon | Titre « Celvrite 0.2.0 » ; 7 installateurs `Celvrite_0.2.0_…` et `SHA256SUMS.txt` ; notes : « What's new in 0.2.0 », « Upgrading from Velin » (fermer Velin, installer, lancer, réglages à refaire, désinstaller Velin), « Code signing policy » (pas encore signé) ; les liens vers CHANGELOG et README s'ouvrent sur `EsyrisX/Celvrite` |
| 20.3 | **Sans désinstaller Velin**, installer `Celvrite_0.2.0_x64-setup.exe` (SmartScreen : « Exécuter quand même ») | Installation normale ; menu Démarrer et barre des tâches avec la **nouvelle icône** |
| 20.4 | Paramètres Windows, Applications | **Deux** entrées : Velin 0.1.1 et Celvrite 0.2.0, éditeur EsyrisX (c'est attendu) |
| 20.5 | Premier lancement de Celvrite | Question de récupération pour `autre.md` ; « Récupérer » : texte « copie de Velin » retrouvé, onglet ● ; menu Récents : `simple.md` et `autre.md` |
| 20.6 | Paramètres | Réglages par défaut (thème « Comme le système », pas « Sombre » : remise à zéro prévue) ; « À propos de Celvrite » : nouveau logo, version 0.2.0, adresse `https://github.com/EsyrisX/Celvrite` |
| 20.7 | Fermer l'onglet `autre.md` (« Ne pas enregistrer ») ; fermer Celvrite ; relancer | **Aucune** question de récupération (migration non rejouée) |
| 20.8 | Fermer Celvrite. `Test-Path "$env:APPDATA\io.github.esyrisx.celvrite\migration-velin.done"` puis `Get-ChildItem "$env:APPDATA\io.github.esyrisx.velin" -Recurse` | `True` ; le dossier de Velin est intact |
| 20.9 | `Get-ChildItem "$env:LOCALAPPDATA\io.github.esyrisx.celvrite\logs"` puis ouvrir `celvrite.log` | Une ligne « migration depuis io.github.esyrisx.velin » |
| 20.10 | Thème clair puis sombre ; barre d'outils ; titre de la fenêtre | Symbole Celvrite et nom au début de la barre, lisibles dans les deux thèmes ; titre « … - Celvrite » ; aucun « Velin » visible nulle part (passer aussi l'interface en anglais : « About Celvrite ») |
| 20.11 | Double-clic sur un `.md` dans l'Explorateur (« Ouvrir avec », choisir Celvrite si Windows demande) | Celvrite ouvre le fichier |
| 20.12 | Désinstaller Velin ; relancer Celvrite | Celvrite fonctionne ; fichiers récents toujours là |
| 20.13 | Passage de non-régression : 1.1 à 1.4, 2.2, 4.10, 5.17, 6.2, 6.15, 6.23, 6.28 (avec `Stop-Process -Name celvrite -Force`), 7.37, 7.38, puis R.1 à R.6 | Tous OK |
| 20.14 | Ouvrir <https://github.com/EsyrisX/Celvrite> en thème GitHub sombre puis clair | README avec le logo Celvrite lisible dans les deux thèmes ; captures avec le nouveau nom |
| 20.15 | (Facultatif) Désinstaller, installer `Celvrite_0.2.0_x64_fr-FR.msi`, lancer | Installation et lancement normaux |

Après la recette : « Publish release » sur la page du brouillon, puis prévenir la
supervision.

## Version 0.3.0 : export PMD (étape 3) : recette des installateurs d'essai

Cette recette se fait sur les installateurs de **l'essai à blanc** de `release.yml`
lancé sur la branche `feature/pmd` (artefact `celvrite-release` du run indiqué par la
supervision ; il faut être connecté à GitHub pour le télécharger). La version n'est
pas encore changée : l'application s'affiche **0.2.0**, mais contient l'export PMD.
L'installateur remplace Celvrite 0.2.0 (même application).

Préparation :

1. Installer `Celvrite_0.2.0_x64-setup.exe` de l'artefact par-dessus Celvrite 0.2.0.
2. Créer dans un dossier de test :
   - `simple-pmd.md` : `# Notes` puis une ligne `Un cœur, 5 €, « bonjour ».`
   - `emoji.md` : `Bonjour 😀 et une flèche →`
   - `profond.md` : une seule ligne de **33** signes `>` suivis de ` texte`
   - `ancres.md` : `# Sommaire`, `[Aller](#été-à-lécole)`, puis `## Été à l'école`
   - copier `docs/demo.md` du dépôt (avec son dossier d'images).

| # | Cas | Attendu |
|---|---|---|
| 30.1 | Ouvrir `simple-pmd.md`, ouvrir le menu Exporter | L'entrée « Exporter en PMD 0.1 (brouillon)… » est présente, après les exports existants ; l'infobulle du bouton cite « PMD » |
| 30.2 | Choisir l'export PMD | **Aucune question de pertes** ; la boîte d'enregistrement s'ouvre, titre « Exporter en PMD 0.1 (brouillon) », type « PMD 0.1 (brouillon) », nom proposé `simple-pmd.pmd` |
| 30.3 | Enregistrer, puis ouvrir `simple-pmd.pmd` dans le Bloc-notes | Première ligne `%PMD-0.1`, dernière ligne `%PMD:end` ; le texte « Un cœur, 5 €, « bonjour ». » est lisible avec ses accents ; fichier d'environ 147 Ko (deux faces de police intégrées : normale, et grasse pour le titre) |
| 30.4 | Revenir dans Celvrite | Le document n'est **pas** marqué modifié, l'onglet et le mode n'ont pas changé ; aucun message d'erreur |
| 30.5 | Ouvrir `demo.md`, exporter en PMD | La question des pertes s'affiche d'abord et liste au moins les formules et les diagrammes ; « Continuer » ouvre la boîte d'enregistrement ; le fichier est écrit |
| 30.6 | Refaire 30.5, mais choisir « Annuler » dans la question, puis refaire en annulant la boîte d'enregistrement | Rien n'est écrit, aucun message d'erreur, le document reste inchangé |
| 30.7 | Passer en mode formaté (Ctrl+E) dans `demo.md`, exporter en PMD | Même déroulement qu'en 30.5 ; après l'export, toujours en mode formaté, document non modifié |
| 30.8 | Ouvrir `emoji.md`, exporter en PMD | Message d'erreur **avant toute boîte** : « Export PMD refusé : ces caractères n'existent pas dans les polices… » avec 😀 (U+1F600) et → (U+2192) ; aucune boîte d'enregistrement, aucun fichier |
| 30.9 | Ouvrir `profond.md`, exporter en PMD | Message « Export PMD refusé : le document imbrique 33 niveaux… le format PMD en accepte au plus 32 » ; aucune boîte, aucun fichier |
| 30.10 | Retirer un `>` de `profond.md` (32 niveaux), enregistrer, exporter en PMD | L'export réussit |
| 30.11 | Ouvrir `ancres.md`, exporter en PMD, ouvrir le fichier dans le Bloc-notes | Le titre est écrit `## Été à l'école {#ete-a-lecole}` et le lien `[Aller](#ete-a-lecole)` |
| 30.12 | Exporter `simple-pmd.md` de nouveau sous le même nom | Windows demande de remplacer le fichier ; après « Oui », le fichier est remplacé, sans fichier temporaire laissé dans le dossier |
| 30.13 | Pendant un export de `demo.md`, regarder le bouton Exporter et la barre d'état | Le bouton est inactif pendant la préparation et « Préparation de l'export… » peut apparaître brièvement ; un second clic ne lance rien |
| 30.14 | Non-régression : exporter `demo.md` en HTML, puis en PDF | Les deux exports fonctionnent comme en 0.2.0 |
| 30.15 | Réglages : langue « English », redémarrer, ouvrir le menu Exporter | Entrée « Export to PMD 0.1 (draft)… » ; refaire 30.8 : message en anglais. Remettre la langue d'origine |
| 30.16 | Envoyer à la supervision `simple-pmd.pmd`, `demo.pmd` et `ancres.pmd` | La supervision les valide avec l'outil de référence (`pmd check` et `pmd pdf`) : résultat noté ici |

## Version 0.3.0 (export PMD) : recette du brouillon de release

Cette recette se fait sur les installateurs **du brouillon** « Celvrite 0.3.0 », créé
par `release.yml` après la pose de l'étiquette `v0.3.0`. L'export PMD a déjà été
recetté (cas 30.1 à 30.16) : on vérifie surtout la mise à jour et que le brouillon
contient bien la même application.

Préparation : Celvrite **0.2.0** installé (celui de la release publiée, ou
l'installateur d'essai des cas 30.x), avec le thème « Sombre » et au moins deux
fichiers dans les récents. Garder `simple-pmd.md` et `emoji.md` des cas 30.x.
Télécharger le `.exe`, les deux `.msi` et `SHA256SUMS.txt` du brouillon dans un dossier
vide, puis lancer la commande de vérification de la préparation des cas 7.44 à 7.50.

| # | Cas | Attendu |
|---|---|---|
| 31.1 | Commande de vérification des sommes | Chaque fichier téléchargé affiche « OK » |
| 31.2 | Page du brouillon | Titre « Celvrite 0.3.0 » ; 7 installateurs `Celvrite_0.3.0_…` et `SHA256SUMS.txt` ; notes en anglais : « What's new in 0.3.0 » (Export to Portable Markdown, format en brouillon, pertes, refus, taille), lien vers les notes de la 0.2.0 pour Velin, « Upgrading from an earlier version » |
| 31.3 | Page Actions du run déclenché par l'étiquette | Le travail « Étiquette et version » est vert : l'étiquette est annotée et signée EsyrisX (contrôle P3) |
| 31.4 | **Sans désinstaller la 0.2.0**, lancer `Celvrite_0.3.0_x64-setup.exe` (SmartScreen : « Exécuter quand même ») | L'installateur met à jour la version installée, sans erreur |
| 31.5 | Paramètres Windows, Applications | **Une seule** entrée Celvrite, version 0.3.0, éditeur EsyrisX |
| 31.6 | Lancer Celvrite | Thème et fichiers récents conservés ; « À propos de Celvrite » : version 0.3.0 |
| 31.7 | Ouvrir `simple-pmd.md`, menu Exporter, « Exporter en PMD 0.1 (brouillon)… », enregistrer sous `simple-pmd-031.pmd`, puis `Get-FileHash simple-pmd-031.pmd` | Aucune question de pertes ; empreinte SHA-256 **`A3FF7C5E673D2AD12533DB2DEA7F587CA308A4309F50203FC5943C46A39F993D`**, identique au fichier du cas 30.16 (même écrivain, mêmes polices) |
| 31.8 | Ouvrir `emoji.md`, exporter en PMD | Message « Export PMD refusé… » avec U+1F600 et U+2192 ; aucune boîte d'enregistrement |
| 31.9 | Passage rapide : double-clic sur un `.md`, Ctrl+E dans les deux sens, export HTML, 6.28 (avec `Stop-Process -Name celvrite -Force`) | Tous OK |
| 31.10 | (Facultatif) Désinstaller, installer `Celvrite_0.3.0_x64_fr-FR.msi`, lancer | Installation et lancement normaux |

Après la recette : « Publish release » sur la page du brouillon, puis prévenir la
supervision.

## Version 0.4.0, étape 3 : ouvrir et voir les fichiers PMD

Cette recette se fait sur les installateurs de **l'essai à blanc** de `release.yml`
lancé sur `feature/pmd-edit` (artefact `celvrite-release` du run indiqué par la
supervision). La version n'est pas encore changée : l'application s'affiche **0.3.0**,
mais elle sait ouvrir les `.pmd`. Rien n'est encore enregistrable dans un PMD (étape 4).

Préparation :

1. Installer `Celvrite_0.3.0_x64-setup.exe` de l'artefact par-dessus Celvrite 0.3.0.
2. Décompresser le dossier de test `recette-pmd` fourni par la supervision : exemples
   de la spécification (`report`, `invoice`, `form`, `article`), `demo.pmd` et
   `ancres.pmd` (exports de Celvrite), `invalide.pmd` (du HTML dans le corps),
   `pas-du-pmd.pmd` (un simple texte), `crlf.pmd` (fins de ligne Windows), `piege.pmd`
   (une image SVG qui contient un script), `long.pmd` (67 pages), et le dossier
   `reference/` (PDF produits par l'outil officiel `pmd`).
3. Dans PowerShell, dans ce dossier : `Get-FileHash *.pmd > avant.txt`.

| # | Cas | Attendu |
|---|---|---|
| 40.1 | Double-cliquer sur `report.pmd` (si Windows demande avec quelle application l'ouvrir, choisir Celvrite) | Celvrite s'ouvre sur l'**aperçu** : 2 pages blanches au format A4, numérotées ; badge « PMD » dans l'onglet et dans la barre d'état ; une phrase indique que liens et champs ne sont pas cliquables |
| 40.2 | Comparer les pages avec `reference/report.pdf` ouvert à côté | Même mise en page, page par page : titres, tableau, graphique, listes, surlignage, citation encadrée, pied de page « 1 / 2 » |
| 40.3 | `report.pmd` contient des commentaires | Une indication dit que le fichier est en **lecture seule**, et pourquoi |
| 40.4 | Thème « Sombre » dans les Paramètres, puis revenir à l'aperçu | L'interface est sombre, les pages restent blanches comme du papier |
| 40.5 | Ctrl+Plus, Ctrl+Moins, Ctrl+0 dans l'aperçu | Les pages grossissent, rapetissent, puis reviennent à la taille par défaut |
| 40.6 | Ctrl+E | Le **mode brut** montre le texte du corps (titres en `#`, directives `:::`) ; taper du texte ne change rien ; un message dit que la modification arrive plus tard ; Ctrl+E revient à l'aperçu |
| 40.7 | Ouvrir `invoice.pmd`, puis `form.pmd`, puis `article.pmd` (Ctrl+O : le dialogue propose un filtre PMD) | Les trois s'affichent, conformes à `reference/invoice.pdf` et `reference/form.pdf` (tableaux, montants, champs de formulaire non cliquables) |
| 40.8 | Ouvrir `demo.pmd` et `ancres.pmd` | `demo.pmd` : 3 pages, conformes à `reference/demo.pdf` ; `ancres.pmd` : 1 page avec « Été à l'école » |
| 40.9 | Ouvrir `long.pmd` et faire défiler jusqu'à la fin | 67 pages ; le défilement reste fluide, les pages apparaissent au fur et à mesure |
| 40.10 | Ouvrir `invalide.pmd` | Le fichier s'ouvre, avec un **bandeau** qui signale l'erreur (HTML) et sa ligne dans le corps |
| 40.11 | Ouvrir `pas-du-pmd.pmd`, puis `crlf.pmd` | Refus clair pour chacun (« n'est pas du Portable Markdown », ou fichier illisible), aucun onglet ouvert |
| 40.12 | Ouvrir `piege.pmd` | L'aperçu montre un petit rectangle rouge ; **aucune fenêtre d'alerte** ne s'ouvre, rien d'autre ne se passe |
| 40.13 | Glisser `form.pmd` depuis l'Explorateur sur la fenêtre | Il s'ouvre en aperçu dans un nouvel onglet |
| 40.14 | Fermer Celvrite, le relancer, menu des récents, choisir `report.pmd` | Il se rouvre en aperçu |
| 40.15 | Dans un PMD ouvert : Ctrl+S, bouton Enregistrer, menu Exporter, barre de mise en forme, insertion d'image | Commandes désactivées, avec une infobulle qui dit pourquoi ; Ctrl+S ne fait rien et n'affiche aucune erreur |
| 40.16 | Fermer tous les onglets, puis `Get-FileHash *.pmd > apres.txt`, puis `Compare-Object (Get-Content avant.txt) (Get-Content apres.txt)` | Aucune différence : ouvrir, basculer, zoomer et fermer n'ont modifié **aucun octet** |
| 40.17 | Non-régression : ouvrir un `.md`, Ctrl+E dans les deux sens, modifier, Ctrl+S, export HTML | Tout fonctionne comme en 0.3.0 |
| 40.18 | Paramètres, langue « English », redémarrer, rouvrir `report.pmd` | Badge, messages et infobulles en anglais. Remettre la langue d'origine |

## Version 0.4.0, étape 4 : modifier et enregistrer les fichiers PMD

Cette recette se fait sur les installateurs de **l'essai à blanc** de `release.yml`
lancé sur `feature/pmd-edit` à `1850772` (run 51588657456, artefact
`celvrite-installers-Windows`). L'application s'affiche toujours **0.3.0**. Si la
recette 40 n'est pas finie, la terminer sur ce nouvel installateur : 40.6 et 40.15 sont
remplacés par les cas ci-dessous (un PMD se modifie et s'enregistre désormais) ; les
exports d'un PMD restent désactivés jusqu'à l'étape 5.

Préparation :

1. Installer `Celvrite_0.3.0_x64-setup.exe` de l'artefact par-dessus la version
   installée.
2. Décompresser le dossier de test `recette-pmd-edition` fourni par la supervision :
   `modifier.pmd` (copie de `demo.pmd`), `facture.pmd` (copie de `invoice.pmd`),
   `avec-layout.pmd` (une section `layout` enregistrée par `pmd record`),
   `commentaires.pmd` (copie de `report.pmd`, lecture seule) et `signature.pmd`
   (lecture seule).
3. Dans PowerShell, dans ce dossier : `Get-FileHash *.pmd > avant.txt`.

| # | Cas | Attendu |
|---|---|---|
| 41.1 | Ouvrir `modifier.pmd`, Ctrl+E (mode brut), puis Ctrl+S **sans rien taper** | Rien ne change : l'onglet n'est pas marqué « modifié ». `Get-FileHash modifier.pmd` donne la même empreinte que dans `avant.txt` |
| 41.2 | En mode brut, sous le titre `# Celvrite demo`, ajouter une ligne vide puis `Phrase ajoutée en recette : é à ç.` | L'onglet est marqué « modifié » ; l'aperçu (Ctrl+E) montre la phrase, avec une mention « Modifications non enregistrées. » |
| 41.3 | Ctrl+S | Enregistré sans message d'erreur, l'onglet n'est plus « modifié ». Fermer l'onglet, rouvrir `modifier.pmd` : la phrase est dans l'aperçu, les images et le reste du document n'ont pas changé |
| 41.4 | Ajouter la ligne `<b>gras</b>`, puis Ctrl+S | Fenêtre « Enregistrement refusé » : rien n'a été écrit, « Ligne … : HTML interdit… » avec le bon numéro de ligne du corps, et la proposition « Enregistrer sous… (.md) ». Cliquer « Fermer » : l'onglet reste « modifié » |
| 41.5 | Remplacer cette ligne par `%PMD:body`, puis Ctrl+S | Refus : « une ligne ne peut pas commencer par « %PMD: » … » avec sa ligne. Fermer |
| 41.6 | Remplacer par `Une étoile : ★`, puis Ctrl+S | Refus : « caractère absent des polices du fichier », avec sa ligne. Fermer |
| 41.7 | Remplacer par `Lien [relatif](notes.md).`, puis Ctrl+S | Refus : « lien relatif ; mettez une adresse complète… ». Supprimer la ligne, Ctrl+S : enregistré |
| 41.8 | Sauvegarde automatique activée (Paramètres), taper `<b>x</b>` et attendre quelques secondes | Aucune fenêtre ; la barre d'état indique « Sauvegarde automatique arrêtée : … ». Supprimer la ligne : le message disparaît et la sauvegarde automatique reprend (l'onglet repasse « enregistré ») |
| 41.9 | Ouvrir `avec-layout.pmd`, ajouter une phrase dans le corps, Ctrl+S | Enregistré. Le fichier se rouvre en aperçu avec la phrase. Si l'outil `pmd` est installé : `pmd check avec-layout.pmd` dit que la section `layout` est celle du document (sinon, le noter et passer) |
| 41.10 | Ouvrir `commentaires.pmd`, puis `signature.pmd`, Ctrl+E | Mode brut **non modifiable** (taper ne change rien) ; le bouton Enregistrer est désactivé, avec l'infobulle « Enregistrer : fichier PMD en lecture seule » ; Ctrl+S n'écrit rien |
| 41.11 | Dans `commentaires.pmd` : Fichier, Enregistrer sous, nom `copie-commentaires.md` | Question « Enregistrer en Markdown » qui liste les pertes, dont images intégrées, style, polices et commentaires. « Annuler » : rien n'est écrit. Recommencer, « Enregistrer » : `copie-commentaires.md` est créé, l'onglet devient un document Markdown (le mode formaté redevient possible) |
| 41.12 | Ouvrir `facture.pmd`, ajouter une phrase, Enregistrer sous, nom `facture-2.pmd` | `facture-2.pmd` créé et ouvert dans le même onglet (badge PMD, aperçu avec la phrase) ; `facture.pmd` n'a pas changé (empreinte de `avant.txt`) |
| 41.13 | Enregistrer sous avec le nom d'un PMD déjà ouvert dans un autre onglet | Refus : fichier déjà ouvert dans un autre onglet, rien n'est écrit |
| 41.14 | `modifier.pmd` ouvert et modifié (non enregistré) : dans le Bloc-notes, ouvrir `modifier.pmd`, changer la 3e ligne `title: Celvrite demo` en `title: Celvrite demo modifiée`, enregistrer. Revenir dans Celvrite | Question du fichier modifié ailleurs. Choisir « Garder ma version », puis Ctrl+S : enregistré. Rouvrir : votre texte est là, **et** la ligne `title:` changée dans le Bloc-notes aussi (vérifier dans le Bloc-notes : seul le corps vient de Celvrite) |
| 41.15 | `facture-2.pmd` modifié : dans l'Explorateur, le remplacer par un fichier texte quelconque renommé `facture-2.pmd` ; « Garder ma version » puis Ctrl+S | Refus : « sur le disque, le fichier n'est plus du PMD lisible. Utilisez « Enregistrer sous » » ; rien n'est écrit |
| 41.16 | Modifier `modifier.pmd` sans enregistrer, fermer l'onglet, choisir « Enregistrer » alors que le corps contient `<b>x</b>` | Refus avec proposition du `.md` ; « Fermer » : l'onglet **ne se ferme pas** (aucun travail perdu) |
| 41.17 | Modifier `modifier.pmd`, puis terminer Celvrite par le Gestionnaire des tâches et le relancer | Le texte tapé est récupéré, en mode brut, toujours en PMD (badge) ; Ctrl+S l'enregistre |
| 41.18 | Fermer Celvrite. `Get-FileHash *.pmd > apres.txt`, puis `Compare-Object (Get-Content avant.txt) (Get-Content apres.txt)` | Seuls `modifier.pmd`, `avec-layout.pmd` (et `facture-2.pmd`, nouveau ou remplacé) diffèrent ; `facture.pmd`, `commentaires.pmd` et `signature.pmd` sont **identiques** |
| 41.19 | Non-régression : un `.md`, modifier, Ctrl+S, sauvegarde automatique, export HTML | Tout fonctionne comme en 0.3.0 |

## Version 0.4.0, étape 5 : exports d'un PMD et version 0.4.0

Cette recette se fait sur les installateurs de **l'essai à blanc** de `release.yml`
lancé sur `feature/pmd-edit` à `5f1a76a` (run 52266565728, artefact
`celvrite-installers-Windows`). L'application s'affiche désormais **0.4.0**.

Préparation :

1. Installer `Celvrite_0.4.0_x64-setup.exe` de l'artefact par-dessus la version
   installée.
2. Décompresser le dossier de test `recette-pmd-export` fourni par la supervision :
   les cinq fichiers de la recette 41 (copies neuves) et `reference/`, qui contient le
   PDF produit par l'outil officiel `pmd` pour chacun.
3. Dans PowerShell, dans ce dossier : `Get-FileHash *.pmd > avant.txt`.

| # | Cas | Attendu |
|---|---|---|
| 42.1 | À propos | Version **0.4.0** |
| 42.2 | Ouvrir `facture.pmd` **sans le modifier**, Exporter, « Exporter en PDF… », nom `facture-export.pdf` | Le PDF est écrit directement, sans fenêtre d'impression. `Get-FileHash facture-export.pdf, reference\facture.pdf` : **les deux empreintes sont identiques** |
| 42.3 | Même chose avec `commentaires.pmd` (lecture seule) puis `signature.pmd` | Export possible ; empreintes identiques à `reference\commentaires.pdf` et `reference\signature.pdf`. Dans le PDF de `commentaires`, les commentaires apparaissent comme des notes ; aucune signature dans celui de `signature` |
| 42.4 | Même chose avec `avec-layout.pmd` et `modifier.pmd` | Empreintes identiques à `reference\avec-layout.pdf` et `reference\modifier.pdf` |
| 42.5 | Dans `modifier.pmd`, ajouter une phrase dans le corps **sans enregistrer**, puis exporter en PDF | Le PDF contient la phrase (comme l'aperçu) ; l'onglet reste « modifié » ; `modifier.pmd` n'a pas changé (empreinte de `avant.txt`) |
| 42.6 | Ajouter `<b>x</b>`, puis exporter en PDF | Refus avec la ligne et la correction, comme pour l'enregistrement ; aucun PDF écrit. Supprimer la ligne |
| 42.7 | Dans `commentaires.pmd` : Exporter en HTML | Avant l'écriture, la liste des pertes (images intégrées, directives, attributs, style, polices, commentaires). « Annuler » : rien n'est écrit. Recommencer et accepter : le fichier HTML est écrit ; ouvert dans un navigateur, son onglet porte le `title:` des métadonnées du fichier |
| 42.8 | Dans un PMD ouvert : menu Exporter, barre de mise en forme, insertion et dépôt d'image | Export PMD, insertion et dépôt d'images désactivés, chacun avec son infobulle ; le reste fonctionne |
| 42.9 | Un `.md` ouvert : Enregistrer sous, taper `notes` alors qu'un `notes.md` existe dans le dossier | Refus : « Rien n'a été écrit : avec l'extension ajoutée, le nom devient celui d'un fichier qui existe déjà… » ; `notes.md` n'a pas changé |
| 42.10 | Même essai pour un export HTML (`notes` alors que `notes.html` existe) et un « Enregistrer sous » de PMD (`facture` alors que `facture.pmd` existe) | Même refus, rien n'est écrit |
| 42.11 | Enregistrer sous d'un PMD avec le nom `facture.v2` | Fichier `facture.v2.pmd` créé, toujours un PMD (badge), aucune question de pertes |
| 42.12 | Paramètres, langue « English », redémarrer | Toute l'interface en anglais, sans texte manquant ni clé brute ; menus d'export et messages de refus d'un PMD aussi. Remettre le français, redémarrer : tout en français |
| 42.13 | Fermer Celvrite. `Get-FileHash *.pmd > apres.txt`, puis `Compare-Object (Get-Content avant.txt) (Get-Content apres.txt)` | Seul `facture.v2.pmd` apparaît (nouveau) : aucun export n'a modifié un fichier |
| 42.14 | Non-régression : un `.md`, export HTML et PDF, mode formaté, sauvegarde automatique | Tout fonctionne comme avant |

## Version 0.5.0 : noms stables des installateurs (D11)

À faire sur les installateurs d'un essai à blanc de `release.yml` (artefact
`celvrite-installers-Windows`), puis de nouveau sur le brouillon de la release 0.5.0.
Le reste de la recette de la 0.5.0 (export PDF) viendra avec l'interface (étape 3).

| # | Cas | Attendu |
|---|---|---|
| 50.1 | Ouvrir l'artefact `celvrite-installers-Windows` | Exactement trois fichiers : `Celvrite-windows-x64-setup.exe`, `Celvrite-windows-x64-en-US.msi`, `Celvrite-windows-x64-fr-FR.msi`, sans sous-dossier ni numéro de version dans les noms |
| 50.2 | **Sans désinstaller la 0.4.2**, lancer `Celvrite-windows-x64-setup.exe` (SmartScreen : « Exécuter quand même ») | L'installateur met à jour la version installée, sans erreur ; une seule entrée Celvrite dans Paramètres, Applications, éditeur EsyrisX, avec la nouvelle version |
| 50.3 | Lancer Celvrite, Paramètres, « À propos de Celvrite » | La version affichée est celle de l'essai (0.5.0) : c'est là, et sur la page de la release, que se lit la version |
| 50.4 | (Brouillon seulement) Page du brouillon | Titre « Celvrite 0.5.0 » ; les 7 fichiers aux noms stables et `SHA256SUMS.txt` ; dans les notes, le tableau « Which file to download » cite ces noms et dit que la version est le titre de la page |
| 50.5 | (Brouillon seulement) Dans le dossier des téléchargements : `Get-FileHash .\Celvrite-windows-x64-setup.exe -Algorithm SHA256`, comparer avec la ligne de `SHA256SUMS.txt` ; même chose pour les deux `.msi` | Empreintes identiques |
| 50.6 | (Facultatif) Désinstaller, installer `Celvrite-windows-x64-fr-FR.msi`, lancer | Installation et lancement normaux ; même version dans « À propos » |
| 50.7 | (Après publication seulement) Ouvrir `https://github.com/EsyrisX/Celvrite/releases/latest/download/Celvrite-windows-x64-setup.exe` | Le téléchargement est celui de la 0.5.0 (même empreinte qu'en 50.5) |

## Version 0.5.0, étape 3 : nouvel export PDF (pmd-layout) et « Imprimer… »

Cette recette se fait sur les installateurs de **l'essai à blanc** de `release.yml`
lancé sur `version/0.5.0` à `d73287f` (run 52522828091, artefact
`celvrite-installers-Windows`, fichier `Celvrite-windows-x64-setup.exe`).
L'application s'affiche encore **0.4.2** (la version change à l'étape 4).

Préparation : installer l'artefact par-dessus la version installée. Dans un dossier
de test, créer avec le Bloc-notes (UTF-8) :

- `essai.md` : un titre, un paragraphe avec du **gras** et un lien
  `[lien](https://example.com)`, une liste avec `Grec : αβγ` et
  `Cyrillique : Жук`, un petit tableau, une note `[^1]` et sa définition
  `[^1]: La note.` ;
- `code.md` : un bloc de code ```` ```js ```` de trois lignes et une formule `$E=mc^2$` ;
- `hebreu.md` : la ligne `Shalom : שלום` ;
- `emoji.md` : la ligne `Fête 🎉 et 漢字`.

Puis `Get-FileHash *.md > avant.txt`.

| # | Cas | Attendu |
|---|---|---|
| 51.1 | Ouvrir `essai.md`, menu Exporter | « Exporter en HTML… », « Exporter en PDF… », « Exporter en PMD… » et « Imprimer… » |
| 51.2 | « Exporter en PDF… » | Question des pertes au titre propre au PDF, qui annonce les notes de bas de page (écrites à la fin, renvois [1]). « Annuler » : rien n'est écrit, aucun dialogue |
| 51.3 | Recommencer, accepter, enregistrer `essai.pdf` | Le PDF s'ouvre (navigateur ou lecteur PDF) : une page **A4**, titre du document « Essai… » dans les propriétés, texte sélectionnable, grec et cyrillique lisibles, le lien est cliquable, la note est en fin de document avec le renvoi [1], « 1 / 1 » en bas au centre |
| 51.4 | Recommencer jusqu'au dialogue d'enregistrement, puis « Annuler » | Rien n'est écrit |
| 51.5 | Paramètres, « Page du PDF » : Letter. Exporter de nouveau (`essai-letter.pdf`) | Pages au format Letter (propriétés du document : 8,5 × 11 pouces). Remettre A4 |
| 51.6 | Ouvrir `code.md`, Exporter en PDF | La question annonce les couleurs du code et la formule (gardée comme texte source). Le PDF montre le code sans couleurs et la formule en texte |
| 51.7 | Dans `code.md` : « Imprimer… » | La fenêtre d'impression de Windows s'ouvre comme avant (choisir « Microsoft Print to PDF ») : le code est coloré, la formule dessinée |
| 51.8 | Ouvrir `hebreu.md`, Exporter en PDF | Fenêtre « Export PDF refusé » **avant toute question** : l'écriture de droite à gauche n'est pas encore prise en charge, les caractères cités ; elle propose « Imprimer… » et « Fermer ». « Imprimer… » ouvre l'impression ; aucun PDF n'est écrit par l'export |
| 51.9 | Ouvrir `emoji.md`, Exporter en PDF | Refus : « ces caractères n'existent pas dans les polices du PDF » avec 🎉, 漢, 字 cités ; « Fermer » : rien n'est écrit |
| 51.10 | Modifier `essai.md` sans l'enregistrer, puis exporter en PDF | Le PDF contient la modification ; l'onglet reste « modifié » ; `essai.md` n'a pas changé sur le disque |
| 51.11 | En mode formaté, exporter `essai.md` en PDF | Même résultat qu'en 51.3 ; l'onglet n'est pas marqué « modifié » |
| 51.12 | Ouvrir `facture.pmd` (dossier de la recette 42), menu Exporter | « Exporter en PDF… » donne toujours le PDF fidèle de la 0.4.0 (même empreinte que `reference\facture.pdf`) ; « Imprimer… » est désactivé, avec son infobulle |
| 51.13 | Paramètres, langue English, redémarrer ; refaire 51.2 et 51.8 | Les questions et les refus sont en anglais, sans texte manquant. Remettre le français |
| 51.14 | Fermer Celvrite. `Get-FileHash *.md > apres.txt`, puis `Compare-Object (Get-Content avant.txt) (Get-Content apres.txt)` | Aucune différence : aucun export n'a modifié un document |

## Version 0.5.1, étape 3 : question et réglage des mises à jour

Cette recette se fait sur les installateurs de **l'essai à blanc** de `release.yml`
lancé sur `version/0.5.1` à `99d548f` (run 52717545345, artefact
`celvrite-installers-Windows`, fichier `Celvrite-windows-x64-setup.exe`).
L'application s'affiche encore **0.5.0** (la version change à l'étape 4).

À cette étape, aucune release ne contient encore de fichier `latest.json` : chaque
vérification **échoue donc en silence**, et c'est ce qu'on vérifie ici. Les bandeaux,
« Mettre à jour et redémarrer » et « Voir la version » se vérifieront à l'étape 4,
sur le dépôt d'essai.

Préparation :

1. Installer l'artefact par-dessus la version installée, puis fermer Celvrite.
2. Mettre de côté les réglages pour simuler un premier lancement :
   `Rename-Item "$env:LOCALAPPDATA\io.github.esyrisx.celvrite\EBWebView" EBWebView.sauve`
3. Journal, à relire après chaque cas :
   `Get-Content "$env:LOCALAPPDATA\io.github.esyrisx.celvrite\logs\celvrite.log" -Tail 15`

| # | Cas | Attendu |
|---|---|---|
| 52.1 | Lancer Celvrite | La fenêtre s'affiche, puis la question « Mises à jour de Celvrite » : le texte validé (« Celvrite peut chercher une nouvelle version à chaque lancement… sa signature est vérifiée. »), la phrase sur les paquets du système et le MSI, une liste « À chaque lancement » sur « Choisissez… » (rien de présélectionné), les boutons « Valider » et « Plus tard » |
| 52.2 | « Valider » sans rien choisir | Message : choisir une des trois réponses ou « Plus tard ». La question reste ouverte |
| 52.3 | « Plus tard ». Attendre 10 s, lire le journal | Rien ne s'affiche. Le journal contient `maj.question.sans-réponse` et **aucune** ligne « mise à jour : vérification » |
| 52.4 | Fermer et relancer Celvrite | La question revient |
| 52.5 | Choisir « Ne jamais vérifier », Valider. Attendre 10 s, lire le journal | Rien ne s'affiche ; aucune ligne « mise à jour : vérification » |
| 52.6 | Fermer et relancer | Plus de question. Paramètres : « Mises à jour au lancement » montre « Ne jamais vérifier » avec le même texte que la question |
| 52.7 | Dans les Paramètres, choisir « Me prévenir seulement ». Attendre 10 s, lire le journal | Une seule ligne « mise à jour : vérification (Notify, SelfUpdate) », puis « vérification impossible » : aucune release n'a encore de `latest.json`. **Aucun message, aucun bandeau** |
| 52.8 | Rechoisir « Mettre à jour automatiquement » dans les Paramètres (même lancement) | Aucune nouvelle ligne « vérification » : une seule par lancement |
| 52.9 | Fermer et relancer | Plus de question. Environ 5 s après l'affichage : une ligne « vérification (Auto, SelfUpdate) », puis « vérification impossible ». Rien d'affiché |
| 52.10 | Couper le réseau (Wi-Fi ou câble), relancer, ouvrir et enregistrer un document | Rien d'affiché, Celvrite marche normalement ; le journal dit « vérification impossible ». Rétablir le réseau |
| 52.11 | Paramètres, langue English, redémarrer. Paramètres, « Updates at startup » | Choix et texte en anglais (« Celvrite can look for a new version each time it starts… »), sans texte manquant. Remettre le français |
| 52.12 | Fermer Celvrite. Supprimer le dossier `EBWebView` créé par la recette, puis `Rename-Item "$env:LOCALAPPDATA\io.github.esyrisx.celvrite\EBWebView.sauve" EBWebView`. Relancer | Les réglages d'avant la recette sont revenus. Si aucun choix n'y était enregistré, la question est posée : répondre selon ta préférence |

## Version 0.5.1, étape 4 : essai des mises à jour (dépôt d'essai)

Essai du chapitre 5 de `docs/MISES-A-JOUR-ETUDE.md`, sur le dépôt
`EsyrisX/celvrite-essai-maj` (clé d'essai, adresse d'essai). Celvrite y est construit
au commit `2d1c189` (fichier `CELVRITE_COMMIT`). Rien n'est publié pour les vrais
utilisateurs.

**Attention.** La version d'essai remplace le Celvrite installé (même identifiant), et
elle ne peut recevoir des mises à jour **que** du dépôt d'essai. À la fin (53.13), on
réinstalle le vrai Celvrite. Garder sous la main un document de test sans importance.

Préparation (PowerShell, PC personnel) :

1. Mettre de côté les réglages :
   `Rename-Item "$env:LOCALAPPDATA\io.github.esyrisx.celvrite\EBWebView" EBWebView.sauve`
2. Cloner le dépôt d'essai et régler l'identité **dans le clone** :
   ```powershell
   git clone https://github.com/EsyrisX/celvrite-essai-maj $HOME\celvrite-essai-maj
   cd $HOME\celvrite-essai-maj
   git config user.name "EsyrisX"
   git config user.email "168106942+EsyrisX@users.noreply.github.com"
   ```
3. Journal, à relire après les cas qui le demandent :
   `Get-Content "$env:LOCALAPPDATA\io.github.esyrisx.celvrite\logs\celvrite.log" -Tail 20`

| # | Cas | Attendu |
|---|---|---|
| 53.1 | `git tag -a v0.5.1 -m "Essai 0.5.1"` puis `git push origin v0.5.1`. Attendre la fin du workflow « Essai des mises à jour » (environ 25 min) | Run vert. Un brouillon « Celvrite 0.5.1 (essai) » existe, avec `latest.json`, `SHA256SUMS.txt`, le `setup.exe`, l'AppImage, le `.deb`, le `.rpm` et l'archive macOS, sans aucun `.sig`. Publier ce brouillon à la main |
| 53.2 | Télécharger `Celvrite-windows-x64-setup.exe` de la release d'essai 0.5.1 et l'installer. Lancer Celvrite | La question des mises à jour s'affiche. Choisir « Mettre à jour automatiquement ». « À propos » : 0.5.1 |
| 53.3 | Fermer et relancer, attendre 10 s, lire le journal | « mise à jour : vérification (Auto, SelfUpdate) » puis « aucune version plus récente ». Rien d'affiché |
| 53.4 | Fermer Celvrite. Dans le clone : `git tag -a v0.5.2 -m "Essai 0.5.2"` puis `git push origin v0.5.2`. Attendre le run, publier le brouillon « Celvrite 0.5.2 (essai) ». **Télécharger et garder** son `Celvrite-windows-x64-setup.exe` (servira en 53.10) | Run vert, brouillon complet comme en 53.1, publié |
| 53.5 | Lancer Celvrite 0.5.1. Nouveau document, taper quelques mots **sans enregistrer**. Attendre le bandeau | Après quelques secondes : bandeau « Celvrite 0.5.2 est téléchargée et sa signature vérifiée. » avec « Mettre à jour et redémarrer » (le téléchargement et la vérification de signature se font en silence) |
| 53.6 | « Mettre à jour et redémarrer », puis **Annuler** à la question sur le document non enregistré | Rien n'est installé : Celvrite reste ouvert en 0.5.1, le document et son texte sont intacts |
| 53.7 | « Mettre à jour et redémarrer » encore, enregistrer le document (sur le Bureau, par exemple) | L'installateur s'affiche avec sa barre de progression, sans question, puis Celvrite redémarre. « À propos » : **0.5.2**. Le document enregistré est intact |
| 53.8 | Fermer et relancer Celvrite 0.5.2 | Rien d'affiché ; le journal dit « aucune version plus récente » |
| 53.9 | Réinstaller à la main le `setup.exe` de la release d'essai **0.5.1**. Lancer, Paramètres : « Me prévenir seulement ». Fermer, relancer | Bandeau « Celvrite 0.5.2 est disponible » avec « Voir la version » ; le journal ne montre **aucun** téléchargement. « Voir la version » ouvre dans le navigateur la page de la release d'essai 0.5.2 |
| 53.10 | Signature fausse. Sur GitHub, release d'essai 0.5.2 : supprimer le fichier `Celvrite-windows-x64-setup.exe`, puis y joindre à sa place celui de la release **0.5.1** (même nom). Dans Celvrite 0.5.1 : Paramètres, « Mettre à jour automatiquement ». Fermer, relancer, attendre 30 s | **Aucun bandeau** « téléchargée », rien d'installé. Le journal montre « mise à jour : téléchargement refusé (…) », pour une signature invalide |
| 53.11 | Remettre dans la release 0.5.2 le vrai fichier gardé en 53.4 (supprimer l'autre, joindre le bon). Fermer, relancer Celvrite | Le bandeau « téléchargée » revient |
| 53.12 | « Ignorer cette version ». Fermer, relancer | Plus de bandeau pour la 0.5.2 |
| 53.13 | Remise en état : désinstaller la version d'essai si besoin, réinstaller le vrai Celvrite depuis `https://github.com/EsyrisX/Celvrite/releases/latest`. Supprimer le dossier `EBWebView`, puis `Rename-Item "$env:LOCALAPPDATA\io.github.esyrisx.celvrite\EBWebView.sauve" EBWebView` | Le vrai Celvrite démarre avec tes réglages d'avant |

Les releases d'essai peuvent rester en place pour la suite : elles ne servent qu'aux
installations d'essai.

## Version 0.6.0, étape 2 : bouton « Copier » des blocs de code

Installateur : artefact `celvrite-installers-Windows` de l'essai à blanc de
`release.yml` sur `version/0.6.0` à `3db9c4e` (run 52952002179). L'application
s'affiche encore **0.5.1**.

Document d'essai `copier.md`, à créer avec ce contenu (une **tabulation** au début des
lignes 2 à 4 du premier bloc, des espaces ailleurs, une ligne vide dans le premier bloc) :

````markdown
# Copier

```python
def table(n):
	"""Doc."""
	for i in range(n):
		print(i, i * i)

class A:
    def f(self):
        return 1
```

```mermaid
flowchart LR
  A --> B
```

Texte ordinaire.
````

Pour coller : le Bloc-notes, ou `Get-Clipboard -Raw | Format-Hex` dans PowerShell pour
voir les tabulations (`09`) et les sauts de ligne.

| # | Cas | Attendu |
|---|---|---|
| 60.1 | Ouvrir `copier.md`, passer en mode formaté. Survoler le bloc Python | Un bouton « Copier » apparaît en haut à droite du bloc. Infobulle : « Copier le bloc de code (Ctrl+Maj+C) » |
| 60.2 | Cliquer sur « Copier », coller dans le Bloc-notes | Le bouton affiche « Copié » environ 1,5 s puis revient à « Copier ». Le texte collé est exactement le code : tabulations, espaces et ligne vide gardés, sans les accents graves ni `python` |
| 60.3 | Regarder l'onglet et le titre de la fenêtre | Le document n'est **pas** marqué modifié. Repasser en mode brut : le Markdown est inchangé (Ctrl+Z ne fait rien) |
| 60.4 | Modifier une lettre du texte ordinaire, puis copier le bloc Python | Le document reste marqué modifié (la copie ne le remet pas à zéro) |
| 60.5 | Placer le curseur dans le bloc Python, Ctrl+Maj+C, coller | Même texte qu'en 60.2. Aucun inspecteur ni autre fenêtre ne s'ouvre |
| 60.6 | Curseur dans le texte ordinaire, Ctrl+Maj+C | Message : « Copier le bloc de code : placez le curseur dans un bloc de code, en mode formaté. » Rien n'est copié |
| 60.7 | Sélectionner le diagramme (clic dessus), « Copier » ou Ctrl+Maj+C, coller | La source du diagramme (`flowchart LR` et `A --> B`), sans `mermaid` ni accents graves |
| 60.8 | Tab jusqu'au bouton « Copier », puis Entrée | Le bouton prend le focus (contour visible) ; Entrée copie comme un clic |
| 60.9 | Ctrl+C sur une sélection ordinaire, en mode formaté et en mode brut | Copie ordinaire, inchangée |
| 60.10 | Exporter `copier.md` en HTML. Ouvrir le fichier dans Edge, survoler le bloc Python, cliquer sur « Copier », coller | Bouton « Copier » sur le bloc ; « Copié » puis retour ; texte collé identique à 60.2 |
| 60.11 | Même fichier HTML dans Firefox | Même résultat qu'en 60.10 |
| 60.12 | Dans Edge, aperçu avant impression du fichier HTML (Ctrl+P) | Aucun bouton « Copier » sur la page imprimée |
| 60.13 | Dans Edge, désactiver JavaScript pour les fichiers locaux (`edge://settings/content/javascript`, ou Firefox : `about:config`, `javascript.enabled` à `false`), recharger | Page complète, sans bouton. Rétablir JavaScript |
| 60.14 | Paramètres, English, redémarrer ; refaire 60.1 et 60.10 | « Copy », « Copied », infobulle « Copy code block (Ctrl+Shift+C) », sans texte manquant. Remettre le français |
| 60.15 | « Imprimer… » de `copier.md` | Aucun bouton « Copier » dans l'aperçu ni dans le PDF |

## Rechargement de la page (R1) : à refaire à chaque phase

| # | Cas | Attendu |
|---|---|---|
| R.1 | Modifier un document sans l'enregistrer, en mode brut : F5, Ctrl+R, Ctrl+Maj+R, Ctrl+F5 | Rien ne se passe ; le texte et le « ● » sont toujours là |
| R.2 | Même chose en mode formaté, puis avec plusieurs onglets modifiés | Idem : aucun onglet perdu |
| R.3 | Ctrl+K (dialogue de lien ouvert), puis F5 et Ctrl+R | Rien ne se passe ; le dialogue reste ouvert |
| R.4 | Clic droit sur la barre d'outils et sur la barre d'onglets | Pas de menu « Actualiser » (pas de menu du tout hors du texte) |
| R.5 | Clic droit dans le texte, puis Ctrl+C, Ctrl+V, Ctrl+Z, Ctrl+A | Le menu d'édition (couper, copier, coller) reste disponible ; les raccourcis d'édition fonctionnent |
| R.6 | Ctrl+F et Ctrl+P | Ni barre de recherche du navigateur, ni impression du navigateur (la recherche de MarkLite arrive en 4.9) |

## Résultat

- Version testée (commit) : ______
- Windows (version) : ______
- Date : ______
- Cas KO : ______
