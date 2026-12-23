# Signature des installateurs Windows par SignPath Foundation

Document de travail pour EsyrisX (préparé pour la 0.1.2, mis à jour pour la 0.2.0 et
le nom Celvrite). Rien n'est signé pour l'instant : il prépare la demande au
programme gratuit de SignPath Foundation pour les projets open source, et liste ce
qu'il faudra changer une fois la demande acceptée.

Conditions relues sur <https://signpath.org/terms> le 23/12/2026. Elles peuvent
changer : les relire au moment de remplir le formulaire.

## Conditions et état dans le dépôt

| N°  | Condition de SignPath Foundation                                                                                        | Où c'est rempli / ce qu'il reste à faire                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Aucun logiciel malveillant ni programme indésirable                                                                     | Code source ouvert ; aucune fonction réseau (README, « Privacy », vérifié par `tests/privacy.test.ts`).                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2   | Tous les composants sous licence approuvée par l'OSI, sans double licence commerciale                                   | Celvrite : MIT (`LICENSE`). Dépendances : MIT, Apache-2.0, BSD, ISC, MPL-2.0, Zlib, Unicode-3.0, BSL-1.0, Unlicense, OFL-1.1 (polices de KaTeX) : voir `THIRD-PARTY-NOTICES.md`. **Point à signaler : la crate `notify` 9.0.1 (surveillance des fichiers) est sous CC0-1.0 seule**, licence que l'OSI n'a pas approuvée. À mentionner dans la demande ; si SignPath la refuse, il faudrait remplacer `notify` (changement de code, à décider). Le nom et le logo réservés (`assets/brand/TRADEMARKS.md`) ne touchent pas à la licence du code. |
| 3   | Aucun composant propriétaire (bibliothèques système permises)                                                           | Aucun. WebView2 (Windows) est un composant du système.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 4   | Projet maintenu, déjà publié sous la forme à signer, fonctionnalités documentées sur la page de téléchargement          | Celvrite 0.2.0 publiée avec ses installateurs Windows avant la demande (avant : `v0.1.0` et `v0.1.1` sous l'ancien nom Velin) ; fonctionnalités dans le README et les notes de version (« What's new »).                                                                                                                                                                                                                                                                                                                                       |
| 5   | L'équipe développe le projet, possède le dépôt et ne signe que ce qu'elle construit depuis ses sources                  | Dépôt `EsyrisX/Celvrite` ; binaires construits par `release.yml` depuis ce dépôt. Les dépendances non signées incluses dans les paquets sont permises.                                                                                                                                                                                                                                                                                                                                                                                         |
| 6   | Aucune fonction pour trouver ou exploiter des failles, ou contourner des protections                                    | Aucune.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 7   | Tout transfert de données vers des systèmes non précisés : décrit, affiché à l'installation, désactivable               | Aucun transfert de données (README, « Privacy »). Seule exception décrite : l'installateur Windows télécharge WebView2 chez Microsoft s'il manque (aucune donnée envoyée).                                                                                                                                                                                                                                                                                                                                                                     |
| 8   | Aucun changement de la configuration du système sans avertissement                                                      | L'installateur associe `.md` et `.markdown` à Celvrite, sans écraser un choix existant (README, Installation). À vérifier en recette : que l'installateur l'indique assez clairement.                                                                                                                                                                                                                                                                                                                                                          |
| 9   | Désinstallation fournie si l'installation l'est                                                                         | Désinstalleurs NSIS et MSI ; README, « Uninstalling » (trois systèmes, dossiers de données).                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 10  | Double authentification pour tous les membres, sur SignPath et sur le dépôt                                             | **À faire par EsyrisX** : GitHub, Settings > Password and authentication > Two-factor authentication (application ou clé de sécurité) ; puis la même chose sur le compte SignPath dès sa création.                                                                                                                                                                                                                                                                                                                                             |
| 11  | Rôles : authors, reviewers, approvers                                                                                   | README, « Code signing policy » : les trois rôles tenus par EsyrisX.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 12  | Section ou lien « Code signing policy » sur la page d'accueil et sur les pages de téléchargement                        | README (page d'accueil du dépôt), liée depuis l'installation ; section du même titre dans les notes de chaque release (`.github/release-notes.md`).                                                                                                                                                                                                                                                                                                                                                                                            |
| 13  | Contenu : phrase d'attribution, rôles et membres, confidentialité (y compris composants tiers)                          | README : attribution, tableau des rôles, lien vers « Privacy », qui cite la web view du système. Vérifié par `tests/code-signing-policy.test.ts` et `tests/privacy.test.ts`.                                                                                                                                                                                                                                                                                                                                                                   |
| 14  | Phrase exacte : « Free code signing provided by SignPath.io, certificate by SignPath Foundation »                       | Présente dans le README, annoncée comme « planned » tant que la signature n'est pas active.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 15  | Binaires issus de constructions automatisées et vérifiables depuis le dépôt (scripts et CI compris), sans contournement | `release.yml` sur les machines de GitHub, actions épinglées par empreinte, tests avant construction, `SHA256SUMS.txt`. Aucun binaire construit sur un ordinateur personnel.                                                                                                                                                                                                                                                                                                                                                                    |
| 16  | Approbation manuelle de chaque release avant signature                                                                  | **À configurer** dans SignPath : politique de signature avec EsyrisX comme approbateur (voir plus bas).                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 17  | Nom du produit = nom du projet ; même version pour tous les fichiers d'une construction, imposée                        | `productName` « Celvrite » ; version unique vérifiée par `scripts/check-release-version.mjs` (étiquette) et `tests/brand-dom.test.ts` (quatre fichiers).                                                                                                                                                                                                                                                                                                                                                                                       |
| 18  | Aider à vérifier et analyser tout signalement                                                                           | Engagement d'EsyrisX.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## Ce qu'EsyrisX doit faire

**La demande se fait après la publication de la 0.2.0, sous le nom Celvrite** (la
0.1.2 n'a jamais été publiée) : c'est elle qui met la politique de signature
(« Code signing policy »), la confidentialité et la désinstallation sur la page
d'accueil et dans les notes de la dernière release, que SignPath vérifie
(conditions 4, 9, 12 et 13).

1. **Double authentification sur GitHub** (condition 10), avant la demande.
2. **Relire les conditions** (<https://signpath.org/terms>) puis remplir le formulaire
   de demande sur <https://signpath.org> (rubrique de candidature des projets).
   Éléments à donner :
   - projet : Celvrite, éditeur Markdown de bureau ; licence MIT ;
   - dépôt et page d'accueil : <https://github.com/EsyrisX/Celvrite> ;
   - page de téléchargement : <https://github.com/EsyrisX/Celvrite/releases> ;
   - politique de signature :
     <https://github.com/EsyrisX/Celvrite#code-signing-policy> ;
   - fichiers à signer : installateurs Windows `.exe` (NSIS) et `.msi` (deux langues),
     construits par `.github/workflows/release.yml` ;
   - équipe : EsyrisX (author, reviewer, approver), uniquement par son pseudonyme ;
   - signaler la licence CC0-1.0 de `notify` (condition 2).
3. **Une fois la demande acceptée** :
   - créer le compte SignPath (avec double authentification) et rejoindre
     l'organisation fournie par SignPath Foundation ; noter son **identifiant
     d'organisation** ;
   - relier GitHub comme système de construction de confiance (« Trusted Build
     System » GitHub.com) au projet ;
   - créer le projet (par exemple `celvrite`), une configuration d'artefact qui décrit
     les fichiers à signer (`.exe` et `.msi`), et une politique de signature (par
     exemple `release-signing`) qui demande l'approbation manuelle d'EsyrisX ;
   - créer un utilisateur CI avec le droit de soumettre, et son **jeton d'API** ;
   - ajouter ce jeton aux secrets du dépôt GitHub (Settings > Secrets and variables >
     Actions), sous le nom `SIGNPATH_API_TOKEN` ;
   - transmettre au développeur l'identifiant d'organisation et les noms (slugs) du
     projet, de la configuration d'artefact et de la politique, jamais le jeton.

## Ce qu'il faudra changer dans `release.yml` (pas maintenant)

D'après la documentation de SignPath (action GitHub
`signpath/github-action-submit-signing-request`, version 3 au 23/12/2026 ; toutes
les étapes qui mènent à la demande doivent tourner sur les machines de GitHub, ce qui
est le cas) :

- **Nouveau job `sign`**, après `build` et avant `assemble`, seulement pour une
  étiquette poussée (pas pour un essai à blanc, qui demanderait une approbation pour
  rien) :
  - récupérer l'identifiant de l'artefact Windows non signé (`artifact-id`, sortie de
    l'étape d'envoi de l'artefact du job `build`, à laquelle il faut donner un `id`) ;
  - appeler l'action SignPath, épinglée par empreinte de commit, avec `api-token`
    (`secrets.SIGNPATH_API_TOKEN`), `organization-id`, `project-slug`,
    `signing-policy-slug`, `artifact-configuration-slug`, `github-artifact-id`,
    `wait-for-completion: true` et un dossier de sortie ;
  - envoyer les fichiers signés comme nouvel artefact ; `assemble` prend alors les
    installateurs Windows signés : `SHA256SUMS.txt` porte sur eux.
- **Permissions** : `actions: read` pour le job `sign` (lecture de l'artefact).
- **Secret** : `SIGNPATH_API_TOKEN` est le premier secret autre que `GITHUB_TOKEN`.
  C'est une exception à la règle actuelle, à valider par EsyrisX ; modifier alors
  `tests/release-workflow.test.ts` (liste des secrets permis).
- **Délai d'approbation** : la demande attend l'approbation manuelle d'EsyrisX dans
  SignPath ; prévoir un délai d'attente suffisant pour le job.
- **Programme `celvrite.exe` à l'intérieur de l'installateur NSIS** : signer l'installateur
  ne signe pas le programme qu'il contient. Deux possibilités, à décider : signer
  seulement les installateurs au début ; ou signer aussi `celvrite.exe` avant
  l'empaquetage (réglage `bundle.windows.signCommand` de Tauri, qui demanderait une
  seconde demande de signature par version). Le `.msi` peut être signé tel quel.
- **Documents** : dans le README et les notes de version, remplacer « planned » par
  l'état réel (installateurs Windows signés à partir de telle version) ; adapter
  `tests/code-signing-policy.test.ts` ; entrée du CHANGELOG ; vérifier en recette
  l'éditeur affiché par Windows (« SignPath Foundation ») et l'avertissement
  SmartScreen, qui peut rester un temps (réputation).
