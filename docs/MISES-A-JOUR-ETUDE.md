# Mises à jour au lancement : étude (0.5.1, étape 1)

Étude demandée par EsyrisX le 29/12/2026, **sans code de production**. Objectif de la
0.5.1 : vérifier au lancement s'il existe une version plus récente, avec l'accord de
l'utilisateur, et, s'il le veut, mettre Celvrite à jour tout seul. Décisions déjà prises
par EsyrisX (U1 à U5) :

- **U1** : rien n'est envoyé sans accord. Une seule question au premier lancement de la
  0.5.1 (y compris après une mise à jour), trois choix : « Mettre à jour
  automatiquement », « Me prévenir seulement », « Ne jamais vérifier », avec une phrase
  qui dit exactement ce qui est envoyé. Modifiable dans les Paramètres. Sans réponse,
  rien n'est envoyé.
- **U2** : une seule vérification par lancement, en tâche de fond, après l'affichage de
  la fenêtre, délai court, aucune nouvelle tentative ; hors ligne ou en cas d'erreur,
  rien ne s'affiche (journal seulement).
- **U3** : « Me prévenir seulement » : bandeau « Celvrite X.Y.Z est disponible », lien
  vers la page de la release, « Ignorer cette version ».
- **U4** : « Mettre à jour automatiquement » : téléchargement en fond, vérification de
  la signature, puis bandeau « Mettre à jour et redémarrer ». Jamais de redémarrage sans
  clic ; documents non enregistrés : la question habituelle de fermeture (règle 5).
- **U5** : les paquets `.deb` et `.rpm` ne se mettent pas à jour eux-mêmes : « Mettre à
  jour automatiquement » s'y comporte comme « Me prévenir seulement », et la question le
  dit.

Base : `v0.5.0` (`fb478dd`, branche `version/0.5.1`). Machine d'essai : Linux x86-64,
2 cœurs, Rust 1.100.1 (`rust-toolchain.toml`). Tous les essais ont été faits **hors du
dépôt**, dans une copie de travail (`git worktree`, dans `/tmp`) supprimée ensuite :
module ajouté à `Cargo.toml` et `lib.rs` de la copie seulement, clé d'essai générée dans
`/tmp` puis détruite, serveur HTTP local. Aucune clé n'est dans le dépôt. Les commandes
et leurs sorties sont dans l'annexe A ; ce qui n'a pas pu être vérifié est dit comme
tel.

## Résumé

- **Le module officiel convient** : `tauri-plugin-updater` **2.14.1** (28/10/2026,
  dernière version 2.x ; la 3.0 est une alpha pour Tauri 3). Il vérifie un manifeste
  JSON (`latest.json`), télécharge l'installateur du système, **vérifie sa signature**
  (minisign, clé publique dans l'application) et l'installe. Il prend en charge
  l'installateur NSIS (`setup.exe`), les MSI, l'AppImage, le `.app` de macOS (dans un
  `.app.tar.gz`, **pas le `.dmg`**), et aussi `.deb` et `.rpm` (par `pkexec` ou `sudo`),
  que la décision U5 écarte.
- **Essayé pour de vrai** (application simulée par `tauri::test`, serveur local, vraies
  signatures de `tauri signer`, vrai AppImage de 86 Mo produit par `tauri build`) :
  mise à jour trouvée puis téléchargée avec signature vérifiée ; fichier falsifié
  refusé ; manifeste qui ment sur la version refusé ; même version : rien ; hors ligne :
  erreur sans rien d'autre. Renommer l'installateur en nom stable (D11) ne gêne pas la
  vérification.
- **Ce qui est envoyé** : une requête `GET` sans paramètre vers
  `github.com/EsyrisX/Celvrite/releases/latest/download/latest.json`, avec deux en-têtes
  (`User-Agent: tauri-plugin-updater/2.14.1`, `Accept: application/json`), puis, en cas
  de mise à jour automatique seulement, le téléchargement de l'installateur. Ni
  identifiant, ni version de Celvrite, ni cookie. GitHub voit l'adresse IP.
- **Taille** : +1 879 072 octets sur le binaire Linux (11 526 520 → 13 405 592 ; TLS
  surtout : rustls, ring). glibc non faible la plus haute : **toujours 2.34**.
- **Deux points à prendre en compte dès le début** :
  - sous Windows, le module lance l'installateur puis **arrête Celvrite par
    `std::process::exit(0)`**, sans passer par notre question de fermeture : Celvrite
    doit la poser **avant** d'appeler l'installation (U4, règle 5) ;
  - `ring` (TLS de rustls) contient du C : le contrôle local `cargo clippy --target
x86_64-pc-windows-msvc` ne passe plus sous Linux. Solution essayée : TLS du système
    sous Windows et macOS (`native-tls`), rustls sous Linux ; le contrôle repasse.
- **Le premier saut se fait à la main** : la 0.5.0 n'a pas le module ; la première
  mise à jour automatique sera de la 0.5.1 vers la suivante. Elle peut être essayée
  avant la 0.6.0 avec un dépôt d'essai et une clé d'essai, sans rien publier pour les
  utilisateurs (chapitre 5).
- **13 décisions** pour EsyrisX au chapitre 7, chacune avec une recommandation.

## 1. Le module `tauri-plugin-updater`

### 1.1 Version

| Paquet                             | Version retenue | Date       | Licence           | Remarque                                   |
| ---------------------------------- | --------------- | ---------- | ----------------- | ------------------------------------------ |
| `tauri-plugin-updater` (crate)     | 2.14.1          | 28/10/2026 | Apache-2.0 OU MIT | Rust 1.90 au moins ; 3.0.0-alpha : Tauri 3 |
| `@tauri-apps/plugin-updater` (npm) | 2.14.1          |            | MIT OU Apache-2.0 | **inutile** si tout passe par Rust (1.5)   |

Compile avec Tauri 2.13.1 (celui du dépôt) sans autre changement de version. À
épingler exactement (`=2.14.1`), comme les autres dépendances sensibles.

### 1.2 Ce qu'il fait exactement

Lu dans le code de la 2.14.1 (`src/updater.rs`, `src/config.rs`) et vérifié par les
essais du chapitre A :

1. **Vérification** (`check`) : une requête `GET` vers chaque adresse de `endpoints`,
   dans l'ordre, jusqu'à une réponse valide. Réponse 204 : aucune mise à jour. Réponse
   JSON : le manifeste. Il compare la version annoncée à celle de l'application (semver,
   « plus récente » par défaut) et cherche l'entrée de la plateforme dans `platforms` :
   d'abord `{os}-{arch}-{type}` (`linux-x86_64-appimage`, `windows-x86_64-nsis`...),
   puis `{os}-{arch}`. Le type vient du binaire, que `tauri build` marque pour chaque
   paquet (« Patching … with bundle type information: deb », annexe A.6).
2. **Téléchargement** (`download`) : `GET` de l'adresse de l'entrée, puis
   **vérification de la signature** sur les octets reçus, avec la clé publique de la
   configuration. Échec : erreur, rien n'est installé. Depuis la 2.14, la signature
   produite par `tauri build` contient aussi la **version** pour laquelle elle a été
   faite ; une version annoncée différente est refusée (protection contre un manifeste
   qui associerait un numéro récent à un ancien installateur signé).
3. **Installation** (`install`), selon le type :

| Type     | Fichier attendu dans le manifeste | Installation par le module                                                                                                                                                     |
| -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| NSIS     | `setup.exe`                       | écrit dans un dossier temporaire, lancé par `ShellExecuteW` (`/P` : mode « passif », barre de progression), puis **`std::process::exit(0)`** ; l'installateur relance Celvrite |
| MSI      | `.msi`                            | `msiexec /i … /passive` puis `exit(0)` ; MSI de Celvrite installé pour la machine : **UAC** (droits d'administrateur)                                                          |
| AppImage | `.AppImage` (format 2 de Tauri)   | remplace le fichier en place (chemin de `$APPIMAGE`) ; il faut ensuite redémarrer Celvrite                                                                                     |
| `.deb`   | `.deb`                            | `dpkg -i` par `pkexec`, sinon zenity ou kdialog qui demandent le mot de passe pour `sudo`, sinon `sudo` en terminal                                                            |
| `.rpm`   | `.rpm`                            | `rpm -U`, même chaîne                                                                                                                                                          |
| macOS    | `.app.tar.gz` (**pas le `.dmg`**) | décompresse et remplace le `.app` (renommages, sauvegarde rendue en cas d'échec) ; il faut ensuite redémarrer                                                                  |

Sous Linux et macOS, le module ne redémarre pas l'application : c'est à Celvrite de le
faire (`AppHandle::restart`, Rust) après l'installation.

### 1.3 Formats et décision U5

Le module sait installer un `.deb` ou un `.rpm`, mais en demandant le mot de passe
administrateur, parfois dans une fenêtre zenity qui le passe à `sudo`, parfois dans un
terminal qui n'existe pas pour une application graphique. U5 l'écarte : pour ces
paquets, Celvrite ne fait que prévenir. Le gestionnaire de paquets de la distribution
reste maître. **Recommandation : garder U5.**

Les **MSI** posent deux problèmes du même genre (décision 5) : ils sont installés pour
toute la machine, donc la mise à jour demande les droits d'administrateur (UAC) ; et
il y en a deux (`en-US`, `fr-FR`), alors que le manifeste n'a qu'une entrée
`windows-x86_64-msi`.

### 1.4 Configuration

Dans `tauri.conf.json` (`plugins.updater`) :

```json
"plugins": {
  "updater": {
    "pubkey": "<clé publique, texte de celvrite.key.pub>",
    "endpoints": ["https://github.com/EsyrisX/Celvrite/releases/latest/download/latest.json"],
    "requireSignedVersion": true,
    "windows": { "installMode": "passive" }
  }
},
"bundle": { "createUpdaterArtifacts": true }
```

- `createUpdaterArtifacts: true` (format 2) : `tauri build` signe les installateurs
  eux-mêmes (`.sig` à côté de chacun) et produit le `.app.tar.gz` de macOS. La valeur
  `"v1Compatible"` (anciennes archives `.zip` et `.tar.gz`) est inutile : aucune
  version de Celvrite n'a l'ancien module.
- `requireSignedVersion: true` : refuser une signature qui ne porte pas de version.
  Aucune version publiée n'est signée : on peut l'activer dès la 0.5.1 sans rien
  re-signer. L'essai A.5 montre qu'une signature **avec** version est vérifiée même
  sans ce réglage ; il ferme le cas d'une signature sans version.
- `dangerousInsecureTransportProtocol` et autres `dangerous…` : jamais (seulement dans
  l'essai local, en `http`).

### 1.5 Permissions (capabilities)

Le module expose au front quatre commandes (`allow-check`, `allow-download`,
`allow-install`, `allow-download-and-install` : permission `updater:default`).
**Recommandation : n'en donner aucune** (décision 3). Tout passe par nos commandes
Rust (`src-tauri/src/update.rs` à créer), comme les fichiers et les dialogues : le
front ne reçoit qu'un état (« rien », « X.Y.Z disponible », « X.Y.Z prête »), demande
une vérification et confirme l'installation. Avantages : aucune adresse ni aucun
réglage du module ne passe par le front ; la règle « le front n'a aucun accès direct »
de `CLAUDE.md` reste vraie ; pas de paquet npm, paquet initial inchangé ; la question
de fermeture et l'arrêt de Windows restent dans un seul chemin, côté Rust.
`capabilities/` ne change pas.

### 1.6 Taille, glibc et compilation

| Mesure (Linux x86-64, release, interface intégrée `--features tauri/custom-protocol`) | Octets     |
| ------------------------------------------------------------------------------------- | ---------- |
| v0.5.0 sans le module                                                                 | 11 526 520 |
| avec le module, fonctions par défaut (`rustls-tls`, `system-proxy`, `zip`)            | 13 405 592 |
| avec le module sans `zip`                                                             | 13 321 240 |
| avec le module, `rustls-tls` sous Linux et `native-tls` ailleurs (décision 2)         | 13 405 592 |

- **+1 879 072 octets** (+16 %). L'essentiel vient de TLS (rustls, ring, vérification
  des certificats du système) ; `zip` (archives) ne pèse que 84 Ko, et **macOS en a
  besoin** (`flate2` et `tar` pour le `.app.tar.gz`) : il faut le garder.
- **53 crates** de plus dans `Cargo.lock` (dont celles des autres systèmes et de
  l'essai), entre autres `minisign-verify`, `rustls`, `ring`, `zip`, `tar`.
- **glibc** : plus haute version non faible demandée par le binaire : **2.34**, comme
  avant (références 2.39 faibles : `pidfd_spawnp`, `pidfd_getpid`, déjà là). `ldd` : ni
  `libssl` ni `libcrypto` (rustls n'en a pas besoin). `check-glibc.sh` de `release.yml`
  reste le contrôle de vérité.
- **Contrôle Windows local** : `cargo clippy --target x86_64-pc-windows-msvc` **échoue**
  avec les fonctions par défaut : `ring` compile du C et demande les outils MSVC
  (`lib.exe`), puis les en-têtes du SDK Windows (essai avec `clang-cl` et `llvm-lib` :
  `assert.h` introuvable). Avec `native-tls` sous Windows et macOS (TLS du système :
  schannel, Security.framework), il n'y a plus de `ring` pour ces cibles et le
  contrôle **repasse** (annexe A.4). Sous Linux, `native-tls` serait OpenSSL, une
  bibliothèque de plus à installer avec les paquets : rustls y reste.

## 2. Les clés

### 2.1 Génération

```
npx tauri signer generate -w <chemin>/celvrite.key
```

Elle demande un mot de passe (ou `-p`, ou `--ci` sans question) et écrit deux fichiers :
`celvrite.key` (clé privée, chiffrée par le mot de passe, droits `600`) et
`celvrite.key.pub` (clé publique). Les deux sont du texte en base64 (format minisign).

**Contenu, vérifié** (annexe A.2) : décodés, ils ne contiennent que des commentaires
génériques et l'identifiant de la clé :

```
untrusted comment: minisign public key: 0E56E5580E089E16
untrusted comment: rsign encrypted secret key
```

Ni nom, ni machine, ni utilisateur, ni date. Une signature contient en plus, dans son
« commentaire de confiance », la date, le nom du fichier et la version
(`timestamp:…	file:Celvrite_0.5.0_amd64.AppImage	version:0.5.0`) : rien de personnel.

### 2.2 Où vit chaque clé

| Élément              | Où                                                                           | Qui                                                 |
| -------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------- |
| Clé publique         | `src-tauri/tauri.conf.json`, `plugins.updater.pubkey` (dépôt public, normal) | la supervision, à partir du texte donné par EsyrisX |
| Clé privée           | secret GitHub `TAURI_SIGNING_PRIVATE_KEY` (texte du fichier `.key`)          | **EsyrisX** seul                                    |
| Mot de passe         | secret GitHub `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`                           | **EsyrisX** seul                                    |
| Copies de sauvegarde | hors ligne, chez EsyrisX (gestionnaire de mots de passe et copie hors ligne) | **EsyrisX** seul                                    |

Les secrets ne sont lisibles que par les jobs qui les reçoivent dans `env:` ; ni la
supervision ni le développeur ne peuvent les lire ni les poser. `tauri build` les lit
seul (noms de variables donnés par `tauri signer generate`).

**Recommandation (décision 7)** : les mettre dans un **environnement GitHub**
`release`, réservé aux étiquettes `v*`, plutôt que dans les secrets du dépôt : un
essai à blanc (`workflow_dispatch`) n'y a pas accès, et signe avec une **clé jetable**
générée dans le job (`tauri signer generate --ci`) : toute la chaîne est essayée, et
ce qu'il produit est refusé par les vraies installations (autre clé publique).

### 2.3 Clé perdue, clé volée

- **Clé ou mot de passe perdus** : plus aucune mise à jour ne peut être signée pour
  les installations existantes. Elles continuent de marcher, mais ne voient plus de
  mise à jour installable ; il faut publier une version avec une nouvelle clé publique,
  que chacun installe **à la main**. D'où les copies hors ligne.
- **Clé volée** (avec son mot de passe) : un voleur pourrait signer un faux
  installateur. Il lui faudrait aussi le publier là où Celvrite regarde, c'est-à-dire
  dans une release de `EsyrisX/Celvrite` : donc prendre aussi le compte GitHub (double
  authentification recommandée). Réponse : nouvelle clé, publiée dans une version
  signée avec l'ancienne tant qu'elle est sûre ; sinon, même chose que pour une clé
  perdue, et un avertissement dans le README et sur le site.
- Le module ne sait pas tourner une clé tout seul : une seule clé publique par version
  de Celvrite.

### 2.4 Procédure pour EsyrisX, pas à pas

Sur son propre ordinateur, jamais dans la CI ni dans le dépôt :

1. Dans un terminal, hors du dossier du dépôt :
   `npx @tauri-apps/cli@2.13.1 signer generate -w <dossier sûr>/celvrite.key`.
2. Choisir un mot de passe long (gestionnaire de mots de passe).
3. Garder deux copies du fichier `celvrite.key` et du mot de passe : gestionnaire de
   mots de passe, et une copie hors ligne (clé USB rangée).
4. Vérifier qu'aucune information personnelle n'est dedans : décoder le `.pub` (par
   exemple sur un site de base64 hors ligne, ou `base64 -d` sous Linux, `certutil
-decode` sous Windows) ; il ne doit y avoir que `untrusted comment: minisign public
key: …` et la clé.
5. GitHub, dépôt `EsyrisX/Celvrite`, Settings > Environments > New environment
   `release` ; « Deployment branches and tags » : seulement les étiquettes `v*`.
6. Dans cet environnement, « Add environment secret » : `TAURI_SIGNING_PRIVATE_KEY`
   (tout le texte du fichier `celvrite.key`), puis
   `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (le mot de passe).
7. Envoyer à la supervision le **texte du fichier `celvrite.key.pub`** seulement : il
   ira dans `tauri.conf.json`.
8. Ne jamais mettre `celvrite.key` dans le dépôt, un courriel ou une conversation.

## 3. `release.yml`

### 3.1 Signatures

Avec `createUpdaterArtifacts: true` et les deux secrets dans l'environnement du job
`build`, `tauri-action` (qui appelle `tauri build`) produit, à côté de chaque
installateur, sa signature `.sig`. Essai Linux réel (annexe A.6) : `.deb.sig`,
`.rpm.sig`, `.AppImage.sig`, chacune liée à la version 0.5.0. D'après le code du
bundler, Windows donne `setup.exe.sig` et un `.msi.sig` par langue ; macOS ajoute
`Celvrite.app.tar.gz` et son `.sig` (non vérifié ici : pas de Windows ni de macOS).

Le job `build` renomme déjà les fichiers en noms stables (R1). Il faudra y ajouter :

| Fichier produit par Tauri                  | Nom stable proposé                    |
| ------------------------------------------ | ------------------------------------- |
| `Celvrite.app.tar.gz` (macOS, mise à jour) | `Celvrite-macos-universal.app.tar.gz` |
| `<installateur>.sig` (chacun)              | `<nom stable>.sig`                    |

La signature reste valable après renommage : le nom du fichier n'est qu'un
commentaire (essai A.7 : vrai AppImage servi sous `Celvrite-linux-amd64.AppImage`,
signature vérifiée).

### 3.2 `latest.json`

Produit dans le job `assemble` par un script à nous (`scripts/update-manifest.mjs`),
pas par `tauri-action`, qui ne le fait qu'en publiant lui-même (ce que `release.yml`
refuse, Phase 7 étape 5). Contenu proposé pour la 0.5.1 (décision 5 : MSI non mis à
jour automatiquement ; décision 6 : `.deb` et `.rpm` présents pour « prévenir ») :

```json
{
  "version": "0.5.1",
  "notes": "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.1",
  "pub_date": "2027-01-…T…Z",
  "platforms": {
    "windows-x86_64-nsis": {
      "url": "https://github.com/EsyrisX/Celvrite/releases/download/v0.5.1/Celvrite-windows-x64-setup.exe",
      "signature": "<contenu de …setup.exe.sig>"
    },
    "linux-x86_64-appimage": { "url": "…/v0.5.1/Celvrite-linux-amd64.AppImage", "signature": "…" },
    "linux-x86_64-deb": { "url": "…/v0.5.1/Celvrite-linux-amd64.deb", "signature": "…" },
    "linux-x86_64-rpm": { "url": "…/v0.5.1/Celvrite-linux-x86_64.rpm", "signature": "…" },
    "darwin-x86_64": { "url": "…/v0.5.1/Celvrite-macos-universal.app.tar.gz", "signature": "…" },
    "darwin-aarch64": { "url": "…/v0.5.1/Celvrite-macos-universal.app.tar.gz", "signature": "…" }
  }
}
```

- Les adresses des fichiers visent **l'étiquette** (`releases/download/v0.5.1/…`),
  pas `latest` : le fichier téléchargé est bien celui de la version annoncée, même si
  une autre release devient « la dernière » entre-temps.
- **Adresse de `latest.json`** : `releases/latest/download/latest.json`, grâce aux
  noms stables (D11). Vérifié sur la release 0.5.0 publiée : GitHub répond `302` vers
  `releases/download/v0.5.0/latest.json`, puis le fichier est servi par
  `release-assets.githubusercontent.com` (annexe A.8).
- **Contrôles** (dans `release-files.mjs` ou le nouveau script, avec un test qui
  introduit chaque faute, comme R1) : chaque installateur mis à jour a sa signature ;
  chaque signature est liée à la bonne version (commentaire de confiance) ; chaque
  adresse de `latest.json` vise un fichier de la liste exacte ; aucune entrée en trop ;
  `version` égale à l'étiquette. Les `.sig` ne sont pas joints à la release
  (décision 6) : leur contenu est dans `latest.json`.
- **Liste exacte** : 7 installateurs + `Celvrite-macos-universal.app.tar.gz` +
  `latest.json` + `SHA256SUMS.txt` (qui couvre aussi les deux nouveaux).

### 3.3 Brouillon

`releases/latest` ne vise que la dernière release **publiée** (ni brouillon, ni
pré-version). Tant que la 0.5.1 est un brouillon, son `latest.json` n'est vu par
personne ; à la publication, il devient celui que les installations lisent. La
recette des installateurs du brouillon (cas 50.x) ne déclenche donc aucune mise à
jour chez personne. Conséquence : une erreur dans `latest.json` n'est vue qu'à la
publication ; d'où les contrôles du job `assemble` et l'essai du chapitre 5.

## 4. Ce qui est envoyé, et à qui

Relevé sur les requêtes reçues par un serveur local (annexe A.5), et sur les
réponses de GitHub (annexe A.8) :

| Moment                                                                                | Requête                                                                                                                                         | En-têtes envoyés                                                                      |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Vérification (une fois par lancement, si accord)                                      | `GET https://github.com/EsyrisX/Celvrite/releases/latest/download/latest.json`, puis la redirection vers `release-assets.githubusercontent.com` | `User-Agent: tauri-plugin-updater/2.14.1`, `Accept: application/json`, `Host`         |
| Téléchargement (« automatiquement » seulement, et seulement s'il y a une mise à jour) | `GET` de l'installateur de la nouvelle version, même chemin                                                                                     | `User-Agent: tauri-plugin-updater/2.14.1`, `Accept: application/octet-stream`, `Host` |

- **Rien d'autre** : l'adresse n'a aucun paramètre (`{{current_version}}` et
  `{{target}}` ne sont pas utilisés), donc ni la version de Celvrite, ni le système, ni
  un identifiant. Le `User-Agent` dit seulement la version du module. Pas de cookie :
  GitHub en pose, mais le client HTTP du module n'a pas de magasin de cookies (fonction
  `cookies` de reqwest absente). Pas de proxy imposé : celui du système est respecté
  (`system-proxy`).
- **Ce que GitHub voit** : l'adresse IP, l'heure, le `User-Agent` ; ce qu'il en fait :
  sa déclaration de confidentialité (GitHub Privacy Statement). Celvrite ne reçoit
  rien et ne garde rien.
- **Phrase proposée pour la question (U1) et le README** : « Celvrite peut vérifier au
  lancement s'il existe une nouvelle version. Il demande alors à GitHub le fichier
  latest.json de la page des versions de Celvrite : GitHub voit votre adresse IP, rien
  d'autre n'est envoyé (ni votre version, ni un identifiant). En mise à jour
  automatique, la nouvelle version est aussi téléchargée depuis GitHub, puis sa
  signature est vérifiée. »
- **Page Vie privée du site** : les mêmes faits, avec l'adresse exacte, les deux
  en-têtes, et « aucune autre connexion n'est faite par Celvrite ».

## 5. Le premier saut, et l'essai avant la 0.6.0

- La **0.5.0 n'a pas le module** : elle ne vérifie rien. Passer de la 0.5.0 à la 0.5.1
  se fait **à la main**, comme aujourd'hui (installateur par-dessus). La question U1
  apparaît au premier lancement de la 0.5.1.
- La **première mise à jour automatique** sera de la 0.5.1 vers la version suivante.
  Il faut l'avoir essayée **avant** de publier cette suivante.

**Essai proposé (décision 10), sans rien publier pour les utilisateurs** :

1. EsyrisX crée un dépôt d'essai à part (par exemple `EsyrisX/celvrite-essai-maj`),
   et y pose un environnement `release` avec une **clé d'essai** (pas la vraie).
2. La CI y construit une « 0.5.1 d'essai » dont `tauri.conf.json` vise
   `…/celvrite-essai-maj/releases/latest/download/latest.json` et porte la clé
   publique d'essai (seules différences avec la vraie 0.5.1, par `--config`).
3. EsyrisX l'installe sur Windows (NSIS), sous Linux (AppImage) et si possible macOS,
   choisit « Mettre à jour automatiquement ».
4. On publie dans ce dépôt une « 0.5.2 d'essai » (même chemin, même clé d'essai).
5. On lance la 0.5.1 d'essai : bandeau, téléchargement, « Mettre à jour et
   redémarrer » (avec un document non enregistré, pour la question de fermeture),
   puis la 0.5.2 d'essai s'ouvre. On essaie aussi : « Me prévenir seulement »,
   « Ignorer cette version », hors ligne, fichier `latest.json` faux, signature
   fausse (installateur remplacé à la main dans la release d'essai).
6. Les installations d'essai ne peuvent jamais recevoir une vraie mise à jour (autre
   adresse, autre clé), et les vraies installations ne voient jamais le dépôt d'essai.

En plus, dans le dépôt, un test Rust automatique pourra reprendre l'essai de
l'annexe A (application simulée par `tauri::test`, serveur local, signatures d'une
clé de test créée pendant le test) : trouvé, falsifié, version mentie, même version,
hors ligne.

## 6. Découpage proposé

1. **Étape 1** : cette étude (fait).
2. **Étape 2, cœur Rust, rien de visible** : module épinglé (TLS par système),
   `update.rs` (vérification, téléchargement, installation, redémarrage), réglage lu
   par Rust seulement après accord, journal ; aucune permission front ; tests avec
   serveur local et clé de test ; clé publique **d'essai** dans la configuration
   jusqu'à ce qu'EsyrisX donne la vraie.
3. **Étape 3, interface** : question du premier lancement (U1), réglage dans les
   Paramètres, bandeaux (U3, U4), « Mettre à jour et redémarrer » par le chemin de la
   fermeture de fenêtre (questions habituelles, règle 5), `.deb`, `.rpm` et MSI
   (U5, décision 5), textes français et anglais, recette Windows.
4. **Étape 4, publication** : `createUpdaterArtifacts`, environnement `release`,
   clé jetable pour les essais à blanc, noms stables du `.app.tar.gz`, script
   `update-manifest.mjs` et ses contrôles (tests qui introduisent les fautes), vraie
   clé publique (donnée par EsyrisX).
5. **Étape 5, essai de bout en bout** : dépôt d'essai (chapitre 5), par EsyrisX.
6. **Étape 6, sortie** : version 0.5.1, CHANGELOG, notes (avec la phrase du premier
   saut à la main), README (section « Updates and privacy »), page Vie privée du site.

## 7. Décisions pour EsyrisX

1. **Module** : `tauri-plugin-updater` 2.14.1, épinglé exactement. _Recommandé._
2. **TLS** : rustls sous Linux, TLS du système sous Windows et macOS (`native-tls`) ;
   garde le contrôle Windows local et ne demande aucune bibliothèque de plus sous
   Linux. Autre choix : fonctions par défaut partout, contrôle Windows seulement en CI.
   _Recommandé : par système._
3. **Aucune permission front** : tout par nos commandes Rust. _Recommandé._
4. **`requireSignedVersion: true`** dès la 0.5.1. _Recommandé._
5. **MSI** : les traiter comme `.deb` et `.rpm` (prévenir seulement), à cause de l'UAC
   et des deux langues. Autre choix : mise à jour par le MSI anglais pour tous.
   _Recommandé : prévenir seulement, et la question le dit (comme U5)._
6. **Fichiers de la release** : ajouter `Celvrite-macos-universal.app.tar.gz` et
   `latest.json` ; ne pas joindre les `.sig` (leur contenu est dans `latest.json`) ;
   garder `linux-x86_64-deb` et `-rpm` dans `latest.json` pour que ces paquets
   puissent être prévenus. _Recommandé._
7. **Secrets** : environnement `release` limité aux étiquettes `v*`, clé jetable pour
   les essais à blanc. Autre choix : secrets du dépôt (lisibles aussi par un essai à
   blanc). _Recommandé : environnement._
8. **Délai et attente** : vérification 5 s après l'affichage de la fenêtre, attente
   de 15 s au plus, aucune nouvelle tentative (U2). _Recommandé._
9. **Texte de la question U1** : celui du chapitre 4, à relire par EsyrisX (et sa
   traduction anglaise). _À valider._
10. **Essai avant la 0.6.0** : dépôt d'essai et clé d'essai (chapitre 5), plus le test
    Rust automatique. _Recommandé._
11. **Erreur pendant l'installation** (après le clic : fichier non remplaçable, UAC
    refusé...) : message clair et lien vers la page de la release, Celvrite continue.
    U2 (silence) ne vaut que pour la vérification. _Recommandé._
12. **« Ignorer cette version »** : retenu dans les réglages (numéro de version) ; une
    version plus récente que celle ignorée est de nouveau annoncée. _Recommandé._
13. **Documents ouverts au moment de « Mettre à jour et redémarrer »** : même chemin
    que la fermeture de la fenêtre (une question par document modifié, « Annuler »
    annule la mise à jour) ; sous Windows, l'installation n'est lancée qu'après
    (l'arrêt par `exit(0)` ne pose aucune question). _Recommandé._

## Annexe A : essais

Tous dans une copie de travail hors du dépôt (`git worktree add --detach /tmp/…`),
supprimée ensuite. Sorties abrégées.

### A.1 Versions

```
$ cargo info tauri-plugin-updater          # crates.io
version: 3.0.0-alpha.3, rust-version: 1.95
$ (API crates.io) versions stables récentes
2.14.1 2026-10-28  rust 1.90
2.14.0 2026-10-14
2.13.3 2026-10-10
$ npm view @tauri-apps/plugin-updater versions   # dernières hors alpha
['2.13.2', '2.13.3', '2.14.0', '2.14.1']
```

### A.2 Clé d'essai et signature

```
$ npx tauri signer generate --ci -p <mot de passe d'essai> -w /tmp/…/celvrite.key
Private: /tmp/…/celvrite.key (Keep it secret!)
Public: /tmp/…/celvrite.key.pub
$ base64 -d celvrite.key.pub
untrusted comment: minisign public key: 0E56E5580E089E16
RWQWnggOWOVWDse7SnUUoaMjv2LdOO8AQz8hBnocrFSFpnzKNvZWK/rU
$ base64 -d celvrite.key | head -1
untrusted comment: rsign encrypted secret key
$ TAURI_SIGNING_PRIVATE_KEY_PASSWORD=… npx tauri signer sign --app-version 0.5.2 -f celvrite.key Celvrite-linux-amd64.AppImage
$ base64 -d Celvrite-linux-amd64.AppImage.sig | sed -n 3p
trusted comment: timestamp:1798560627	file:Celvrite-linux-amd64.AppImage	version:0.5.2
```

(Clé d'essai détruite ensuite ; ce n'est pas celle de Celvrite.)

### A.3 Taille et glibc

```
$ cargo build --release --locked --features tauri/custom-protocol     # v0.5.0
11526520
$ (copie avec tauri-plugin-updater = "=2.14.1" et .plugin(...Builder::new().build()))
13405592
$ objdump -T celvrite | (non faibles) | plus haute
GLIBC_2.34
$ (sans la fonction zip)
13321240
```

### A.4 Contrôle Windows local

```
$ cargo check --target x86_64-pc-windows-msvc          # fonctions par défaut
error: failed to run custom build command for `ring v0.17.14`
  error occurred in cc-rs: failed to find tool "lib.exe"
$ CC_x86_64_pc_windows_msvc=clang-cl AR_x86_64_pc_windows_msvc=llvm-lib cargo clippy …
fatal error: 'assert.h' file not found
$ (rustls-tls sous Linux, native-tls ailleurs)
$ cargo clippy --target x86_64-pc-windows-msvc --all-targets
Finished
$ cargo tree --target x86_64-pc-windows-msvc -i ring
error: package ID specification `ring` did not match any packages
```

### A.5 Module contre un serveur local

Test Rust jetable : application simulée (`tauri::test::mock_builder`, version
0.5.1), module configuré sur `http://127.0.0.1:47820/latest.json`
(`dangerousInsecureTransportProtocol` pour l'essai seulement), `check()` puis
`download()`. Serveur Python qui note chaque requête et ses en-têtes. Fausse mise à
jour de 300 000 octets signée pour la version 0.5.2.

```
== normal (latest.json annonce 0.5.2)
mise à jour trouvée : 0.5.2 (actuelle 0.5.1)
téléchargé et signature vérifiée : 300000 octets
== falsifie (un octet changé après signature)
téléchargement refusé : The signature verification failed
== version-mentie (annonce 0.5.3, signature faite pour 0.5.2 ; requireSignedVersion)
téléchargement refusé : The update was signed for version 0.5.2 but the update endpoint
announced version 0.5.3. […]
== (même cas sans requireSignedVersion : même refus)
== meme-version (annonce 0.5.1)
aucune mise à jour
== autre-systeme (aucune entrée pour Linux)
vérification en erreur : None of the fallback platforms `["linux-x86_64"]` were found […]
== hors ligne (serveur arrêté)
vérification en erreur : error sending request for url (http://127.0.0.1:47820/latest.json)

requêtes reçues (scénario normal) :
GET /latest.json HTTP/1.1
  accept: application/json
  user-agent: tauri-plugin-updater/2.14.1
  host: 127.0.0.1:47820
GET /Celvrite-linux-amd64.AppImage HTTP/1.1
  accept: application/octet-stream
  user-agent: tauri-plugin-updater/2.14.1
  host: 127.0.0.1:47820
```

Limite : dans l'essai, le binaire n'est pas marqué par le bundler (« bundle type ») ;
le module n'y cherche que `linux-x86_64`. Une vraie installation cherche d'abord
`linux-x86_64-appimage`, `-deb` ou `-rpm`.

### A.6 Paquets Linux signés par `tauri build`

```
$ TAURI_SIGNING_PRIVATE_KEY=… TAURI_SIGNING_PRIVATE_KEY_PASSWORD=… \
  npx tauri build --bundles deb,rpm,appimage --config conf-maj.json
  Info Patching …/celvrite with bundle type information: deb
  Info Patching …/celvrite with bundle type information: rpm
  Info Patching …/celvrite with bundle type information: appimage
Finished 3 updater signatures at:
  …/Celvrite_0.5.0_amd64.deb.sig
  …/Celvrite-0.5.0-1.x86_64.rpm.sig
  …/Celvrite_0.5.0_amd64.AppImage.sig
$ (commentaires de confiance)
trusted comment: timestamp:1798561683	file:Celvrite_0.5.0_amd64.deb	version:0.5.0
trusted comment: timestamp:1798561683	file:Celvrite-0.5.0-1.x86_64.rpm	version:0.5.0
trusted comment: timestamp:1798561683	file:Celvrite_0.5.0_amd64.AppImage	version:0.5.0
```

### A.7 Nom stable et signature

Le vrai AppImage (86 403 576 octets), servi sous `Celvrite-linux-amd64.AppImage` avec
sa signature, application d'essai en 0.4.9 :

```
mise à jour trouvée : 0.5.0 (actuelle 0.4.9)
téléchargé et signature vérifiée : 86403576 octets
```

### A.8 GitHub

```
$ curl -sSI -A "tauri-plugin-updater/2.14.1" \
  https://github.com/EsyrisX/Celvrite/releases/latest/download/SHA256SUMS.txt
HTTP/1.1 302 Found
Location: https://github.com/EsyrisX/Celvrite/releases/download/v0.5.0/SHA256SUMS.txt
Set-Cookie: _gh_sess=… ; _octo=… ; logged_in=no
$ curl -sSI https://github.com/EsyrisX/Celvrite/releases/download/v0.5.0/SHA256SUMS.txt
HTTP/1.1 302 Found
Location: https://release-assets.githubusercontent.com/… (adresse signée)
$ curl -sSI …/releases/latest/download/latest.json
HTTP/1.1 302 Found
Location: https://github.com/EsyrisX/Celvrite/releases/download/v0.5.0/latest.json
$ cargo tree -e features -i reqwest | grep -c cookie
0
```

```
$ curl -sS -o /dev/null -w "%{http_code} %{url_effective}" -L \
  https://github.com/EsyrisX/Celvrite/releases/latest/download/latest.json
404 https://github.com/EsyrisX/Celvrite/releases/download/v0.5.0/latest.json
```

La 0.5.0 n'a pas de `latest.json` : GitHub répond 404. C'est ce que verra une 0.5.1
tant qu'aucune release publiée n'en a ; le module le traite comme une erreur
(journal seulement, U2).
