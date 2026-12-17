# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape H et de
l'étape 1 de la phase 5, le 17/12/2026.

## État actuel

- Base : `origin/main` = `029988d` (étiquette `phase-4-validated`). **Phase 4 validée**
  (recette Windows du 16/12/2026 ; 4.42 conforme avec des fichiers de test corrects).
- **Étape H** (clôture de la phase 4) et **étape 1 de la phase 5** (5.1 coloration du
  code, 5.2 formules) livrées, en attente de revue, de CI et de recette.
- **Ne pas commencer les étapes 2 et 3 de la phase 5** sans la validation de Jonathan
  (proposition ci-dessous).
- Commits : `docs(H1)`, `test(H2)`, `fix(H3)`, `fix(H4)`, `feat(5.1)`, `feat(5.2)`,
  `docs(phase 5, étape 1)`.
- Livraison : `marklite-phase5-etape-1-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : 799 tests TS + 1 mesure ignorée, 59 tests Rust (dont lecture seule, exécutés hors root), clippy (Linux et cible Windows), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (en attente d'envoi)                                                                                                                       |
| Compilation (CI, 3 systèmes)                 | non exécuté (en attente d'envoi) ; compilation Linux locale réussie                                                                                    |
| Recette manuelle Windows                     | non faite (étape H et étape 1 de la phase 5)                                                                                                           |

Vérifié dans l'application compilée sous Linux (WebDriver, pas une recette) : formules
rendues avec les polices KaTeX, aucune violation de CSP (une police intégrée en
`data:` était bloquée : corrigé dans `vite.config.ts`), coloration en clair et en
sombre, formule invalide affichée en erreur.

## Ce que l'étape 1 de la phase 5 a ajouté

- 5.1 `editor/rich-code.ts` (décorations, `codeBlockWithMeta`), `code-languages.ts`,
  `lowlight-core.ts` ; couleurs `--ml-hl-*` dans les trois blocs de thème.
- 5.2 `editor/math-markdown.ts` (lecture, écriture, règle Pandoc),
  `editor/rich-math.ts` (schéma, rendu KaTeX par lots, édition, commande) ; `math`
  retiré de `risks.ts` ; fixtures 13 (formules) et 14 (code).
- `scripts/check-bundle.mjs` étendu ; `tests/import-boundaries.test.ts` ;
  `tests/perf-rich-content-dom.test.ts` (mesures dans `ROADMAP.md`).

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

- `tests/fixtures/13-math.md` et `14-code.md` : ouvrir, passer en formaté, revenir en
  brut, enregistrer : fichier identique. Puis taper un mot en formaté, enregistrer :
  formules et blocs inchangés (comparer à `13-math.rich.md`, `14-code.rich.md`).
- Thème sombre : couleurs des formules et du code lisibles.
- Clic sur une formule, modification, Entrée ; Échap ; bouton « Formule » en formaté.
- Une formule invalide (`$\frac{a$`) s'affiche en rouge sans casser le document.
- Premier passage en formaté avec des formules : la source s'affiche un instant, la
  saisie n'est jamais bloquée.
- H3 : mode par défaut « Formaté », relancer, ouvrir un fichier ordinaire : formaté.
- H4 : journal sans guillemets autour de `formaté`, lignes dans l'ordre.

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée.
- Édition d'un lien existant : non demandée, notée en limite.
- Curseur placé avant un « . » final au retour en mode formaté (ancre D1 / E1) :
  correction ou limite documentée.

## Étapes 2 et 3 de la phase 5 : proposition (à valider, aucun code)

Étape 2, Mermaid et tableaux avancés :

- Mermaid (MIT), `import()` au premier bloc ` ```mermaid ` en mode formaté ;
  `securityLevel: "strict"`, `startOnLoad: false`, `htmlLabels: false` (textes en SVG,
  pas de HTML dans `foreignObject`). **Isolation** : le SVG produit n'est jamais inséré
  dans la page ; il est affiché par `<img src="data:image/svg+xml;base64,...">`. Un SVG
  chargé comme image n'exécute aucun script, ne charge rien et ne voit ni le DOM ni le
  CSS de l'application ; `data:` est déjà permis par `img-src` (CSP inchangée). Le bloc
  reste un bloc de code éditable, l'aperçu s'affiche dessous (rendu différé de 300 ms
  après la dernière frappe) ; erreur de syntaxe : message sous le bloc. Thème Mermaid
  clair ou sombre selon le nôtre. Mode brut inchangé. À vérifier en premier : que
  Mermaid n'exige pas `unsafe-eval` (sinon, arrêt et question).
- Tableaux, existant : insertion (lignes, colonnes ; deux modes), ajout et
  suppression de lignes et colonnes en formaté (phase 3), alignements conservés à la
  lecture, navigation Tab / Maj+Tab et Ctrl+] / Ctrl+[, Entrée pour sortir (Milkdown,
  preset GFM), commandes de déplacement de ligne et de colonne présentes dans Milkdown
  mais non exposées. Manque : alignement des colonnes (gauche, centre, droite, aucun ;
  boutons et menu), raccourcis d'ajout et de suppression, nouvelle ligne avec Tab dans
  la dernière cellule, déplacement de ligne et de colonne, test de fidélité des
  cellules avec `\|` et des cellules vides, mise en forme d'un tableau en mode brut
  (colonnes alignées) à trancher. Toujours un tableau GFM valide (tests de la phase 3
  étendus).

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
  chargement à la demande » et « Pièges connus » (règle des formules commune à trois
  endroits, écriture du texte enveloppée, polices jamais en `data:`).
- `ROADMAP.md` : phase 5 (étape 1, limites, proposition pour les étapes 2 et 3).
