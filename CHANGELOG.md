# Journal des modifications

Toutes les modifications notables de Celvrite (anciennement Velin) sont consignées
ici.

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Les
numéros de version `v0.x.x` sont réservés aux vraies publications. La première,
**0.1.0**, résume ce qu'un utilisateur voit ; le détail, phase par phase, suit sous
« Historique du développement ». Les versions suivantes ont chacune leur entrée, la
plus récente en premier, marquée « non publiée » tant que la version n'est pas sortie.
Chaque entrée est déduite de l'historique Git réel.

## [0.6.0] - non publiée

En préparation : PDF exporté au rendu d'« Imprimer… » (étude livrée,
`docs/PDF-RENDU-ETUDE.md`) et bouton « Copier » sur les blocs de code.

### Ajouté

- **Bouton « Copier » sur les blocs de code**, en mode formaté : visible au survol du
  bloc et quand le curseur s'y trouve, atteignable au clavier ; **Ctrl+Maj+C** copie le
  bloc où se trouve le curseur. Il copie le code exact (indentation, tabulations,
  lignes vides), sans les accents graves ni le langage ; pour un diagramme Mermaid, sa
  source. « Copié » s'affiche sur le bouton et est annoncé aux lecteurs d'écran.
  Copier ne modifie jamais le document ni son état « modifié ». Si le presse-papiers
  n'est pas accessible, un message le dit, et rien d'autre ne se passe.
- **Export HTML** : un bouton « Copier » sur chaque bloc de code, ajouté par un petit
  script intégré au fichier, le seul que la page autorise (par son empreinte, dans sa
  politique de sécurité). Sans JavaScript, la page est complète et sans boutons ; les
  boutons ne sont pas imprimés.

### Développement

- Aucune permission Tauri ajoutée, aucune dépendance : le presse-papiers est écrit par
  l'API du navigateur (`navigator.clipboard.writeText`), au clic.

## [0.5.1] - 2026-12-31

Mises à jour au lancement, avec l'accord de l'utilisateur. La mise à jour automatique
fonctionne à partir de la 0.5.1 : une 0.5.0 (ou plus ancienne) installée ne cherche pas
de nouvelle version et se met à jour à la main une dernière fois, en installant la
0.5.1 par-dessus.

### Ajouté

- Au premier lancement, Celvrite demande s'il doit chercher une nouvelle version :
  « Mettre à jour automatiquement », « Me prévenir seulement » ou « Ne jamais
  vérifier ». Rien n'est envoyé avant la réponse ; sans réponse, la question revient
  au lancement suivant. Le choix se change dans les Paramètres (« Mises à jour au
  lancement »).
- Bandeau « Celvrite X.Y.Z est disponible », avec « Voir la version » (page de la
  version dans le navigateur) et « Ignorer cette version ». Installé par un paquet
  `.deb` ou `.rpm`, ou par le MSI, Celvrite prévient seulement et dit pourquoi.
- En mise à jour automatique : la nouvelle version est téléchargée, sa signature
  vérifiée, puis « Mettre à jour et redémarrer » l'installe, après les questions
  habituelles sur les documents non enregistrés (« Annuler » arrête la mise à jour).
  En cas d'échec, Celvrite le dit et continue.
- README : section Privacy réécrite (ce qui est envoyé, et à qui) ; mises à jour
  selon le format installé.

### Développement

- Cœur des mises à jour, sans rien de visible : module officiel de Tauri
  (`tauri-plugin-updater` 2.14.1), utilisé par Rust seulement, sans permission pour
  l'interface. Une seule vérification par lancement, et seulement quand l'interface
  la demande avec le choix de l'utilisateur ; erreurs en journal seulement. En mise à
  jour automatique, l'installateur téléchargé n'est gardé que si sa signature est
  valide et liée à la version annoncée. Les paquets `.deb`, `.rpm` (et le paquet AUR
  fait à partir du `.deb`), le MSI et un binaire non empaqueté préviennent seulement ;
  l'installateur `setup.exe` (et winget), l'AppImage et macOS peuvent se mettre à jour.
- Clé publique d'EsyrisX dans la configuration (la clé d'essai de l'étape 2 est
  retirée) ; les fichiers de la publication sont signés pour les mises à jour.
- Publication : `latest.json` est écrit et vérifié (chaque signature, sa version, son
  adresse) avant le brouillon ; il est joint avec l'archive de mise à jour de macOS
  (`Celvrite-macos-universal.app.tar.gz`), tous deux dans `SHA256SUMS.txt`. Un essai à
  blanc du workflow construit sans clé ni signature.
- Installé par le MSI, Celvrite est bien prévenu d'une nouvelle version (sans cela,
  la vérification aurait échoué en silence).
- Construction locale : `pnpm tauri build --config src-tauri/tauri.unsigned.json`
  (sans signatures).
- Essai de bout en bout sur un dépôt d'essai, avec une clé d'essai : mise à jour
  automatique de 0.5.1 à 0.5.2 sous Windows, « Annuler » sans installation, « Me
  prévenir seulement » sans téléchargement, signature fausse refusée, « Ignorer cette
  version ».
- Binaire Linux : environ 1,9 Mo de plus (TLS) ; glibc demandée inchangée (2.34).

## [0.5.0] - 2026-12-29

Export PDF sur Windows, Linux et macOS, sans fenêtre d'impression.

### Ajouté

- **Nouvel export PDF**, sur Windows, Linux et macOS (il ne fonctionnait jusqu'ici
  que sous Windows) : « Exporter en PDF… » écrit le fichier directement, sans fenêtre
  d'impression. Pages A4 ou Letter (réglage « Page du PDF » dans les Paramètres, A4
  par défaut), marges de 25 mm, numéros de page « n / N » en bas. Le PDF a des
  signets (les titres), des liens qui fonctionnent (adresses web, liens vers un titre,
  appels de note) et un texte qu'on peut sélectionner et rechercher. Tableaux
  quadrillés (un trait simple autour de chaque cellule), en-tête sur fond gris clair
  et une ligne sur deux légèrement grisée ;
  blocs de code sur fond gris clair ; citations avec un filet à gauche (couleurs
  sobres, lisibles imprimées en noir et blanc).
- Avant l'écriture, la liste de ce que le PDF ne peut pas garder est montrée (la même
  que pour l'export PMD) ; « Annuler » n'écrit rien.
- **Refus clairs**, avant toute question, sans rien écrire : caractères absents des
  polices (les premiers sont cités, par exemple un émoji ou un caractère chinois) ;
  écriture de droite à gauche (hébreu, arabe), pas encore prise en charge. Sous
  Windows, le message propose « Imprimer… ».
- **Grec et cyrillique** dans les polices intégrées, pour le nouveau PDF et pour
  l'export PMD : l'export PMD ne refuse plus un document qui en contient.

### Modifié

- L'ancien export PDF, qui passait par la fenêtre d'impression, devient
  **« Imprimer… »**, sous Windows seulement : il garde les couleurs du code, les
  formules et les diagrammes. Sous Linux et macOS, où il ne fonctionnait pas, il
  disparaît des menus. Le PDF d'un fichier PMD ouvert ne change pas (rendu fidèle).
- **Notes de bas de page** (nouveau PDF et export PMD) : elles ne restent plus en
  texte brut (`[^1]`) ; l'appel devient `[1]`, lié à sa note, et les notes sont
  écrites en fin de document.
- **Noms des fichiers de la release** stables, sans numéro de version
  (`Celvrite-windows-x64-setup.exe`, `Celvrite-windows-x64-en-US.msi`,
  `Celvrite-windows-x64-fr-FR.msi`, `Celvrite-linux-amd64.deb`,
  `Celvrite-linux-x86_64.rpm`, `Celvrite-linux-amd64.AppImage`,
  `Celvrite-macos-universal.dmg`) : un lien de téléchargement vise toujours la dernière
  version. La version se lit dans « À propos de Celvrite » (en bas des Paramètres) et
  sur la page de la release. Les versions déjà publiées gardent leurs noms.
- Les fichiers PMD exportés sont plus lourds, à cause des polices étendues : environ
  170 Ko par face utilisée, environ 340 Ko pour un document court avec un titre.
- Export PMD : même style des tableaux (quadrillage, en-tête grisé), des blocs de code et
  des citations que le nouveau PDF ; le texte du document ne change pas.

### Corrigé

- Export PMD : une image SVG qui contient du texte, un dégradé, un motif ou un effet
  était gardée sans rien dire ; le fichier s'ouvrait, mais l'outil de référence ne
  pouvait pas en faire un PDF. Elle est maintenant remplacée par son texte alternatif,
  et la perte est annoncée avant l'export (de même dans le nouveau PDF).

### Limites connues

- Dans le nouveau PDF, les couleurs du code disparaissent, et les formules et les
  diagrammes restent en texte source. Sous Windows, « Imprimer… » les garde, et la
  question des pertes le rappelle. Montrer les diagrammes Mermaid et les formules
  KaTeX dans le PDF est l'objectif principal de la 0.6.0 ; la coloration du code y sera
  étudiée.
- Émojis, écritures chinoise, japonaise et coréenne, et écriture de droite à gauche :
  refusés par le nouveau PDF et par l'export PMD.

### Développement

- Le nouveau PDF passe par le document PMD, produit en mémoire et jamais écrit, puis
  par la mise en page de `pmd-layout` (même code que `pmd pdf`) : PDF identique octet
  pour octet à celui de l'outil pour chaque fichier de test, en A4 et en Letter. La
  mise en page est vérifiée avant la question des pertes, puis refaite à l'écriture.
- Version 0.5.0 dans `package.json`, `Cargo.toml` et `tauri.conf.json`.

## [0.4.2] - 2026-12-28

Version de maintenance de la 0.4.1 : rien ne change dans l'application.

### Modifié

- Paquets Linux (`.deb`, `.rpm`, AppImage) construits sur Ubuntu 22.04 dans un
  conteneur, GitHub retirant ses machines Ubuntu 22.04 en 2027. Configuration requise
  inchangée : glibc 2.34 ou plus pour le `.deb` et le `.rpm`, 2.35 ou plus pour
  l'AppImage.

### Développement

- Intégration continue : toutes les actions GitHub de `ci.yml` sont épinglées par
  l'empreinte de leur commit, comme celles de la publication ; `pnpm check` refuse une
  action qui ne l'est pas.
- Exemples des tests : chemins avec un nom d'utilisateur neutre (`user`).
- Textes de la question des pertes d'un fichier PMD écrits une seule fois (aucun
  changement visible).

## [0.4.1] - 2026-12-28

Version de maintenance de la 0.4.0.

### Corrigé

- « Enregistrer sous » d'un fichier PMD en Markdown : la question avant l'écriture
  annonçait les directives, les champs de formulaire et les attributs
  (`{#id .classe clé=valeur}`) comme perdus. Ils restent dans le fichier `.md`,
  gardés comme texte, sans effet. La question donne maintenant deux listes : ce qui
  est perdu (images intégrées, style, polices, valeurs du formulaire, commentaires,
  signature) et ce qui est gardé comme texte.

### Documentation

- README : les installateurs associent aussi les fichiers `.pmd` à Celvrite (Windows) ;
  captures de l'aperçu et du mode brut d'un fichier PMD.

## [0.4.0] - 2026-12-28

Ouvrir, voir, modifier, enregistrer et exporter les fichiers **PMD** (Portable
Markdown 0.1, format encore **en brouillon**). Celvrite lit, vérifie et met en page ces
fichiers avec l'implémentation de référence (`pmd-rs`, commit `d2d8b89`).

### Ajouté

- Ouverture des fichiers **PMD** (`.pmd`) : dialogue d'ouverture (filtre « Portable
  Markdown »), glisser-déposer, fichiers récents, double-clic sur un `.pmd` (le
  fichier est associé à Celvrite par les installateurs), argument de lancement.
- **Aperçu** fidèle, page par page, tel que l'imprimerait l'outil de référence
  `pmd` ; les pages se chargent au défilement et suivent le zoom. Les liens et les
  champs de l'aperçu ne sont pas cliquables.
- `Ctrl+E` (ou le bouton de mode) passe de l'aperçu au **corps en Markdown**, qui se
  **modifie** en mode brut. Un fichier avec des commentaires ou une signature reste
  en lecture seule.
- **Enregistrer** (`Ctrl+S`) : seul le corps change ; métadonnées, style, polices,
  images et formulaire sont gardés à l'octet près, et la mise en page enregistrée
  dans le fichier est refaite s'il en a une. Le fichier est entièrement vérifié avant
  l'écriture ; s'il ne serait pas valide, **rien n'est écrit** : un message donne la
  ligne du corps et comment corriger (HTML, lien relatif, ligne `%PMD:`...), et
  propose d'enregistrer le corps en Markdown. Enregistrer sans rien modifier redonne
  exactement le même fichier.
- L'aperçu montre les modifications pas encore enregistrées (ou leurs erreurs).
- **Enregistrer sous** : en PMD (copie avec le corps modifié) ou en Markdown (le corps
  seul ; ce qui sera perdu, images intégrées, polices, style, formulaire,
  commentaires..., est annoncé avant l'écriture). Seuls les noms en `.md` ou
  `.markdown` donnent du Markdown ; tout autre nom reste un PMD, `.pmd` ajouté
  (« rapport.v2 » devient « rapport.v2.pmd »).
- **Exporter en PDF** un PMD ouvert donne son PDF fidèle, identique à celui de l'outil
  de référence (`pmd pdf`), avec le corps tel qu'il est dans l'éditeur, enregistré ou
  non. Même vérification que l'enregistrement : un corps qui ne serait pas valide est
  refusé avec le même message, sans rien écrire. Possible aussi pour un fichier en
  lecture seule (commentaires, signature). Le document, son état « modifié » et les
  fichiers récents ne changent pas. Les commentaires deviennent des notes du PDF,
  comme avec `pmd pdf` ; la signature n'apparaît pas.
- **Exporter en HTML** un PMD ouvert exporte son corps ; ce qui ne passe pas est
  annoncé avant l'écriture (images intégrées, directives et champs, attributs,
  style, polices, formulaire, commentaires, signature). Le titre de la page est celui
  du fichier PMD.
- Sauvegarde automatique des fichiers PMD, avec la même vérification : un refus
  l'arrête jusqu'à la modification suivante et la barre d'état le dit, sans fenêtre.
- Récupération après un plantage : un PMD se rouvre avec le corps récupéré si son
  fichier n'a pas changé ; sinon le corps est proposé comme document Markdown sans
  titre.
- Fichier modifié par un autre programme pendant qu'on le modifie : « Garder ma
  version » enregistre le corps de Celvrite avec les métadonnées et le reste de la
  version actuelle du fichier.
- Badge « PMD » dans l'onglet, les fichiers récents et la barre d'état. Un fichier
  qui contient des erreurs s'ouvre avec un bandeau qui les liste (avec leur ligne) ;
  un fichier commenté ou signé indique qu'il ne sera pas modifiable.
- Refus clairs : fichier `.pmd` qui n'est pas du Portable Markdown, autre version du
  format, enveloppe illisible, texte non UTF-8.
- Ouvrir, regarder, changer de vue, zoomer et fermer ne modifient **aucun octet** du
  fichier. Insérer une image, exporter en PMD et le mode formaté sont désactivés pour
  un PMD, avec une infobulle qui dit pourquoi, en français et en anglais.
- Rechercher et Remplacer depuis l'aperçu d'un PMD passent d'abord au corps, pour
  que les correspondances soient visibles.

### Modifié

- Un enregistrement ou un export dont le nom reçoit une extension après le dialogue
  (« notes » devient « notes.md ») ne remplace plus jamais un fichier existant de ce
  nom : il est refusé avec un message, rien n'est écrit (le dialogue n'avait demandé
  confirmation que pour le nom tapé).
- En aperçu d'un PMD, la barre de mise en forme est désactivée (elle aurait modifié le
  corps caché) ; l'infobulle dit de passer en mode brut (`Ctrl+E`).

### Développement

- Lecture, vérification et mise en page des fichiers PMD par l'implémentation de
  référence : `pmd-parser` et `pmd-layout` (`pmd-rs`, licence MIT), dépendances git
  épinglées au commit `d2d8b89`, celui de l'outil `pmd` de la CI. Le binaire grossit
  d'environ 1,5 Mo. `THIRD-PARTY-NOTICES.md` cite aussi les données de `pmd-parser`
  (noms de caractères du HTML Standard, CC BY 4.0 ; table Unicode, Unicode License v3).
- `src-tauri/src/pmd_file.rs` : découpe d'un fichier PMD en tête, corps et queue,
  vérification avant l'écriture, réenregistrement de la section `layout`, aperçu des
  pages en SVG identique à `pmd svg`.
- Fichiers de référence `tests/fixtures/pmd-edit/` (exemples de la spécification,
  fichiers de `pmd compile` et `pmd record`, pièges, SVG piégés) ; aperçu comparé à
  `pmd svg` dans la CI ; construction avec `--locked`.
- Commandes `pmd_preview` et `pmd_page` : mise en page calculée une fois par version
  du corps, mémorisée côté Rust, pages envoyées une par une. Les SVG imbriqués des
  pages sont réécrits par une liste blanche (`roxmltree`, licence MIT ou Apache-2.0)
  avant tout envoi à l'interface (défense en profondeur, `pmd_svg.rs`).
- Aperçu chargé à la demande au premier `.pmd` ouvert (3 Ko à part) ; « Enregistrer
  sous » et les refus d'un PMD aussi (1 Ko).
- Paquets Linux : la mise en page PMD demandait `hypotf@GLIBC_2.35` (glibc 2.35) ;
  une version de `hypotf` en Rust pur, identique bit pour bit, garde les `.deb` et
  `.rpm` compatibles avec glibc 2.34 (trouvé par l'essai à blanc de la publication,
  aucune version publiée touchée).
- CI : les fichiers écrits par l'enregistrement d'un PMD passent `pmd check` et
  `pmd pdf` ; le PDF exporté est comparé octet par octet à celui de `pmd pdf`.
- Démarrage : seul le dictionnaire de la langue de l'interface est chargé (l'autre à
  la demande, pour le panneau de paramètres) ; s'il ne se charge pas, l'interface
  passe en anglais et le journal le note. Paquet initial : 450 Ko avant, environ
  406 Ko après ; `scripts/check-bundle.mjs` vérifie qu'aucun dictionnaire n'y est.
- Binaire : environ 270 Ko de plus pour le PDF fidèle (`pmd-layout`).
- `homepage` retiré de `src-tauri/Cargo.toml` (les installateurs prennent l'adresse
  de `tauri.conf.json`).

## [0.3.0] - 2026-12-24

Export vers le format **PMD** (Portable Markdown, <https://portablemarkdown.com>),
format existant encore **en brouillon** : Celvrite suit la spécification au commit
`aad68c6` (PMD 0.1) et vérifie ses fichiers avec l'outil de référence `pmd` au commit
`d2d8b89`.

### Ajouté

- Menu « Exporter » : **« Exporter en PMD 0.1 (brouillon)… »**. Un seul fichier `.pmd`
  (texte UTF-8) qui contient le document, ses images locales (PNG, JPEG, SVG) et les
  polices utilisées (sous-ensembles de Noto Serif et Noto Sans Mono, licence OFL 1.1),
  avec une page A4. Le titre vient du premier titre de niveau 1 (ou du front matter :
  `title`, `author`, `date`, `keywords`). L'export ne modifie jamais le document.
- Comme pour les autres exports, ce qui ne passe pas dans le format est **annoncé
  avant l'écriture** : formules et diagrammes gardés comme texte source, coloration du
  code, notes de bas de page en texte simple, images distantes, GIF, WebP, BMP, ICO,
  AVIF ou SVG sans dimensions, HTML brut, liens relatifs, liens dangereux, liens vers
  une ancre absente, liens wiki, métadonnées en tête non reprises.
- **Refus clair, sans rien écrire**, quand le fichier serait illisible ou invalide :
  caractères absents des polices intégrées (par exemple grec, cyrillique, émojis ; les
  cinq premiers sont cités avec leur code `U+XXXX`), ou plus de 32 niveaux de
  citations ou de listes imbriqués (limite du format).
- Identifiants des titres écrits en ASCII dans le fichier PMD (accents retirés,
  `œ` devient `oe`...), seule forme acceptée par l'outil de référence ; les liens
  internes du document (`#ancre`) sont réécrits vers ces identifiants.
- Taille : les polices sont intégrées, environ 75 Ko par face utilisée (romain, gras,
  italique, gras italique, chasse fixe) ; un document court avec un titre donne un
  fichier d'environ 150 Ko.
- Pendant la préparation de l'export, un message d'attente ; un seul export à la fois.

### Modifié

- Question avant un export HTML ou PDF : « Liens relatifs : sans destination dans le
  fichier exporté » (au lieu de « … dans un PDF »).

### Développement

- Polices préparées une fois par `scripts/subset-pmd-fonts.mjs` (jeu de caractères
  `src/export/fonts/charset.txt`), vérifiées par leurs empreintes.
- Fichiers PMD de référence (`tests/fixtures/pmd/`), validés par `pmd check` et
  `pmd pdf` dans un job de la CI.
- Publication : `release.yml` refuse une étiquette simple ou posée sous une autre
  identité qu'EsyrisX (`scripts/check-tag-identity.mjs`), sans afficher l'identité
  trouvée dans les journaux publics, et donne les commandes pour la recréer.
- Commandes de réparation d'une étiquette (`release.yml`) écrites une par ligne,
  valables dans Windows PowerShell 5.1.

## [0.2.0] - 2026-12-23

**Velin s'appelle désormais Celvrite** (décision d'EsyrisX du 23/12/2026 : le nom
Velin est déjà utilisé par un autre éditeur Markdown). L'application fonctionne de la
même façon. La 0.1.2 (version de documentation) n'a jamais été publiée : son contenu
fait partie de la 0.2.0.

### Modifié

- Nouveau nom partout : fenêtre, « À propos de Celvrite », installateurs
  (`Celvrite_0.2.0_…`), paquets Linux `celvrite`, programme, dépôt
  <https://github.com/EsyrisX/Celvrite> (les anciennes adresses redirigent),
  identifiant `io.github.esyrisx.celvrite`, association des fichiers
  `Celvrite.Markdown`, journal `celvrite.log`.
- Celvrite s'installe comme une nouvelle application, à côté de Velin (son
  installateur ne remplace pas Velin). Au premier lancement, les fichiers récents et
  les copies de récupération de Velin sont recopiés, jamais effacés ; ceux de
  MarkLite si Velin n'a jamais été installé. Cette reprise n'a lieu qu'une fois.
  Velin peut ensuite être désinstallé (paquet `velin`).
- **Les réglages (thème, police, taille, zoom, mode par défaut, sauvegarde
  automatique, langue) repartent des valeurs par défaut, une fois** : ils sont gardés
  par la WebView dans un dossier propre à l'identifiant, qui a changé.
- Nouveau logo et nouvelles icônes de Celvrite : fenêtre, barre des tâches,
  installateurs, « À propos » (logo du thème clair ou sombre), README ; favicon de
  l'interface. Captures d'écran du README refaites.
- Mise à jour depuis Velin expliquée dans les notes et le README : fermer Velin,
  installer Celvrite et le lancer une fois, puis désinstaller Velin (une copie de
  récupération écrite par Velin encore ouvert serait sinon reprise).

### Documentation (reprise de la 0.1.2)

- README : politique de signature (« Code signing policy ») : signature prévue par
  SignPath Foundation, installateurs pas encore signés, rôles de l'équipe, approbation
  manuelle de chaque signature, binaires construits uniquement par la publication
  automatique du dépôt ; aussi dans les notes de chaque version.
- README : déclaration de confidentialité (« Privacy ») : Celvrite ne se connecte à
  aucun système en réseau ; seule exception, l'installateur Windows télécharge le
  runtime WebView2 chez Microsoft s'il manque.
- README : désinstallation sur chaque système et dossiers de données à supprimer pour
  tout effacer (« Uninstalling »), y compris ceux de Velin et de MarkLite ; le
  paragraphe « aucune version publiée » de l'installation est remplacé.
- Notes de version : section « Code signing policy » qui renvoie à celle du README.

### Développement

- La publication est refusée tant qu'une image d'identité ou une icône contient
  encore l'ancien nom.
- Les scripts de publication fonctionnent aussi lancés sous Windows (ils ne s'y
  exécutaient pas, sans erreur ; aucune publication touchée : `release.yml` les lance
  sous Linux).
- Notes de version : une version peut remplacer la section générique de mise à jour
  par la sienne (« Upgrading from Velin » pour la 0.2.0).

## [0.1.1] - 2026-12-23

Version de maintenance de la 0.1.0 : aucun changement dans l'application elle-même
(<https://github.com/EsyrisX/Velin/releases/tag/v0.1.1>).

### Modifié

- Paquets Linux construits sur Ubuntu 22.04 : le `.deb` et le `.rpm` fonctionnent avec
  glibc 2.34 ou plus, l'AppImage avec glibc 2.35 ou plus (par exemple Ubuntu 22.04,
  Debian 12 et plus récentes). Ceux de la 0.1.0, construits sur la dernière Ubuntu,
  demandaient une distribution très récente, alors que les notes annonçaient « toute
  distribution ». La publication échoue désormais si un paquet demande une glibc plus
  récente qu'annoncé.

### Documentation

- README et notes de version : configuration Linux minimale indiquée (glibc et
  WebKitGTK 4.1 selon le paquet).
- README : logo adapté au thème du visiteur (`logo-dark.svg` en thème sombre,
  `logo.svg` en thème clair) ; le mot « Velin » était invisible sur l'un des deux.
- Notes de version valables pour chaque version : section « What's new » propre à la
  version, instructions de mise à jour depuis une version précédente.
- `CONTRIBUTING.md` : les pull requests visent la branche de la prochaine version
  (`version/<X.Y.Z>`) ; `main` est toujours la dernière version publiée.

## [0.1.0] - 2026-12-23

Première publication de Velin (anciennement « MarkLite » pendant son développement) :
<https://github.com/EsyrisX/Velin/releases/tag/v0.1.0>.

### Installation

- Windows : installateur `.exe` (recommandé, en français ou en anglais selon Windows)
  et deux installateurs MSI (anglais, français). Linux : `.deb`, `.rpm`, AppImage.
  macOS : `.dmg` pour Intel et Apple Silicon, **non testé à la main**.
- Installateurs **non signés** : avertissement SmartScreen sous Windows (« Informations
  complémentaires », puis « Exécuter quand même »), Gatekeeper sous macOS. Fichier
  `SHA256SUMS.txt` joint pour vérifier les téléchargements.
- Ouverture des fichiers `.md` et `.markdown` par double clic (association faite par
  l'installateur, sauf si un autre programme a déjà été choisi) ; une seule fenêtre de
  Velin, les fichiers suivants s'ouvrent dans des onglets.

### Édition

- Deux modes, Ctrl+E pour passer de l'un à l'autre : brut (le Markdown) et formaté (le
  document rendu). Passer d'un mode à l'autre sans rien modifier ne change aucun octet
  du fichier ; le fichier enregistré est toujours du Markdown standard (CommonMark +
  GFM).
- Barre d'outils de mise en forme dans les deux modes : titres, gras, italique,
  barré, code, listes, listes de tâches, citations, blocs de code, liens, images,
  tableaux, formules, diagrammes.
- Mode formaté : coloration des blocs de code, formules KaTeX, diagrammes Mermaid,
  tableaux (alignement, Tab, raccourcis), images locales (les images distantes ne
  sont jamais chargées).
- Glisser-déposer : une image est insérée, un fichier Markdown s'ouvre dans un onglet.
- Onglets, fichiers récents, rechercher et remplacer (dans les deux modes), barre
  d'état (mots, caractères, position), mode concentration, zoom.

### Apparence et réglages

- Thèmes clair et sombre (ou celui du système), police et taille du texte, mode par
  défaut, sauvegarde automatique facultative.
- Interface en français ou en anglais (« Comme le système » par défaut).
- « À propos de Velin » : version, licence MIT, adresse du dépôt, licences des
  composants tiers (`THIRD-PARTY-NOTICES.md`, installé avec Velin).

### Export

- Page HTML autonome, en un seul fichier (formules, diagrammes, images locales), et
  PDF par la boîte d'impression.

### Sécurité des données

- Enregistrement atomique : un fichier n'est jamais laissé à moitié écrit.
- Récupération après un plantage, détection des modifications faites par un autre
  programme, refus de fermer quand un document n'a pas pu être enregistré, refus
  d'ouvrir un fichier qui n'est pas en UTF-8 plutôt que de le corrompre.

### Depuis MarkLite

- Au premier lancement, les fichiers récents et les copies de récupération de MarkLite
  sont repris (jamais effacés). Les réglages repartent des valeurs par défaut.
  MarkLite peut ensuite être désinstallé.

## Historique du développement

Détail des changements par phase, avant la 0.1.0.

### Phase 7 (en cours)

#### Ajouté

- « À propos de Velin » dans les paramètres : logo (suivant le thème), version, licence,
  adresse du dépôt.
- Symbole et nom de Velin au début de la barre d'outils.
- Interface en anglais : réglage « Langue » dans les paramètres (« Comme le système »
  par défaut, Français, English), appliqué au prochain démarrage. « Comme le système »
  donne le français si le système est en français, l'anglais sinon. Dates et nombres
  affichés selon la langue.
- Installateur Windows (`.exe`) en français ou en anglais selon la langue de Windows ;
  installateur MSI disponible dans les deux langues (un fichier par langue).
- « À propos de Velin » indique où trouver les licences des composants tiers :
  fichier `THIRD-PARTY-NOTICES.md`, désormais installé avec Velin.
- Documentation en anglais : README complet (captures, installation, avertissement
  SmartScreen, raccourcis, limites), `CONTRIBUTING.md`, document de démonstration
  `docs/demo.md`.
- Le nom et le logo de Velin sont réservés (`assets/brand/TRADEMARKS.md`) ; le code
  reste sous licence MIT.
- Démarrage allégé : le code chargé au lancement passe de 654 à 431 Ko. Les
  paramètres, la recherche, les dialogues d'insertion et l'export sont chargés à leur
  première utilisation (une dizaine de millisecondes la première fois) ; rien d'autre
  ne change. Si l'un d'eux ne peut pas être chargé, un message le dit et Velin reste
  utilisable.

#### Modifié

- Le dépôt s'appelle désormais `EsyrisX/Velin` : nouvelle adresse dans « À propos
  de Velin » (<https://github.com/EsyrisX/Velin>) ; l'ancienne redirige.
- Nouvelles couleurs : thème clair blanc et gris, accent bleu électrique ; thème sombre
  bleu nuit, accent vert menthe (contrastes vérifiés). Les diagrammes suivent ces
  couleurs à l'écran ; le HTML exporté reste neutre.
- Nouvelles icônes (fenêtre, barre des tâches, installateurs, macOS, Linux).
- Le panneau des paramètres défile quand il est plus haut que la fenêtre (ses boutons
  restent visibles).
- Le HTML exporté indique la langue des seuls textes ajoutés par Velin (notes,
  images absentes) ; la langue du document lui-même n'est pas annoncée (elle est
  inconnue).
- Titre de la fenêtre au tout début du démarrage : « Velin » (neutre), remplacé
  aussitôt par le titre habituel.

- L'application s'appelle désormais **Velin** (anciennement « MarkLite ») : nom de la
  fenêtre, des installateurs et du programme (`velin`), identifiant
  `io.github.esyrisx.velin`, association des fichiers `Velin.Markdown`, journal
  `velin.log`.
- Au premier lancement de Velin, les fichiers récents et les copies de récupération de
  MarkLite sont recopiés (jamais effacés) depuis l'ancien dossier, si Velin n'en a pas
  encore. Cette reprise n'a lieu qu'une fois : une copie ignorée ou déjà récupérée n'est
  plus jamais proposée (corrigé après la revue : elle revenait à chaque démarrage).
- **Les réglages (thème, police, taille, zoom, mode par défaut, sauvegarde
  automatique) repartent des valeurs par défaut, une fois** : ils sont gardés par la
  WebView dans un dossier propre à l'identifiant de l'application, qui a changé.
  Aucune version n'avait été publiée ; il suffit de les refaire dans les paramètres.

#### Corrigé

- Un plantage de Velin écrit maintenant son message dans le journal (`velin.log`) :
  sous Windows, il était perdu.
- Les installateurs Windows affichaient « github » comme éditeur (Paramètres >
  Applications) : ils affichent « EsyrisX ».

### Phase 6 (en cours)

#### Ajouté

- Les fichiers `.md` et `.markdown` peuvent être associés à Velin par
  l'installateur : un double-clic les ouvre (Windows et Linux ; macOS non vérifié).
  Si un autre programme est déjà choisi par l'utilisateur, il le reste.
- Ligne de commande : `marklite notes.md autre.md` ouvre chaque fichier dans un onglet ;
  un fichier introuvable ou illisible est signalé et les autres s'ouvrent.
- Instance unique : ouvrir un fichier alors que Velin est déjà lancé l'ouvre dans
  un onglet de la fenêtre existante, qui passe au premier plan. Pendant la question
  « Enregistrer les modifications ? », le fichier attend la réponse.
- Avant d'ouvrir un fichier de plus de 20 Mo, Velin demande confirmation (ouverture
  lente et gourmande en mémoire), quel que soit le moyen d'ouverture.
- Fichier modifié par un autre programme : s'il n'a pas de modification dans Velin,
  il est rechargé automatiquement (avec un message) ; sinon, Velin demande
  « Garder ma version » / « Recharger (perdre mes modifications) » / « Décider plus
  tard », sans jamais recharger sans réponse. La question attend que l'onglet soit
  affiché et que la fenêtre ait le focus.
- Fichier supprimé ou renommé par un autre programme : le texte est gardé, l'onglet
  est marqué modifié, et « Enregistrer » recrée le fichier à son emplacement.
- Récupération après plantage : les documents modifiés (même sans titre) sont copiés
  régulièrement dans le dossier de données de Velin ; après un arrêt inattendu,
  Velin propose de les récupérer au démarrage suivant.
- Sauvegarde automatique dans le fichier (paramètres, désactivée par défaut) : 5 s
  après la dernière frappe, pour les documents qui ont déjà un fichier ; suspendue
  après une erreur d'écriture jusqu'au prochain Ctrl+S réussi.

- Exporter en HTML (menu « Exporter ») : une page web autonome, en un seul fichier,
  avec les formules, les diagrammes, la coloration du code et les images locales ;
  aucune ressource distante, aucun script. Le HTML écrit dans le document est affiché
  comme du texte. Thème clair, lisible à l'impression.
- Exporter en PDF : impression de la même page (sous Windows, choisir « Microsoft
  Print to PDF ») ; sous Linux et macOS, où la fenêtre d'impression ne s'ouvre pas,
  Velin le dit et propose l'export HTML.
- Avant un export, si des éléments seront perdus ou modifiés (HTML écrit dans le
  document, images distantes ou introuvables, liens refusés...), une question en
  donne la liste. L'export ne modifie jamais le document.

#### Modifié

- Barre d'outils : chaque bouton garde toujours la même place ; une commande
  indisponible dans le mode actif est grisée, avec son explication, au lieu d'être
  masquée. Boutons rangés par groupes.

#### Corrigé

- macOS : Cmd+Q (menu Velin > Quitter) pose la question « Enregistrer les
  modifications ? » au lieu de fermer sans rien demander (non vérifié sur un Mac).
- Une image dont le chemin commence par `\??\` ou `/??/` est refusée comme un chemin
  réseau, avant tout accès au disque.
- Intégration continue rouge depuis Rust 1.100 (nouvelle règle clippy dans la
  détection des images AVIF) : corrigée sans changement de comportement.
- Windows : un document remplacé par un dossier du même nom est signalé comme
  supprimé (il passait pour momentanément illisible, sans message), et une copie de
  récupération dont le fichier est devenu un dossier est récupérée sans être associée
  à ce dossier.
- Surveillance du fichier : un chemin dont un dossier a été remplacé par un fichier
  est signalé comme supprimé ; un tube nommé (Linux, macOS) à la place du document ne
  bloque plus la surveillance.
- Un fichier rechargé qui repasse en mode brut n'affiche plus qu'un message, qui dit
  les deux.
- Surveillance du fichier : un enregistrement de Velin terminé au mauvais moment
  pouvait passer pour une modification par un autre programme.

#### Développement

- La version de Rust est figée par `rust-toolchain.toml` (1.100.1, avec clippy et
  rustfmt), la même en local et dans l'intégration continue, qui ne suit plus
  « stable ».

### Phase 5 (validée le 17/12/2026)

#### Ajouté

- Mode formaté : coloration des blocs de code (30 langages courants), chargée seulement
  pour les langages présents dans le document.
- Mode formaté : formules mathématiques affichées (`$...$` en ligne, `$$...$$` en bloc),
  modifiables par un clic ou Entrée ; bouton « Formule » disponible dans ce mode.
- Mode formaté : diagrammes Mermaid affichés (blocs ` ```mermaid `), modifiables par
  un clic ou Entrée ; erreurs signalées sans bloquer le document ; Mermaid n'est
  chargé qu'au premier diagramme.
- Mode formaté : alignement des colonnes de tableau (gauche, centre, droite) ;
  raccourcis Ctrl+Maj+Entrée / Ctrl+Maj+Retour arrière (ligne) et Ctrl+Alt+Entrée /
  Ctrl+Alt+Retour arrière (colonne) ; Tab dans la dernière cellule crée une ligne.
- Mode formaté : la dernière ligne de données d'un tableau peut être supprimée (il
  reste l'en-tête).
- Mode formaté : les images locales s'affichent (chemin relatif au document
  enregistré, chemin absolu, `file:///`). Les images distantes ne sont jamais chargées :
  un cadre les remplace. Une image introuvable, trop lourde (plus de 20 Mo), qui n'est
  pas une image ou sur un chemin réseau est signalée par un cadre, sans casser le
  document.
- Glisser-déposer : une image déposée dans la fenêtre est insérée à l'endroit du dépôt
  (en brut comme en formaté) ; un fichier Markdown déposé s'ouvre dans un onglet ; les
  autres fichiers et les dossiers sont ignorés, avec un message.
- Protection : déposer un fichier, un dossier, un lien ou du texte, ou toute autre
  navigation, ne remplace jamais la page de l'application (le travail non enregistré
  serait perdu).

#### Modifié

- Plus d'avertissement « formules » avant le mode formaté : elles sont enregistrées à
  l'identique.
- L'info complète d'un bloc de code (` ```json title="config.json" `) est conservée
  après une édition en mode formaté (seul le langage l'était).

#### Corrigé

- Mode formaté : taper dans un tableau réduit à son en-tête n'y ajoute plus de ligne
  vide à l'enregistrement.

- Mode formaté : un `\$` écrit dans le fichier n'est plus jamais retiré à
  l'enregistrement (`\$5 et $x$` restait auparavant `$5 et $x$`, qui change de sens
  dans d'autres éditeurs). Un `$` tapé n'est écrit `\$` que s'il ouvrirait une
  formule ; « 5 $ et 10 $ » reste écrit tel quel.

### Phase 4 (validée le 16/12/2026)

#### Ajouté

- Onglets : « Nouveau » et « Ouvrir » ouvrent un onglet ; ● sur chaque onglet modifié ;
  fermeture par « × », Suppr ou clic du milieu, avec la question habituelle si l'onglet
  est modifié ; navigation au clavier (← / →, Origine, Fin) ; la barre défile quand les
  onglets ne tiennent pas dans la fenêtre.
- Ouvrir un fichier déjà ouvert active son onglet au lieu de l'ouvrir une deuxième fois.
- Fermer la fenêtre avec plusieurs documents modifiés pose une seule question
  (Tout enregistrer / Ne rien enregistrer / Annuler).
- Menu « Récents » : les 10 derniers fichiers ouverts ou enregistrés, gardés d'une
  session à l'autre ; un fichier disparu est signalé et retiré de la liste.
- Barre d'état : mots, caractères, ligne et colonne, encodage, fin de ligne (y compris
  « mixte »), mode ; signale les fins de ligne « CR isolés » qui seront converties au
  prochain enregistrement.
- Rechercher et remplacer (bouton « Rechercher », Ctrl+F, Ctrl+H) : casse, mot entier,
  expression régulière en mode brut (avec `$1`...), suivant / précédent, remplacer,
  tout remplacer (annulable d'un seul Ctrl+Z).
- Raccourcis Ctrl+W (fermer l'onglet), Ctrl+Tab et Ctrl+Maj+Tab (changer d'onglet).
- Thème clair, sombre ou « comme le système », appliqué partout (éditeurs, barres,
  dialogues, recherche) ; couleurs vérifiées pour la lisibilité (contraste WCAG AA).
- Démarrage sans éclair blanc : la fenêtre s'affiche directement aux couleurs du thème.
- Mode concentration (bouton « Concentration » ou Ctrl+Maj+F, Échap pour quitter) : seul
  le texte reste visible.
- Paramètres (bouton ⚙) : thème, police des éditeurs, taille du texte, zoom par défaut
  (Ctrl+0 y revient), mode des nouveaux documents ; appliqués aussitôt, « Annuler »
  rétablit, « Réinitialiser » revient aux valeurs par défaut.
- Journal de diagnostic local, sans le texte des documents (Windows :
  `%LOCALAPPDATA%\io.github.esyrisx.velin\logs\velin.log`), pour enquêter sur un
  comportement inattendu.

#### Corrigé

- Mode des nouveaux documents « Formaté » : un fichier volumineux ou à risque
  (front matter...) ouvert juste après le démarrage s'ouvre en mode brut avec le
  message, sans attendre le chargement du mode formaté.
- Le message « Document ouvert en mode brut » disparaît quand on ouvre un autre
  document ou qu'on change d'onglet.
- Un fichier ouvert dans l'onglet vide de départ prend le mode des nouveaux documents
  (« Formaté » s'il est choisi), comme dans un nouvel onglet.
- Message « document volumineux » précisé : le seuil est de 100 Ko de texte (102 400
  caractères) ; la taille sur le disque peut être un peu plus grande.

- F5, Ctrl+R, Ctrl+Maj+R et Ctrl+F5 rechargeaient l'application et perdaient les
  documents non enregistrés, sans question ; ces touches sont désormais sans effet, et
  « Actualiser » n'apparaît plus dans le menu contextuel (R1).

#### Sécurité

- Adresses de lien et d'image : le schéma est vérifié après décodage des entités HTML
  et des échappements (`javascript&colon;`, `&#106;avascript:`, `javascript\:` sont
  refusés).
- « Enregistrer sous » vers un fichier déjà ouvert dans un autre onglet est refusé.

### Phase 3 (en cours)

#### Ajouté

- Barre de mise en forme : Annuler, Rétablir, menu des titres (paragraphe, titres 1 à
  6), gras, italique, barré, code en ligne, listes à puces, numérotées et de tâches,
  citation, bloc de code, ligne horizontale. Fonctionne dans les deux modes : syntaxe
  Markdown insérée ou retirée en mode brut, mise en forme appliquée en mode formaté.
- Boutons enfoncés selon la position du curseur (gras, liste, titre courant...).
- Chaque bouton bascule : un second clic retire la mise en forme ; une commande s'annule
  d'un seul Ctrl+Z.
- Accessibilité : boutons atteignables au clavier, menu des titres au clavier (flèches,
  Entrée, Échap), nom et infobulle sur chaque bouton.
- Lien (Ctrl+K) : dialogue avec adresse et texte ; le texte sélectionné devient le texte
  du lien. Les adresses `javascript:`, `vbscript:` et `data:` sont refusées avec un
  message (elles pourraient exécuter du code après conversion en HTML).
- Image : par adresse ou depuis un fichier (dialogue natif) ; le chemin est écrit
  relativement au dossier du document. Le document doit d'abord être enregistré.
- Bloc de code avec choix du langage (liste proposée ou saisie libre).
- Tableau : choix du nombre de lignes et de colonnes ; en mode formaté, ajout et
  suppression de lignes et de colonnes, alignements conservés.
- Formules `$...$` et `$$...$$` (mode brut seulement pour l'instant) et diagramme Mermaid
  (bloc de code `mermaid`, deux modes).
- Raccourcis Ctrl+B et Ctrl+I dans les deux modes, par les mêmes commandes que les
  boutons ; raccourcis affichés dans les infobulles.
- Zoom du texte de l'éditeur : Ctrl+molette, Ctrl+plus, Ctrl+moins, Ctrl+0 (de 50 % à
  300 %) ; le zoom de la page par WebView2 est désactivé.

#### Modifié

- Mode formaté : une nouvelle liste à puces s'écrit avec `-` au lieu de `*` (les listes
  existantes gardent leur marqueur).
- La barre d'outils passe sur plusieurs lignes dans une fenêtre étroite.

#### Corrigé

- Mode formaté : laisser une ligne vide (Entrée deux fois) écrivait `<br />` dans le
  fichier, puis déclenchait l'avertissement « HTML brut ». Les lignes vides en trop ne
  sont plus enregistrées, comme en Markdown standard ; les lignes `<br />` seules déjà
  présentes disparaissent après une édition (F1).
- Mode formaté : Maj+Entrée dans un titre le transformait en titre souligné, et dans une
  cellule de tableau le saut de ligne était perdu ; la touche est maintenant sans effet
  dans ces deux éléments (F2).

### Phase 2 (`phase-2-validated`)

#### Ajouté

- Mode formaté (WYSIWYG) avec Milkdown (CommonMark + GFM), chargé seulement au premier
  passage dans ce mode ; une vérification du build garantit qu'il n'est pas dans le
  paquet de démarrage.
- Bascule entre mode brut et mode formaté : bouton dans la barre et raccourci Ctrl+E,
  avec indicateur de chargement la première fois.
- Bascule sans modification : le fichier reste identique à l'octet près, même enregistré
  depuis le mode formaté.
- Position du curseur conservée au mieux d'un mode à l'autre.
- Cases à cocher cliquables pour les listes de tâches en mode formaté.
- Avertissement avant le mode formaté pour les documents contenant des éléments qu'il ne
  restitue pas fidèlement après une édition : front matter, liens de référence, liens
  wiki `[[...]]`, formules mathématiques, HTML brut.
- Avertissement au-delà de 100 Ko (mode formaté lent, seuil mesuré).
- Document à risque ou trop gros ouvert en mode formaté : retour automatique en mode brut
  avec un message d'information.
- Réglage « mode par défaut » enregistré et appliqué au démarrage (pas encore d'écran
  pour le modifier).
- Messages d'information (en plus des messages d'erreur).
- Corpus de fidélité `tests/fixtures/` et liste des normalisations du mode formaté.
- Intégration continue GitHub Actions : tests et compilation sur Linux, Windows et macOS.
- Recette manuelle Windows (`docs/RECETTE-WINDOWS.md`).

#### Modifié

- Copier depuis le mode formaté place du Markdown dans le presse-papiers (texte brut).

#### Corrigé

- Ouvrir un document pendant le premier chargement du mode formaté le faisait passer en
  mode formaté sans avertissement (A1).
- En mode formaté, un document volumineux ou à risque était d'abord chargé dans l'éditeur
  formaté avant le retour en mode brut ; un fichier de plusieurs Mo aurait figé
  l'application (A2).
- Un fichier en lecture seule était écrasé à l'enregistrement sous Linux et macOS ; sous
  Windows, l'enregistrement échouait en laissant peut-être un fichier temporaire. Il est
  maintenant refusé avec un message clair, sans rien modifier (C1).
- Bascule de mode : le curseur restait au début du bloc (1er élément d'une liste, début
  d'un paragraphe) ; il garde maintenant sa position dans le bloc (D1).
- Bascule de mode : un curseur placé en fin de mot, de ligne, d'élément de liste ou de
  cellule arrivait au début de l'élément suivant ; il reste maintenant à la fin du même
  élément (E1).
- Coller du Markdown en mode formaté le transformait en texte ordinaire, échappé à
  l'enregistrement ; il est maintenant interprété (titres, listes...), sauf dans un bloc
  de code (D2).

#### Sécurité

- Mode formaté : le HTML brut est affiché comme du texte, jamais interprété ; un clic sur
  un lien ne fait pas naviguer la fenêtre de l'application.

### Phase 1 (`phase-1-validated`)

#### Ajouté

- Application de bureau Tauri 2 avec mode brut CodeMirror 6 (coloration Markdown GFM).
- Nouveau, Ouvrir, Enregistrer, Enregistrer sous, avec les dialogues natifs ; raccourcis
  Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Maj+S.
- Lecture et écriture en UTF-8 ; BOM et fins de ligne (LF ou CRLF) conservés.
- Indicateur « ● » de modifications non enregistrées dans le titre de la fenêtre.
- Confirmation avant de perdre des modifications (nouveau document, ouverture, fermeture).
- Messages d'erreur en français ; interface suivant le thème clair ou sombre du système.

#### Modifié

- Fermer la fenêtre pendant un enregistrement ou un dialogue attend la fin de l'opération
  au lieu d'être ignoré sans message.

#### Sécurité

- L'interface n'a aucun accès direct au disque ni aux dialogues : tout passe par des
  commandes Rust.
- Le front n'envoie plus de chemin pour enregistrer, seulement un identifiant de document
  attribué par Rust : impossible d'écrire dans un fichier que l'utilisateur n'a pas ouvert
  ou choisi.
- Enregistrement atomique (fichier temporaire puis renommage) : jamais de fichier vide ou
  à moitié écrit ; temporaire au nom aléatoire créé de façon exclusive.
- Un fichier qui n'est pas en UTF-8 est refusé plutôt que d'être corrompu.
