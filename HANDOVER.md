# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1 bis de la
phase 5, le 17/12/2026.

## État actuel

- Base : `origin/main` = `029988d` (étiquette `phase-4-validated`). **Phase 4 validée.**
- Phase 5 : étape H, étape 1 (5.1 coloration du code, 5.2 formules ; CI verte sur la
  branche `revue`) et **étape 1 bis** (I1, I2 : `\$` de l'auteur conservés) livrées,
  en attente de revue et de recette.
- **Ne pas commencer l'étape 2** avant la validation de l'étape 1 bis par Jonathan.
  Ses décisions pour les étapes 2 et 3 sont dans `ROADMAP.md` (phase 5).
- Commits depuis `origin/main` : `docs(H1)`, `test(H2)`, `fix(H3)`, `fix(H4)`,
  `feat(5.1)`, `feat(5.2)`, `docs(phase 5, étape 1)`, `fix(I1)`, `docs(I2)`,
  `docs(phase 5, étape 1 bis)`.
- Livraison : `marklite-phase5-etape-1bis-<hash>.bundle` (`origin/main..main`, donc
  avec les commits de l'étape 1). Le développeur ne pousse jamais sur GitHub et ne
  crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tests automatisés (local, Linux)             | réussi : 822 tests TS + 1 mesure ignorée, 59 tests Rust (dont lecture seule, exécutés hors root), clippy (Linux et cible Windows), fmt, `check-bundle` |
| Tests automatisés (CI Linux, Windows, macOS) | étape 1 : réussi (branche `revue`) ; étape 1 bis : non exécuté                                                                                         |
| Compilation (CI, 3 systèmes)                 | étape 1 : réussi (branche `revue`) ; étape 1 bis : non exécuté                                                                                         |
| Recette manuelle Windows                     | non faite (phase 5)                                                                                                                                    |

## Ce que l'étape 1 bis a changé (I1, I2)

- `editor/dollar-text.ts` (nouveau) : lecture (`markAuthoredDollars`, alignement
  texte / source par positions, `\$` et entités), écriture (`decideDollarEscapes`,
  par paragraphe : balayage Pandoc pour les `$` tapés, relecture simulée de
  micromark pour tous, ouvrant seulement, jusqu'à stabilité).
- `rich-math.ts` : marque invisible `marklite_dollar` (`escaped`, non inclusive).
- `math-markdown.ts` : `$` ouvrant d'une fausse formule = `$` de l'auteur ;
  `withDollarEscapeRules` enveloppe la règle `root` (remplace l'ancienne enveloppe de
  `text`) ; `mdast-util-to-markdown` passe en dépendance (même version, 2.2.6).
- Tests : `tests/dollar-escapes-dom.test.ts` (12 échecs avant la correction) ; helper
  `posOf` de `rich-commands-dom.test.ts` adapté (un `$` marqué coupe le nœud texte).
- Fixture 13 : `\$5` conservé. `tests/fixtures/README.md` : normalisations mises à jour.
- Constat hors I1, antérieur : `$` dans le texte d'un lien (voir limites, `ROADMAP.md`).

## Ce que l'étape 1 de la phase 5 a ajouté

- 5.1 `editor/rich-code.ts`, `code-languages.ts`, `lowlight-core.ts`.
- 5.2 `editor/math-markdown.ts`, `editor/rich-math.ts` ; `math` retiré de `risks.ts` ;
  fixtures 13 et 14 ; `check-bundle.mjs` étendu ; tests d'imports et de performance.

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

- I1 : ouvrir un fichier contenant `\$5 et $x$`, `\$x \$y`, `Prix : 5 $ et 10 $.`,
  passer en formaté, taper un mot ailleurs, enregistrer : les `\` sont tous là, aucun
  n'est ajouté.
- I1 : en formaté, taper « $5 et » devant une formule `$x$` : enregistré `\$5 et $x$`.
- `tests/fixtures/13-math.md` et `14-code.md` : aller-retour sans édition identique ;
  avec édition, comparer à `13-math.rich.md`, `14-code.rich.md`.
- Thème sombre, édition d'une formule (clic, Entrée, Échap), formule invalide en
  rouge, bouton « Formule ».
- H3 et H4 (voir la recette de l'étape 1).

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée.
- Édition d'un lien existant : non demandée, notée en limite.
- Curseur placé avant un « . » final au retour en mode formaté (ancre D1 / E1) :
  correction ou limite documentée.

## Étapes 2 et 3 de la phase 5 : proposition et décisions

Décisions de Jonathan du 17/12/2026 (aussi dans `ROADMAP.md`) : images distantes
bloquées par la CSP (réglage éventuel plus tard) ; `.md` déposé ouvert dans un onglet
(mécanisme de la phase 6) ; image locale 20 Mo maximum, extension et signature
vérifiées, UNC refusés, absolus et `file:///` acceptés avec les mêmes contrôles ;
`blob:` ajouté à `img-src` à l'étape 3 seulement. Proposition d'origine :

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
  chargement à la demande » et « Pièges connus » (règle des formules commune à
  `isValidInlineFormula` et `markliteRereadPass`, règles d'écriture enveloppées,
  `$` marqués sur deux nœuds texte, polices jamais en `data:`).
- `ROADMAP.md` : phase 5 (étapes 1 et 1 bis, limites, décisions pour les étapes 2 et 3).
