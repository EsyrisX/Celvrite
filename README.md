# MarkLite

Éditeur Markdown de bureau léger, construit avec Tauri 2 (Rust) et TypeScript.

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

## Licence

MIT
