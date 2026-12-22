# Velin

Éditeur Markdown de bureau léger, construit avec Tauri 2 (Rust) et TypeScript.
Anciennement « MarkLite » (nom de travail jusqu'à la phase 6).

> Projet en cours de développement (phase 1 sur 7). Le README complet arrive en phase 7.

## Prérequis

- [Rust](https://rustup.rs) stable
- Node.js 20+ et [pnpm](https://pnpm.io) 10
- Dépendances système de Tauri : voir <https://tauri.app/start/prerequisites/>
  (sous Debian/Ubuntu : `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `librsvg2-dev`,
  `libayatana-appindicator3-dev`)

## Développement

```bash
pnpm install
pnpm tauri dev      # lance l'application avec rechargement à chaud
pnpm check          # typecheck + lint + format + tests TypeScript
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings
pnpm tauri build    # binaire et installeurs dans src-tauri/target/release
```

## Fichiers : encodage et fins de ligne

- Les fichiers sont lus et écrits en **UTF-8**. Un fichier dans un autre encodage est
  refusé avec un message, plutôt que d'être ouvert et risquer d'être corrompu.
- Le **BOM** UTF-8 éventuel est conservé.
- Les fins de ligne **LF** (Linux, macOS) et **CRLF** (Windows) sont conservées. Un
  fichier qui mélange les deux est réenregistré avec le style majoritaire.
- Les **CR isolés** (ancien format Mac OS classique) sont convertis en LF au premier
  enregistrement. Le texte lui-même ne change pas.
- Chaque enregistrement est **atomique** : le fichier contient toujours soit
  l'ancienne version, soit la nouvelle, même en cas de plantage pendant l'écriture.

## Identité visuelle

Le pack d'identité de Velin a été fourni par EsyrisX pour le projet (22/12/2026). Il est
gardé dans [`assets/brand/`](assets/brand/) :

| Fichier         | Contenu                                                         |
| --------------- | --------------------------------------------------------------- |
| `icon.svg`      | Symbole seul (les deux formes, sans le mot)                     |
| `logo.svg`      | Logo complet pour fond clair (symbole et mot « Velin »)         |
| `logo-dark.svg` | Logo complet pour fond sombre                                   |
| `favicon.svg`   | Symbole sur un carré bleu nuit arrondi                          |
| `icon-1024.png` | Icône 1024 × 1024, source de toutes les icônes de l'application |

Les icônes de `src-tauri/icons/` (fenêtre, barre des tâches, `.exe`, installateurs NSIS
et MSI, macOS, Linux) sont générées à partir de `icon-1024.png` :

```bash
pnpm tauri icon assets/brand/icon-1024.png
```

(La commande crée aussi des icônes Android et iOS, inutiles ici : supprimer les dossiers
`src-tauri/icons/android` et `src-tauri/icons/ios`.)

Couleurs : bleu électrique `#3044EF`, vert menthe `#3DE7AB`, bleu nuit `#0C1930`, texte
sombre `#111827`. Le mot « Velin » des fichiers `logo*.svg` est du texte SVG dans une
police du système (DejaVu Sans, sinon Arial).

## Licence

MIT
