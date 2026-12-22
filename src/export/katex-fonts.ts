/**
 * 6.12 / 6.13 : polices de KaTeX pour l'export. Une importation par fichier (Vite a
 * besoin de chemins écrits en entier) ; chacune n'est chargée que si une formule
 * exportée en a besoin.
 *
 * - Fichier HTML autonome : polices intégrées en `data:` (`?inline`). Ces chaînes
 *   sont écrites dans le fichier exporté ; l'application ne les charge jamais comme
 *   police (sa CSP le refuserait : `font-src` n'admet pas `data:`).
 * - Impression (PDF) : adresses des polices servies par l'application (`?url`),
 *   seules permises par la CSP héritée par la page imprimée.
 */
type Loader = () => Promise<{ default: string }>;

/** Fichiers woff2 de KaTeX 0.19.1 (sans extension), en `data:`. */
export const EMBEDDED_FONTS: Readonly<Record<string, Loader>> = {
  "KaTeX_AMS-Regular": () => import("katex/dist/fonts/KaTeX_AMS-Regular.woff2?inline"),
  "KaTeX_Caligraphic-Bold": () => import("katex/dist/fonts/KaTeX_Caligraphic-Bold.woff2?inline"),
  "KaTeX_Caligraphic-Regular": () =>
    import("katex/dist/fonts/KaTeX_Caligraphic-Regular.woff2?inline"),
  "KaTeX_Fraktur-Bold": () => import("katex/dist/fonts/KaTeX_Fraktur-Bold.woff2?inline"),
  "KaTeX_Fraktur-Regular": () => import("katex/dist/fonts/KaTeX_Fraktur-Regular.woff2?inline"),
  "KaTeX_Main-Bold": () => import("katex/dist/fonts/KaTeX_Main-Bold.woff2?inline"),
  "KaTeX_Main-BoldItalic": () => import("katex/dist/fonts/KaTeX_Main-BoldItalic.woff2?inline"),
  "KaTeX_Main-Italic": () => import("katex/dist/fonts/KaTeX_Main-Italic.woff2?inline"),
  "KaTeX_Main-Regular": () => import("katex/dist/fonts/KaTeX_Main-Regular.woff2?inline"),
  "KaTeX_Math-BoldItalic": () => import("katex/dist/fonts/KaTeX_Math-BoldItalic.woff2?inline"),
  "KaTeX_Math-Italic": () => import("katex/dist/fonts/KaTeX_Math-Italic.woff2?inline"),
  "KaTeX_SansSerif-Bold": () => import("katex/dist/fonts/KaTeX_SansSerif-Bold.woff2?inline"),
  "KaTeX_SansSerif-Italic": () => import("katex/dist/fonts/KaTeX_SansSerif-Italic.woff2?inline"),
  "KaTeX_SansSerif-Regular": () => import("katex/dist/fonts/KaTeX_SansSerif-Regular.woff2?inline"),
  "KaTeX_Script-Regular": () => import("katex/dist/fonts/KaTeX_Script-Regular.woff2?inline"),
  "KaTeX_Size1-Regular": () => import("katex/dist/fonts/KaTeX_Size1-Regular.woff2?inline"),
  "KaTeX_Size2-Regular": () => import("katex/dist/fonts/KaTeX_Size2-Regular.woff2?inline"),
  "KaTeX_Size3-Regular": () => import("katex/dist/fonts/KaTeX_Size3-Regular.woff2?inline"),
  "KaTeX_Size4-Regular": () => import("katex/dist/fonts/KaTeX_Size4-Regular.woff2?inline"),
  "KaTeX_Typewriter-Regular": () =>
    import("katex/dist/fonts/KaTeX_Typewriter-Regular.woff2?inline"),
};

/** Mêmes fichiers, servis par l'application (impression). */
export const APP_FONTS: Readonly<Record<string, Loader>> = {
  "KaTeX_AMS-Regular": () => import("katex/dist/fonts/KaTeX_AMS-Regular.woff2?url"),
  "KaTeX_Caligraphic-Bold": () => import("katex/dist/fonts/KaTeX_Caligraphic-Bold.woff2?url"),
  "KaTeX_Caligraphic-Regular": () => import("katex/dist/fonts/KaTeX_Caligraphic-Regular.woff2?url"),
  "KaTeX_Fraktur-Bold": () => import("katex/dist/fonts/KaTeX_Fraktur-Bold.woff2?url"),
  "KaTeX_Fraktur-Regular": () => import("katex/dist/fonts/KaTeX_Fraktur-Regular.woff2?url"),
  "KaTeX_Main-Bold": () => import("katex/dist/fonts/KaTeX_Main-Bold.woff2?url"),
  "KaTeX_Main-BoldItalic": () => import("katex/dist/fonts/KaTeX_Main-BoldItalic.woff2?url"),
  "KaTeX_Main-Italic": () => import("katex/dist/fonts/KaTeX_Main-Italic.woff2?url"),
  "KaTeX_Main-Regular": () => import("katex/dist/fonts/KaTeX_Main-Regular.woff2?url"),
  "KaTeX_Math-BoldItalic": () => import("katex/dist/fonts/KaTeX_Math-BoldItalic.woff2?url"),
  "KaTeX_Math-Italic": () => import("katex/dist/fonts/KaTeX_Math-Italic.woff2?url"),
  "KaTeX_SansSerif-Bold": () => import("katex/dist/fonts/KaTeX_SansSerif-Bold.woff2?url"),
  "KaTeX_SansSerif-Italic": () => import("katex/dist/fonts/KaTeX_SansSerif-Italic.woff2?url"),
  "KaTeX_SansSerif-Regular": () => import("katex/dist/fonts/KaTeX_SansSerif-Regular.woff2?url"),
  "KaTeX_Script-Regular": () => import("katex/dist/fonts/KaTeX_Script-Regular.woff2?url"),
  "KaTeX_Size1-Regular": () => import("katex/dist/fonts/KaTeX_Size1-Regular.woff2?url"),
  "KaTeX_Size2-Regular": () => import("katex/dist/fonts/KaTeX_Size2-Regular.woff2?url"),
  "KaTeX_Size3-Regular": () => import("katex/dist/fonts/KaTeX_Size3-Regular.woff2?url"),
  "KaTeX_Size4-Regular": () => import("katex/dist/fonts/KaTeX_Size4-Regular.woff2?url"),
  "KaTeX_Typewriter-Regular": () => import("katex/dist/fonts/KaTeX_Typewriter-Regular.woff2?url"),
};
