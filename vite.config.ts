import { defineConfig, type Plugin } from "vite";

/**
 * Écrit `dist/.vite/bundle-modules.json` : pour chaque fichier JS produit, ses
 * imports statiques et dynamiques et la liste des modules sources qu'il contient.
 * `scripts/check-bundle.mjs` s'en sert pour vérifier que le paquet chargé au
 * démarrage ne contient pas Milkdown (chargé seulement au premier Ctrl+E).
 */
function bundleModulesReport(): Plugin {
  return {
    name: "marklite-bundle-modules",
    apply: "build",
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle)
        .filter((item) => item.type === "chunk")
        .map((chunk) => ({
          fileName: chunk.fileName,
          isEntry: chunk.isEntry,
          imports: chunk.imports,
          dynamicImports: chunk.dynamicImports,
          size: chunk.code.length,
          modules: chunk.moduleIds,
        }));
      this.emitFile({
        type: "asset",
        fileName: ".vite/bundle-modules.json",
        source: JSON.stringify(chunks, null, 2),
      });
    },
  };
}

// Variable injectée par la CLI Tauri quand on lance `tauri dev` sur un appareil distant.
const host = process.env.TAURI_DEV_HOST;

// Configuration recommandée par Tauri 2 : port fixe (la CLI attend ce port précis),
// pas d'effacement de la console (pour garder les erreurs Rust visibles).
export default defineConfig({
  plugins: [bundleModulesReport()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host ?? false,
    // Vite 8 : les options WebSocket du HMR se déclarent sous `server.ws`.
    ...(host ? { ws: { protocol: "ws", host, port: 1421 } } : {}),
    watch: { ignored: ["**/src-tauri/**"] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    // Les WebView ciblées (WebView2 / WebKitGTK / WKWebView récents) supportent ES2022.
    target: "es2022",
    minify: !process.env.TAURI_ENV_DEBUG,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    // Phase 5 : les polices (KaTeX) ne sont JAMAIS intégrées en `data:` (Vite le
    // fait sous 4 Ko) : la CSP (`default-src 'self'`) bloque `font-src data:`, et on
    // ne l'assouplit pas. Les autres petites ressources restent intégrées.
    assetsInlineLimit: (file) => (/\.(?:woff2?|ttf|otf|eot)$/i.test(file) ? false : undefined),
  },
});
