# HANDOVER

Reprise rapide du projet, sans relire l'historique. Ce fichier est **réécrit** à la fin
de chaque étape (jamais complété). Dernière réécriture : fin de l'étape 4 de la phase 7
(paquet initial et démarrage), le 22/12/2026.

## État actuel

- Base : `origin/main` = `ae0751c` (phase 7, étapes 1 à 3 validées par la recette).
  Dernière étiquette : `phase-6-validated` (`a895002`). Rust 1.100.1 figé par
  `rust-toolchain.toml`.
- **Phase 7, étape 4** livrée, en attente de revue, de CI et de recette :
  - `perf(P1)` : mesures avant changement (`scripts/measure-bundle.mjs`,
    `scripts/measure-startup.mjs`) ; rapport de composition sorti de `dist/` (il était
    intégré au binaire) ;
  - `perf(P4)` : langage Markdown du mode brut dans un fichier à part, chargé avant les
    éditeurs ;
  - `perf(P2)` : paramètres, dialogues d'insertion, recherche et export chargés à la
    demande ; `check-bundle` limite le paquet initial à 450 Ko ;
  - `perf(P3)` : profil release mesuré (inchangé) ; message de plantage écrit dans le
    journal (`panic_log.rs`) ;
  - `docs(4)` : ROADMAP (tableau avant / après), ARCHITECTURE, CHANGELOG, HANDOVER.
- **Ne pas commencer l'étape 5** sans la validation d'EsyrisX.
- Livraison : `velin-phase7-etape-4-<hash>.bundle` (`origin/main..main`). Le développeur
  ne pousse jamais sur GitHub et ne crée aucune étiquette.

## Validation

| Niveau                                       | Statut                                                                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tests automatisés (local, Linux)             | réussi avec Rust 1.100.1 : 1 141 tests TS + 1 mesure ignorée, 138 tests Rust (aussi hors root), clippy (Linux, cible Windows), fmt, `check-bundle` (450 Ko) |
| Tests automatisés (CI Linux, Windows, macOS) | non exécuté (phase 7, étape 4)                                                                                                                              |
| Compilation (CI, 3 systèmes)                 | non exécuté ; compilation Linux locale réussie (release et debug)                                                                                           |
| Recette manuelle Windows                     | non faite (phase 7, étape 4)                                                                                                                                |

## Avant / après (Linux, release)

| Mesure                                           | Avant (`ae0751c`)                    | Après                                |
| ------------------------------------------------ | ------------------------------------ | ------------------------------------ |
| Paquet initial                                   | 654 Ko (220 Ko gzip)                 | 431 Ko (137 Ko gzip)                 |
| Fenêtre utilisable (médiane, 2 séries)           | 509 ms, 529 ms                       | 495 ms, 521 ms                       |
| Mémoire au repos (PSS)                           | 357 Mo, 356 Mo                       | 356 Mo, 355 Mo                       |
| Binaire / `.deb` / AppImage                      | 9 181 408 / 5 594 186 / 84 232 696 o | 9 171 808 / 5 582 862 / 84 224 504 o |
| Première ouverture (recherche, lien, paramètres) | 6-7, 7-9, 27-38 ms                   | 9-18, 12-21, 26-30 ms                |

Démarrage et mémoire : pas de différence mesurable (bruit ±40 ms). Le détail, les
méthodes et la composition module par module sont dans `ROADMAP.md` (étape 4).

Vérifié dans l'application compilée (Linux, WebDriver ; pas une recette) : coloration
du mode brut présente, aucun message au démarrage ; Ctrl+F, Ctrl+F, Ctrl+H en rafale :
un seul panneau, avec « Remplacer » ; Ctrl+K deux fois : un seul dialogue ; deux clics
sur ⚙ : un seul panneau ; export HTML : question des pertes puis « Exporter en HTML ».

**Non vérifié** : Windows (WebView2 : temps de démarrage, première ouverture des
parties à la demande), macOS ; tailles des installateurs Windows ; un vrai plantage de
l'application compilée (le crochet est testé par les tests Rust, aucun moyen de
provoquer un plantage dans l'application).

## Points à vérifier en recette (suggestions pour la supervision)

- **Premières ouvertures** juste après le démarrage : Ctrl+F (recherche), Ctrl+H
  (remplacer), Ctrl+K (lien), ⚙ (paramètres), Exporter > HTML : chacun s'ouvre du
  premier coup, sans attente perceptible ; appuyer deux fois vite n'ouvre qu'un seul
  élément.
- **Coloration du mode brut** au démarrage (titres, gras, liens, HTML écrit dans le
  Markdown) identique à l'étape 3 ; Entrée dans une liste continue la liste dès la
  première frappe.
- **Non-régression** : barres (mêmes boutons, mêmes places, dans les deux modes),
  raccourcis, export PDF, recherche en mode formaté.
- **Journal** : `velin.log` sans nouvelle ligne au démarrage normal ; aucune ligne
  « chargement.échec ».
- **Installateurs** de la CI : tailles à noter (comparaison avec l'étape 3).

## Décisions en attente d'EsyrisX

- Démarrage : différer le langage du mode brut après l'affichage gagnerait peut-être du
  temps, mais changerait la coloration et les raccourcis Markdown pendant les
  premières millisecondes (non fait, décision « aucun changement de comportement »).
- Second dictionnaire à la demande (17 Ko, 6 Ko gzip) : non fait, il faudrait rendre
  asynchrones tous les textes du démarrage.
- Toujours ouvertes : captures Windows ; textes en français dans les installateurs ;
  termes « Source mode » et « Formatted mode » ; phrase de `CLAUDE.md` sur
  `src/i18n/fr.ts` ; étape 5 (brouillon de publication, macOS, MSI, ordre renommage /
  `v0.1.0`) ; HTML brut à l'export ; PDF sous Linux et macOS ; K3 ; « Décider plus
  tard » ; E2 ; édition d'un lien existant ; curseur avant un « . » final.

## Commandes essentielles

Rust : la version de `rust-toolchain.toml` (1.100.1) est choisie automatiquement par
rustup, à la racine comme dans `src-tauri`.

```bash
pnpm install --frozen-lockfile
pnpm tauri dev                                    # lancer l'application
pnpm check                                        # typecheck, lint, format, tests TS, check-bundle (450 Ko)
cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings && cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
pnpm build && node scripts/measure-bundle.mjs      # composition du paquet initial
dbus-run-session -- node scripts/measure-startup.mjs <binaire> --runs 10   # sous Xvfb (DISPLAY)
pnpm notices                                      # régénérer THIRD-PARTY-NOTICES.md
```

Mesures de l'étape : binaires de release construits avec un `CARGO_TARGET_DIR` vide
chacun (compilation complète), avant (`git worktree` de `ae0751c`) et après ; profils
comparés avec `CARGO_PROFILE_RELEASE_*` (défaut, `opt-level = "z"`).

Les tests de lecture seule sont sautés en root : lancer le binaire de test `velin_lib`
avec un utilisateur normal. L'instance unique sous Linux demande un bus D-Bus de session
(`dbus-run-session -- ...`). Langue du système sous Linux : locale installée
(`locale-gen`), puis `LANG=...`.

## À lire avant de coder

- `CLAUDE.md` : conventions, anonymat, règles de sécurité des données, Git.
- `CONTRIBUTING.md` : la même méthode, en anglais, pour les contributeurs.
- `ARCHITECTURE.md` : « Phase 7, étape 4 » (démarrage, parties à la demande, mesures,
  plantage) et « Pièges connus » (imports statiques interdits, `main()` synchrone,
  langage du mode brut dans les tests, bruit des mesures).
- `ROADMAP.md` : phase 7 (étape 4 : mesures avant / après, limites ; plan 7.4).
