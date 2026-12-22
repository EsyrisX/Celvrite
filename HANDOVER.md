# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 3 de la phase 6
(exports HTML et PDF, barre d'outils fixe), le 22/12/2026.

## État actuel

- Base : `origin/main` = `0bb3aab` (phase 6, étapes 1, 2, 2 bis et 2 ter validées par la
  recette Windows du 22/12/2026, cas 6.1 à 6.40 ; Rust 1.100.1 figé par
  `rust-toolchain.toml`).
- **Phase 6, étape 3** livrée (dernière étape de la phase 6 : **phase terminée côté
  développement**), en attente de revue, de CI et de recette :
  - `fix(6.15)` : course de `disk_state` (version relevée avant la lecture) ; un seul
    message quand un rechargement fait repasser en brut ;
  - `feat(6.14)` : barre d'outils à position fixe (boutons désactivés avec leur
    explication, jamais masqués selon le mode ; groupes dans un ordre fixe) ;
  - `feat(6.11, 6.12)` : base commune d'export (un commit : la base n'est utilisable
    qu'à travers un premier format) et export HTML autonome ;
  - `feat(6.13)` : export PDF par l'impression de la WebView, page dans un cadre isolé ;
  - `docs(phase 6, étape 3)` : documents, et 6.16 (aucune version 13.0.x corrective de
    Mermaid au 22/12/2026 : rester en 13.0.0).
- **Ne pas commencer la phase 7** sans la validation d'EsyrisX.
- Livraison : `marklite-phase6-etape-3-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                                                                    |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 056 tests TS + 1 mesure ignorée, 127 tests Rust (aussi exécutés hors root), clippy (Linux, cible Windows, cible macOS aarch64 en vérification de types), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (étape 3)                                                                                                                                                                                     |
| Compilation (CI, 3 systèmes)                 | non exécuté (étape 3) ; compilation Linux locale réussie                                                                                                                                                  |
| Recette manuelle Windows                     | non faite (étape 3)                                                                                                                                                                                       |

Vérifié dans l'application compilée sous Linux (WebDriver, Xvfb, xdotool ; pas une
recette) :

- 6.14 : mêmes boutons, aux mêmes positions au pixel, en brut et en formaté ; boutons de
  tableau désactivés hors tableau dans les deux modes.
- 6.12 : menu « Exporter » → « Exporter en HTML… » → vrai dialogue GTK « Exporter en
  HTML » → fichier écrit (233 Ko avec formules, image, diagramme), message « Exporté :
  … », titre de la fenêtre inchangé (document toujours « enregistré »). Ce fichier
  imprimé en PDF par Chrome (moteur de WebView2) : correct.
- 6.13 : la page à imprimer est complète dans le cadre (texte, image, diagramme, cinq
  polices KaTeX chargées), la page de l'application est intacte. **Défauts trouvés
  ainsi et corrigés avant le commit** : la garde de navigation 5.6 refusait
  `about:srcdoc` (cadre vide) → page écrite dans le document vide du cadre, sans
  navigation ; `print()` est sans effet sous WebKitGTK (même la page principale) → le
  message « fenêtre d'impression ouverte » aurait été faux → impression considérée
  lancée seulement sur `beforeprint`, sinon message qui propose l'export HTML (vu).
- **Non vérifié** : le dialogue d'impression de WebView2 (Windows) et l'impression du
  cadre seul ; macOS.

## Ce que l'étape 3 a ajouté

- Rust : `export.rs` (formats écrits par Rust, extension, écriture sans toucher au
  document) ; commande `export_file` ; `DocumentRegistry::version` et `compare_at`
  (6.15). Aucune permission ajoutée, CSP de l'application inchangée.
- Front : `src/export/` (types, formats, rendu, nettoyage, styles, polices, HTML, PDF,
  cadre d'impression), `commands/export.ts` (`ExportController`), `ui/export-menu.ts`,
  `ExportApi` (`src/ipc`) ; `markdown/image-target.ts` et `editor/katex-options.ts`
  (partagés avec le mode formaté) ; barre : groupes, `aria-disabled` + explications ;
  `FileController.reload(…, { notice })` et `ModeController.documentLoaded(lead)`
  (6.15).
- Dépendances : `remark-parse` 11.0.0, `remark-gfm` 4.0.1, `mdast-util-to-hast` 13.2.2,
  `hast-util-to-html` 9.0.7 (MIT). Rendu de l'export : 63 Ko à part ; paquet initial
  635 Ko.
- Tests : `export-html.test.ts` (pages de référence `tests/fixtures/export/` : tout le
  corpus et `trapped.md`), `export-controller-dom.test.ts`, barre (`format-toolbar-dom`),
  surveillance (`watch.rs`, `registry.rs`, `file-watch-dom`), frontières d'imports
  (seconde zone `src/export/`), contrat IPC, Rust (`export.rs`).

## Journal de diagnostic et copies de récupération

- **Journal, Windows** : `%LOCALAPPDATA%\io.github.esyrisx.velin\logs\velin.log`. Linux :
  `~/.local/share/io.github.esyrisx.velin/logs/` ; macOS : `~/Library/Logs/io.github.esyrisx.velin/`.
  Jamais de texte de document. Lignes de l'étape 3 : `export.produit format=… pertes=n`,
  `export : écrit (html)`, `export.écrit`, `export.échec` ; sous Linux, à chaque PDF,
  `navigation refusée : about` (document vide du cadre, sans effet). Et
  `surveillance : lu ou écrit par Velin pendant la vérification, ignoré` (6.15).
- **Copies de récupération** (elles contiennent le texte) : Windows
  `%APPDATA%\io.github.esyrisx.velin\recovery\`, Linux `~/.local/share/io.github.esyrisx.velin/recovery/`,
  macOS `~/Library/Application Support/io.github.esyrisx.velin/recovery/`.

## Points à vérifier en recette (suggestions pour la supervision)

- **Barre fixe (6.14)** : ouvrir un document, basculer brut / formaté plusieurs fois
  (Ctrl+E) : aucun bouton ne bouge, la seconde ligne de la barre est la même ; en brut,
  les boutons de tableau sont grisés, infobulle « Disponible en mode formaté » ; en
  formaté hors tableau, « Placez le curseur dans un tableau » ; Tab atteint un bouton
  grisé, Entrée ne fait rien ; Ctrl+B sur une commande grisée ne fait rien.
- **Export HTML** : document avec titre, liste, tableau aligné, bloc de code `js`,
  formule `$\mathbb{R}^2$` et `$$\frac{1}{2}$$`, diagramme Mermaid, image locale
  relative : « Exporter » → « Exporter en HTML… » : le dialogue s'ouvre dans le dossier
  du document, nom proposé `doc.html` ; ouvrir le fichier dans Edge **hors ligne** (mode
  avion) : tout s'affiche (formules, diagramme, image, couleurs du code) ; aucune
  requête réseau (outils de développement d'Edge, onglet Réseau) ; le titre de Velin
  n'a pas pris de « ● ».
- **Pertes** : ajouter `<b>x</b>`, `[[Page]]` et `![d](https://exemple.org/a.png)` :
  question « Export : éléments perdus ou modifiés » avec trois lignes ; « Annuler » :
  rien n'est écrit ; « Exporter quand même » : `<b>x</b>` est affiché comme du texte,
  l'image distante est remplacée par `[d]`.
- **Document piégé** : coller `tests/fixtures/export/trapped.md`, exporter, ouvrir dans
  Edge : aucune alerte, aucun cadre, les liens « direct », « entité »… sont du texte
  simple ; Ctrl+U (source) : `Content-Security-Policy` en tête, aucun `<script`.
- **Nom tapé** : dans « Exporter sous », taper `notes.md` : le fichier écrit est
  `notes.md.html` (le `.md` existant n'est pas touché) ; choisir le fichier d'un
  document ouvert dans un onglet (renommé `.html` d'abord) : refusé avec un message.
- **Document jamais enregistré** avec `![a](a.png)` : export permis, la question cite
  « Images à chemin relatif (1) ».
- **Export PDF** : « Exporter en PDF (imprimer)… » : l'aperçu d'impression de WebView2
  s'ouvre et ne montre QUE le document (pas l'interface de Velin) ; choisir
  « Microsoft Print to PDF » : PDF lisible, marges, formules avec leurs polices,
  diagramme, aucun bloc de code coupé au milieu quand il tient sur une page ; annuler
  l'aperçu : Velin reste utilisable, rien n'a changé. Si l'aperçu ne s'ouvre pas :
  le message « Impossible d'ouvrir la fenêtre d'impression… » doit s'afficher (sinon,
  défaut).
- **6.15** : document qui déconseille le mode formaté (front matter) ouvert en
  formaté sans front matter, puis front matter ajouté dans le Bloc-notes : un seul
  message, qui dit « rechargé » et la raison du passage en brut. Ctrl+S répétés vite
  pendant que le Bloc-notes a le fichier ouvert : jamais de question « modifié par un
  autre programme » pour nos propres enregistrements.

## Décisions en attente d'EsyrisX

- **HTML brut à l'export** : échappé (affiché comme du texte), comme en mode formaté.
  Alternative possible plus tard : liste blanche de balises avec `rehype-raw` +
  `rehype-sanitize` (plus fidèle, plus de code et de risques). À confirmer.
- **PDF sous Linux et macOS** : la WebView n'imprime pas ; aujourd'hui, message et
  export HTML. Alternative (phase 7 ?) : impression par Rust (`Webview::print` de Tauri)
  dans une fenêtre dédiée, sans capacité IPC, qui ne charge que la page exportée.
- **Enregistrer sans relire le disque (K3, limite)** : une modification extérieure pas
  encore vue peut être écrasée par Ctrl+S ou la sauvegarde automatique. Proposition :
  `save_entry` compare l'empreinte du disque à celle connue juste avant d'écrire et
  refuse avec un nouveau `kind`. Non fait.
- **« Décider plus tard » / « Plus tard »** (étape 2) : troisième bouton ; à valider ou
  à remplacer par un dialogue de l'application.
- Plus anciennes, toujours ouvertes : bouton par défaut de l'avertissement avant le
  mode formaté (E2) ; édition d'un lien existant ; curseur avant un « . » final.

## Commandes essentielles

Rust : la version de `rust-toolchain.toml` (1.100.1) est choisie automatiquement par
rustup, à la racine comme dans `src-tauri` (`rustc --version` pour vérifier).

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
CC_aarch64_apple_darwin=clang CFLAGS_aarch64_apple_darwin="--target=arm64-apple-macos11" \
  cargo clippy --target aarch64-apple-darwin --all-targets -- -D warnings   # types macOS seulement
UPDATE_FIXTURES=1 pnpm vitest run tests/export-html.test.ts   # régénérer les pages de référence de l'export
RANDOM_SEED=7 RANDOM_OPS=2000 pnpm vitest run tests/workspace-random-dom.test.ts
CI=1 pnpm test                                    # tests de performance avec la marge de la CI
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
`velin_lib` avec un utilisateur normal. L'instance unique sous Linux demande un bus
D-Bus de session (`dbus-run-session -- ...`).

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, Git.
- `ARCHITECTURE.md` : « Phase 6, étape 3 » (base d'export, rendu HTML, PDF et cadre
  isolé, chargement, barre fixe, course de la surveillance), « Contrat des commandes
  d'édition » (règle 6.14) et « Pièges connus » (impression des WebView, garde et
  cadres, CSS dans Vitest).
- `ROADMAP.md` : phase 6, étape 3 et ses limites (PDF selon le système) ; phase 7 à
  venir.
