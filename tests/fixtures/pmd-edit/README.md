# Fichiers de référence : modification des fichiers PMD (0.4.0)

Utilisés par les tests de `src-tauri/src/pmd_file.rs` (C4) et décrits dans
`docs/PMD-EDITION-ETUDE.md` (section 3.3). Nos propres exports, déjà dans
`tests/fixtures/pmd/`, sont lus là-bas par les mêmes tests (pas de copie).

| Dossier ou fichier | Provenance                                                                                                                                                                 | Licence                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `svg-pieges.pmd`   | fabriqué par `node scripts/pmd-edit-fixtures.mjs` : export de Celvrite (`../pmd/06-front-matter.pmd`) avec quatre images SVG malveillantes (C3, ARCHITECTURE.md) ; `svg-pieges-2.pmd` : autres vecteurs pour le nettoyage côté Rust (V1, `pmd_svg.rs`)          | celle de Celvrite (MIT) ; polices Noto, OFL 1.1                                                                                     |
| `pieges/`          | fabriqués par le même script : découpe (corps vide, ligne vide, échappements, `meta` vide, asset `utf8`, `signature`) et refus (BOM, CRLF, CR isolé, non UTF-8, `end` manquant ou suivi de données, version 1.0, en-tête PageMaker) | idem                                                                                                                                |
| `spec/`            | exemples de la spécification PMD, dépôt `portable-markdown/spec`, commit `aad68c6`, dossier `samples/` (valides) et `samples/invalid/`, copiés tels quels                   | MIT (`spec/LICENSE`) ; polices Noto intégrées, OFL 1.1 (`spec/OFL.txt`)                                                             |
| `compile/`         | `pmd compile tests/fixtures/<nom>.md compile/<nom>.pmd`, outil `pmd` de `pmd-rs` commit `d2d8b89`, le 24/12/2026 ; corpus de Celvrite (6 documents)                        | textes : Celvrite (MIT) ; polices intégrées par le compilateur, OFL 1.1                                                             |
| `layout/`          | `pmd record spec/form.pmd layout/form-record.pmd`, même outil : `form.pmd` avec sa section `layout`                                                                        | comme `spec/`                                                                                                                       |

Refaire les fichiers fabriqués (déterministe, vérifié par
`tests/pmd-edit-fixtures.test.ts`) :

```sh
node scripts/pmd-edit-fixtures.mjs
```

Refaire aussi les copies et les fichiers de l'outil (une fois, après un changement de
version de la spécification ou de `pmd`) :

```sh
PMD_BIN=/chemin/vers/pmd node scripts/pmd-edit-fixtures.mjs --outils /chemin/vers/spec
```
