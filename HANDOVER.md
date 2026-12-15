# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 1a de la phase 4
(conception des onglets), le 15/12/2026.

## État actuel

- Base : `origin/main` = `f0ef7fb`, étiquette `phase-3-validated`.
- Phase en cours : **phase 4, étape 1a** : conception seulement, aucun code applicatif.
  Section « Onglets (conception) » de `ARCHITECTURE.md`, découpage 4.0 à 4.14 dans
  `ROADMAP.md`. En attente de revue : **ne pas commencer l'étape 1b (code) avant**.
- Commit de l'étape : `docs(4.0): conception des onglets et découpage de la phase 4`.
- Livraison : `marklite-phase4-etape-1a-<hash>.bundle` (`origin/main..main`). Le
  développeur ne pousse jamais sur GitHub.

## Validation

| Niveau                                       | Statut                                                                                                          |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | sans objet pour cette étape (documentation seule) ; `pnpm format:check` réussi ; dernier état testé : `f0ef7fb` |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (en attente d'envoi)                                                                                |
| Compilation (CI, 3 systèmes)                 | non exécuté (en attente d'envoi)                                                                                |
| Recette manuelle Windows                     | phase 3 : faite par Jonathan les 14 et 15/12/2026 (3.1 à 3.31 OK) ; phase 4 : non faite                         |

## Choix proposés, à confirmer à la revue

1. Une instance CodeMirror par onglet ; **une instance Milkdown partagée**, prêtée à
   l'onglet actif (≈ 9 Mo de tas JS pour 10 onglets au lieu de ≈ 40 Mo, mesure jsdom).
   Contrepartie : historique d'annulation du mode formaté perdu au changement d'onglet.
2. Référence « enregistré » ramenée au texte quand l'onglet rend Milkdown.
3. Fermeture de la fenêtre avec plusieurs onglets modifiés : **une seule question**
   (Tout enregistrer / Ne rien enregistrer / Annuler), arrêt au premier échec sans rien
   fermer.
4. Fichier déjà ouvert : comparaison par **identité de fichier** côté Rust (crate à
   choisir en 1b), réponse `alreadyOpen(docId)`.
5. Verrou d'opération **par onglet**, dialogues natifs un à la fois.
6. Onglet « Sans titre » vide et non modifié réutilisé par « Nouveau » / « Ouvrir ».
7. Paramètres (4.14) gardés dans `localStorage` (aucun chemin dedans).
8. Rechercher / remplacer en mode formaté sans regex (cahier des charges : « regex en
   mode brut »).

## Tâche suivante (après revue)

Étape 1b : 4.1 (`validateUrl` après décodage) et 4.2 (`paths.rs`), indépendantes, puis
4.3 à 4.7 dans l'ordre des dépendances.

## Décisions en attente de Jonathan

- Bouton par défaut de l'avertissement avant le mode formaté (E2) : limite acceptée.
- Édition d'un lien existant : non demandée, notée en limite.
- Curseur placé avant un « . » final au retour en mode formaté (ancre D1 / E1, signalé
  à l'étape F) : correction ou limite documentée.

## Commandes essentielles

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, chargement différé
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo check --target x86_64-pc-windows-msvc --tests   # compile les tests #[cfg(windows)]
pnpm tauri build                                  # binaires de release
git fetch origin +refs/heads/revue:refs/remotes/origin/revue   # branche revue (absente du refspec par défaut)
```

Les tests de lecture seule sont sautés en root : lancer le binaire de test
(`target/debug/deps/marklite_lib-*`) avec un utilisateur normal.

## À lire avant de coder

- `CLAUDE.md` : conventions, règles de sécurité des données, Git et documents de suivi.
- `ARCHITECTURE.md` : **« Onglets (conception) »**, décision 7 (URL dans l'export HTML),
  « Pièges connus ».
- `ROADMAP.md` : phase 4, tâches 4.0 à 4.14 et leurs critères.
