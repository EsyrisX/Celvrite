import { defineConfig } from "vite";

// Variable injectée par la CLI Tauri quand on lance `tauri dev` sur un appareil distant.
const host = process.env.TAURI_DEV_HOST;

// Configuration recommandée par Tauri 2 : port fixe (la CLI attend ce port précis),
// pas d'effacement de la console (pour garder les erreurs Rust visibles).
export default defineConfig({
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
  },
});
