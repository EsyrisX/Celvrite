# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 2 de la phase 5,
le 17/12/2026.

## État actuel

- Base : `origin/main` = `443c299`. Phase 4 validée ; phase 5, étapes H, 1 et 1 bis
  validées (recette Windows du 17/12/2026, cas 5.1 à 5.14).
- **Étape 2** (5.3 diagrammes Mermaid, 5.4 tableaux) livrée, en attente de revue, de
  CI et de recette.
- **Ne pas commencer l'étape 3** (images locales, glisser-déposer) sans la validation
  de Jonathan. Ses décisions sont dans `ROADMAP.md` (« Étape 3 : décisions »).
- Commits depuis `origin/main` : `feat(5.3)`, `test(5.3)` (règle de lint du test des
  frontières d'import, oubliée dans `feat(5.3)`), `feat(5.4)`, `docs(phase 5, étape 2)`.
- Livraison : `marklite-phase5-etape-2-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : 873 tests TS + 1 mesure ignorée, 59 tests Rust (dont lecture seule, exécutés hors root), clippy (Linux et cible Windows), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (étape 2)                                                                                                                                  |
| Compilation (CI, 3 systèmes)                 | non exécuté (étape 2) ; compilation Linux locale réussie                                                                                               |
| Recette manuelle Windows                     | non faite (étape 2)                                                                                                                                    |

Vérifié dans l'application compilée sous Linux (WebDriver, pas une recette) : trois
diagrammes affichés en images avec leur texte, en clair et en sombre, diagramme
invalide signalé, aucune violation de CSP, aucun SVG ni élément ajouté à la page. Non
vérifié dans l'application : raccourcis de tableau et Tab (événements simulés en
jsdom seulement).

## Ce que l'étape 2 a ajouté

- 5.3 `editor/mermaid-render.ts` (seul importateur de Mermaid, `import()` seulement),
  `editor/rich-mermaid.ts` (vue de tous les blocs de code : image pour `mermaid`, rendu
  du schéma pour les autres ; file de rendu ; édition ; sélection du bloc) ; commande
  « Diagramme » qui ouvre la source ; textes `diagram` dans `fr.ts` ; fixture 15 ;
  `check-bundle` et test des frontières d'import étendus ; tests
  `mermaid-dom`, `mermaid-lazy-dom`, `perf-mermaid-dom`. Dépendance : `mermaid` 13.0.0.
- 5.4 `editor/rich-table.ts` (schémas `table` et `table_row` étendus, commandes,
  clavier) ; commande `tableAlign` et `ActiveState.tableAlign` (`types.ts`) ; trois
  boutons d'alignement ; raccourcis dans les infobulles ; fixture 16 ; test
  `table-dom`. Correction : ligne vide ajoutée dans un tableau d'en-tête seul.
- Changements de tests existants, voulus : `code-highlight-dom` (le bloc `mermaid`
  est maintenant un diagramme), `rich-commands-dom` (la dernière ligne de données se
  supprime), `format-toolbar-dom` (26 boutons).

## Journal de diagnostic : où le trouver

- **Windows** : `%LOCALAPPDATA%\io.github.marklite\logs\marklite.log` (coller ce
  chemin dans la barre d'adresse de l'Explorateur). Jusqu'à 3 fichiers de 1 Mo
  (les plus anciens portent la date dans leur nom).
- Linux : `~/.local/share/io.github.marklite/logs/` ; macOS :
  `~/Library/Logs/io.github.marklite/`.
- Contenu : décisions seulement (modes, tailles, risques détectés, chemins), jamais
  le texte des documents. Pour 4.42, les lignes utiles sont `onglets.ouvrir`
  (`reuse`, `tabMode`), `onglets.ouvrir.déjà-ouvert`, `mode.prepareForContent`
  (`wantsRich`, `risks`, `tooLarge`, `decision`) et `mode.message.ouvert-en-brut`.

## Points à vérifier en recette (suggestions pour la supervision)

- `tests/fixtures/15-mermaid.md` : formaté, diagrammes affichés avec leur texte
  (clair, sombre, changement de thème), diagramme invalide avec sa source et son
  message, bloc vide. Revenir en brut, enregistrer : fichier identique. Taper un mot
  en formaté, enregistrer : comparer à `15-mermaid.rich.md`.
- Clic sur un diagramme : source ; Ctrl+Entrée, Échap ; bouton « Diagramme ».
- Mémoire et fluidité avec une trentaine de diagrammes (défilement, saisie).
- `tests/fixtures/16-tables.md` : boutons ⇤ ⇔ ⇥, raccourcis Ctrl+Maj+Entrée,
  Ctrl+Maj+Retour arrière, Ctrl+Alt+Entrée, Ctrl+Alt+Retour arrière (clavier AZERTY :
  Ctrl+Alt est aussi AltGr), Tab dans la dernière cellule, `|` tapé dans une cellule ;
  tableau d'en-tête seul : taper dans l'en-tête, enregistrer, aucune ligne ajoutée.
- Lecteur d'écran : texte alternatif des diagrammes.

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée.
- Édition d'un lien existant : non demandée, notée en limite.
- Curseur placé avant un « . » final au retour en mode formaté (ancre D1 / E1) :
  correction ou limite documentée.

## Étape 3 de la phase 5 : proposition et décisions

Décisions de Jonathan du 17/12/2026 (aussi dans `ROADMAP.md`) : images distantes
bloquées par la CSP (réglage éventuel plus tard) ; `.md` déposé ouvert dans un onglet
(mécanisme de la phase 6) ; image locale 20 Mo maximum, extension et signature
vérifiées, UNC refusés, absolus et `file:///` acceptés avec les mêmes contrôles ;
`blob:` ajouté à `img-src` à l'étape 3 seulement. Proposition d'origine :

Étape 3, images locales et glisser-déposer :

- D'accord avec la recommandation : pas de protocole `asset` ouvert. Commande Rust
  `read_image(docId, src)` : chemin résolu depuis le dossier du document (registre,
  comme `save_file`), extensions d'image seulement, contenu vérifié (signature du
  format, pas seulement l'extension), taille maximale (20 Mo, à trancher), liens
  symboliques résolus. Renvoie les octets et le type ; le front les affiche par une URL
  `blob:` (libérée à la fermeture de l'onglet). **Changement de CSP nécessaire** :
  ajouter `blob:` à `img-src` (justifié dans `ARCHITECTURE.md`, à valider) ; sinon
  `data:`, déjà permis mais lourd pour de grandes images.
- Chemins absolus et `file:///` : acceptés (MarkLite les écrit lui-même pour une
  image sur un autre lecteur), avec les mêmes contrôles. **Refusés** : chemins UNC
  (`\\serveur\partage`, `\\?\UNC\...`) et chemins de périphérique (`\\.\`) :
  sous Windows, lire un chemin réseau peut envoyer l'identité de l'utilisateur au
  serveur (fuite d'empreinte NTLM) ; une image d'un document ne doit pas le
  déclencher. Image introuvable ou refusée : cadre avec le texte alternatif et la raison.
- Images distantes : toujours bloquées par la CSP (vie privée) ; cadre « image distante
  non affichée » avec l'adresse. Réglage plus tard : à trancher.
- Glisser-déposer : Rust reçoit le dépôt (événement de fenêtre), garde les chemins
  sous un identifiant (comme les fichiers récents) et n'envoie au front que les noms ;
  le front demande `insert_dropped_image(docId, dropId)`, qui renvoie la chaîne à
  insérer (même calcul que `choose_image`). Le front ne voit ni n'envoie aucun chemin.
- `.md` déposé : à trancher. Recommandation : l'ouvrir dans un onglet dès l'étape 3
  (Rust a obtenu le chemin lui-même et l'inscrit au registre, comme pour « Ouvrir ») ;
  c'est le même mécanisme que l'ouverture par double-clic de la phase 6.

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo check --target x86_64-pc-windows-msvc --tests   # compile les tests #[cfg(windows)]
RANDOM_SEED=7 RANDOM_OPS=2000 pnpm vitest run tests/workspace-random-dom.test.ts   # autre graine
CI=1 pnpm test                                    # tests de performance avec la marge de la CI
git fetch origin +refs/heads/revue:refs/remotes/origin/revue   # branche revue
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
(`target/debug/deps/marklite_lib-*`) avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : sections « Onglets (phase 4) », « Phase 5 : contenu riche,
  chargement à la demande », « Phase 5, étape 2 » et « Pièges connus » (formules,
  `$` marqués, Mermaid jamais inséré dans la page, vue commune des blocs de code,
  ligne d'attente des tableaux).
- `ROADMAP.md` : phase 5 (étapes 1, 1 bis et 2, limites, décisions pour l'étape 3).
