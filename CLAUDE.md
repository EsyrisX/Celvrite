# CLAUDE.md

Instructions permanentes pour toute IA (ou tout contributeur) qui travaille sur
Celvrite. À lire avant chaque session. Voir aussi `ARCHITECTURE.md` (organisation
technique) et `ROADMAP.md` (avancement).

## Le projet

Celvrite (anciennement Velin, et MarkLite pendant le développement) est un éditeur
Markdown de bureau léger, open source (MIT), construit avec Tauri 2 (Rust) et
TypeScript sans framework. Deux modes d'édition : brut (CodeMirror 6) et formaté
(Milkdown, à partir de la phase 2). Le fichier enregistré est toujours du Markdown
standard (CommonMark + GFM).

**Anonymat (non négociable).** Le dépôt est public. L'auteur n'y est désigné que par
son pseudonyme **EsyrisX** : code, commentaires, documents, messages de commit,
métadonnées (`Cargo.toml`, `LICENSE`, installateurs). Aucune information personnelle :
ni nom ni prénom, ni employeur, école ou ville, y compris dans les exemples et les
fichiers de test.

C'est aussi un projet portfolio : le code doit rester lisible, typé, commenté là où un
choix n'est pas évident, et expliqué à l'auteur (il apprend).

## Méthode de travail

- Le développement se fait **par phases** (voir `ROADMAP.md`). Une phase à la fois.
- **Ne jamais commencer une phase sans validation explicite de l'auteur.**
- À la fin de chaque phase : tout compile, tous les contrôles passent, puis un court
  résumé (ce qui est fait, comment tester, limites connues). Mettre à jour `ROADMAP.md`
  et, si l'organisation change, `ARCHITECTURE.md`.
- Ne pas réécrire ce qui fonctionne sans raison. Ne supprimer aucune fonctionnalité du
  cahier des charges (la liste complète est dans `ROADMAP.md`).
- Aucun `TODO` silencieux, aucun code factice. Ce qui n'est pas fait est écrit dans
  `ROADMAP.md` ou dans le résumé de phase.
- Vérifier les versions actuelles des paquets et crates avant de les ajouter, et utiliser
  les API actuelles de Tauri 2.

## Commandes

```bash
pnpm install
pnpm tauri dev                                   # lancer l'application
pnpm check                                       # typecheck + lint + format + tests TS
cd src-tauri && cargo test                       # tests Rust
cd src-tauri && cargo clippy --all-targets -- -D warnings
cd src-tauri && cargo fmt --check
pnpm tauri build                                 # binaires de release
```

Une phase n'est terminée que si `pnpm check`, `cargo test`, `cargo clippy -D warnings`
et `cargo fmt --check` passent.

## Conventions TypeScript

- TypeScript strict (voir `tsconfig.json`, dont `noUncheckedIndexedAccess` et
  `exactOptionalPropertyTypes`). Pas de `any`, pas de `// @ts-ignore`.
- Pas de framework (React, Vue...). DOM natif.
- **Tous les appels `invoke` sont dans `src/ipc/`**, typés, et nulle part ailleurs.
- **Tous les textes affichés sont dans `src/i18n/fr.ts`.** Aucun texte en dur dans les
  composants, y compris les `aria-label`.
- Les modules reçoivent leurs dépendances par injection (voir `FileController`) pour
  rester testables sans Tauri ni DOM.
- Le reste de l'application ne connaît les éditeurs qu'à travers l'interface définie
  dans `src/editor/types.ts`. Aucun import de CodeMirror ou de Milkdown en dehors de
  `src/editor/`.
- **Milkdown ne doit jamais être importé statiquement** depuis `main.ts` ou depuis un
  module chargé au démarrage : uniquement via `import()` au premier passage en mode
  formaté.

## Conventions Rust

- `document.rs` : logique pure, sans E/S. `fs_ops.rs` : accès disque. `commands.rs` :
  commandes Tauri, minces, qui délèguent. `error.rs` : type d'erreur unique.
- Les erreurs passent au front sous la forme `{ kind, path, detail? }` (`AppError`).
  Le message lisible est construit côté TS. Tout nouveau `kind` doit être ajouté aux
  deux endroits (`error.rs` et `src/ipc/index.ts`) et testé.
- Le front n'a **aucun accès direct** au disque ni aux dialogues (pas de permission
  `fs` ni `dialog` dans `capabilities/`). Toute nouvelle permission doit être justifiée.
- `cargo clippy -D warnings` sans exception.

## Règles de sécurité des données (non négociables)

1. Un document n'est marqué « enregistré » qu'après une écriture **réussie**, et
   uniquement pour la version réellement écrite (mécanisme `snapshot` / `markSaved`).
2. Toute écriture sur disque passe par l'écriture atomique de `fs_ops.rs`.
3. Une bascule brut / formaté **sans édition** ne doit jamais modifier un seul octet du
   Markdown. Le mode formaté ne sérialise le document que s'il a été modifié.
4. Changer de mode ne doit jamais remettre l'indicateur « modifié » à zéro.
5. En cas de doute ou d'erreur, on refuse la fermeture plutôt que de perdre du travail.
6. Un fichier qu'on ne sait pas relire fidèlement (encodage non UTF-8) est refusé,
   jamais corrompu.

Toute modification qui touche à l'un de ces points doit être accompagnée d'un test.

## Tests

- TS : Vitest, dossier `tests/`. Rust : modules `#[cfg(test)]` dans chaque fichier.
- Toute correction de bug commence par un test qui reproduit le bug.
- Les tests d'aller-retour Markdown (phase 2 et suivantes) utilisent des fichiers de
  référence dans `tests/fixtures/`.

## Git et documents de suivi

### Règles Git

- **Une branche par version**, nommée `version/<X.Y.Z>`, créée par la supervision
  depuis `main`. Les nouvelles fonctionnalités importantes peuvent avoir leur branche
  `feature/<nom>`, fusionnée ensuite dans une branche de version.
- Le développeur commite en local et livre un `git bundle` par étape ; la supervision
  le pousse sur la branche de la version, où la CI s'exécute.
- **`main` = toujours la dernière version publiée.** Elle n'avance qu'à la sortie d'une
  version, après la recette d'EsyrisX.
- Une version est publiée par l'étiquette `v<X.Y.Z>`, posée par EsyrisX, qui déclenche
  `release.yml` (brouillon, recette, publication à la main).
- Les étiquettes sont posées par EsyrisX avec l'identité EsyrisX : `user.name` et
  `user.email` réglés **dans le clone**, avec les valeurs de « Identité des commits »
  ci-dessous. Elles sont **annotées** (`git tag -a`). `release.yml` refuse une
  étiquette simple ou toute autre identité (`scripts/check-tag-identity.mjs`, tâche
  P3 de la 0.3.0).
- Les étiquettes `phase-N-validated` appartiennent à l'historique (phases 1 à 7).
- Le développeur ne fait jamais de `git push` et ne réécrit jamais les commits déjà
  présents sur `origin/main` (pas de `rebase`, `amend` ni `push --force` sur ces commits).
- Bundle de fin d'étape :
  `git bundle create celvrite-<X.Y.Z>-etape-<N>-<hash court>.bundle origin/main..main`,
  puis `git bundle verify` sur ce fichier.
- Identité des commits : `git config user.name "EsyrisX"` et
  `git config user.email "168106942+EsyrisX@users.noreply.github.com"`.
- Un commit par tâche (A1, A2..., B1...), message préfixé : `fix:`, `feat:`, `test:`,
  `docs:`, `ci:`, `chore:`, et citant la tâche (ex. `fix(A1): ...`).
- Le développeur ne crée aucune étiquette.

### Niveaux de validation

Dans chaque bilan de phase ou d'étape, et dans `HANDOVER.md`, présenter séparément :

| Niveau                                       | Statut                                      |
| -------------------------------------------- | ------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi / échoué / non exécuté               |
| Tests automatisés (CI Linux, Windows, macOS) | réussi / échoué / non exécuté (lien du run) |
| Compilation (CI, 3 systèmes)                 | réussi / échoué / non exécuté               |
| Recette manuelle Windows                     | faite par EsyrisX le... / non faite         |

Une compilation réussie n'est jamais présentée comme une validation du fonctionnement.
Une phase, et désormais une version, n'est « validée » qu'après la recette d'EsyrisX
(`docs/RECETTE-WINDOWS.md`).

### Documents de suivi

Le dépôt fait foi ; à la fin de chaque étape, copie `CLAUDE.md`, `ROADMAP.md`,
`ARCHITECTURE.md`, `HANDOVER.md` et `CHANGELOG.md` dans le projet Claude (dossier
`marklite/`), en remplaçant les versions existantes.

<!-- prettier-ignore -->
| Fichier | Développeur | Supervision | EsyrisX |
|---|---|---|---|
| `CLAUDE.md` | Non, sauf demande explicite | Propose | Valide |
| `ROADMAP.md` | Coche les tâches, ajoute les limites | Ajoute les problèmes des revues | Valide le périmètre |
| `ARCHITECTURE.md` | Structure et pièges | Vérifie, propose les décisions | Valide les décisions |
| `CHANGELOG.md` | Une entrée par changement visible | Vérifie | |
| `HANDOVER.md` | Le réécrit à la fin de chaque étape | Vérifie | |
| `docs/RECETTE-WINDOWS.md` | Non | Rédige | Exécute |
