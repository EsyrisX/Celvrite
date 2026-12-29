# Polices des fichiers PMD

Polices intégrées par Celvrite aux fichiers PMD qu'il exporte (0.3.0, tâche P1). Un
fichier PMD doit contenir les polices de son texte (pas de police du système, voir
`docs/PMD-ETUDE.md`, section 4) : seules les faces utilisées par le document y sont
intégrées.

| Fichier                      | Face                   | Taille (octets) |
| ---------------------------- | ---------------------- | --------------: |
| `noto-serif-regular.ttf`     | Noto Serif, régulier   |         126 200 |
| `noto-serif-italic.ttf`      | Noto Serif, italique   |         135 028 |
| `noto-serif-bold.ttf`        | Noto Serif, gras       |         126 296 |
| `noto-serif-bold-italic.ttf` | Noto Serif, gras ital. |         134 924 |
| `noto-sans-mono-regular.ttf` | Noto Sans Mono         |          68 728 |

Tailles depuis la 0.5.0 (P3, décisions D9 et D10 : grec et cyrillique ajoutés), mesurées
le 29/12/2026 ; 0.3.0 à 0.4.2 : 54 244, 59 004, 54 332, 59 040 et 36 884 octets. Dans un
fichier PMD, chaque face est écrite en base64 (un tiers de plus) : un document court avec
un titre (deux faces) fait environ 342 Ko, contre 147 Ko avant.

Ce sont des **sous-ensembles** (découpés une fois, versionnés dans le dépôt) ; rien
n'est découpé à l'export. Jeu de caractères : `charset.txt` (713 caractères : latin de
base, Latin-1, latin étendu A, grec et cyrillique depuis la 0.5.0, espaces fines et
insécables, tirets, guillemets, apostrophes, points de suspension, puce, euro). Un caractère qui n'y est pas fait
refuser l'export (un fichier PMD sans le glyphe serait illisible).

## Origine

Faces **statiques** officielles de Noto, version **2.015**, version « unhinted »
(les indications de rendu à l'écran ne servent pas à la mise en page PMD), tirées des
archives des publications du dépôt
[notofonts/latin-greek-cyrillic](https://github.com/notofonts/latin-greek-cyrillic) :

| Archive                                                                                                                                      | SHA-256 de l'archive                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [`NotoSerif-v2.015.zip`](https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSerif-v2.015/NotoSerif-v2.015.zip)          | `0e9a43c8a4b94ac76f55069ed1d7385bbcaf6b99527a94deb5619e032b7e76c1` |
| [`NotoSansMono-v2.015.zip`](https://github.com/notofonts/latin-greek-cyrillic/releases/download/NotoSansMono-v2.015/NotoSansMono-v2.015.zip) | `0ae8a469e7a4bcd2be9c340c3327c8caeb8455bc28d708a70ec3a7a824b8d455` |

| Fichier d'origine (dans l'archive)                   | SHA-256                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| `NotoSerif/unhinted/ttf/NotoSerif-Regular.ttf`       | `a15cfbbc1539d707115111d672d590a3d70d4f74b4c0a315956da20ae19a14e1` |
| `NotoSerif/unhinted/ttf/NotoSerif-Italic.ttf`        | `c4b3c971741ecdb40f5a443bce754e8fe91efe761b6ea10c92be7c3597cdadc4` |
| `NotoSerif/unhinted/ttf/NotoSerif-Bold.ttf`          | `24ad531e6b05ddad8c3d89572d2c93eb86a6b74e652ce7ee3c3e171de68e84c3` |
| `NotoSerif/unhinted/ttf/NotoSerif-BoldItalic.ttf`    | `1bc4f86502eaa368718f6192bee022ea9a703d5af1c18b7d291212657b63074a` |
| `NotoSansMono/unhinted/ttf/NotoSansMono-Regular.ttf` | `b08581eed23b186c88738cebd46f40773650fbf8abc985d439a1642b6886af20` |

Les mêmes valeurs sont dans `scripts/subset-pmd-fonts.mjs` (`SOURCES`) ; un test
vérifie que ce fichier les cite toutes.

## Refaire les sous-ensembles

```sh
# 1. Télécharger les deux archives ci-dessus, puis extraire les cinq fichiers TTF
#    dans un même dossier (sans les sous-dossiers).
# 2. Découper (Node 22.18 ou plus, après pnpm install) :
node scripts/subset-pmd-fonts.mjs <dossier des cinq fichiers>
```

Le script vérifie la SHA-256 de chaque original, découpe avec `subset-font` 2.10.0
(dépendance de développement épinglée, moteur HarfBuzz), vérifie chaque face produite
(TrueType, ni variable ni en couleur, un glyphe pour chaque caractère de
`charset.txt`), puis écrit les faces et leurs empreintes dans `SHA256SUMS`.
`tests/pmd-fonts.test.ts` vérifie que les fichiers versionnés correspondent à ces
empreintes. Deux exécutions donnent les mêmes octets (vérifié).

Pour changer le jeu de caractères : modifier `charset.txt`, relancer le script, puis
regénérer les fichiers de référence de `tests/fixtures/pmd/` (`PMD_UPDATE=1`) et ceux
de `tests/fixtures/pmd-edit/` (`node scripts/pmd-edit-fixtures.mjs`), qui intègrent ces
polices.

Grec et cyrillique (P3, 0.5.0) : tous les caractères que les cinq faces dessinent dans
les blocs U+0370-U+03FF et U+0400-U+04FF (121 et 256 ; le copte U+03E2-U+03EF et les
points non attribués n'y sont pas), relevés dans les originaux avec `codePoints`
(`src/export/sfnt.ts`). Deux exécutions du script donnent les mêmes octets (vérifié le
29/12/2026).

## Licence

SIL Open Font License, version 1.1 : `OFL.txt` (copie de celui des archives, sans
modification). Copyright 2022 The Noto Project Authors. Aucun nom de police réservé.
Un document créé avec ces polices n'est pas soumis à cette licence (texte de l'OFL).
Le crédit figure dans `THIRD-PARTY-NOTICES.md` (généré par `pnpm notices`) et, en
commentaire, dans la section de style de chaque fichier PMD exporté.

## Grec et cyrillique (inclus depuis la 0.5.0)

Mesure de la 0.3.0 (23/12/2026, même outil, octets par face), qui a servi aux décisions
D9 et D10 de la 0.5.0 ; la colonne « + les deux » est exactement ce qu'a donné la
découpe de la 0.5.0 :

| Face                  | Actuel | + grec (U+0370–03FF) | + cyrillique (U+0400–04FF) | + les deux |
| --------------------- | -----: | -------------------: | -------------------------: | ---------: |
| Noto Serif régulier   | 54 244 |               81 152 |                     96 088 |    126 200 |
| Noto Serif italique   | 59 004 |               80 124 |                    113 500 |    135 028 |
| Noto Serif gras       | 54 332 |               81 288 |                     96 176 |    126 296 |
| Noto Serif gras ital. | 59 040 |               80 108 |                    113 412 |    134 924 |
| Noto Sans Mono        | 36 884 |               45 476 |                     60 092 |     68 728 |
