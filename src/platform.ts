/**
 * I1 (0.5.0, décision D1) : système d'exploitation, pour ce qui n'existe que sur l'un
 * d'eux (« Imprimer… » sous Windows seulement : l'impression de la WebView ne marche
 * ni sous WebKitGTK ni sous WKWebView, voir `export/print-frame.ts`).
 *
 * Lu dans l'identification de la WebView : WebView2 annonce « Windows NT », WKWebView
 * « Macintosh », WebKitGTK « Linux » ou « X11 ». Un texte inconnu donne `linux` : la
 * fonction propre à Windows n'est alors pas proposée (choix prudent). Rien de ce qui
 * protège les données ne dépend de cette valeur : seulement les menus.
 *
 * Dans le paquet initial (quelques lignes) : le menu « Exporter » en dépend.
 */
export type Platform = "windows" | "macos" | "linux";

export function platformFromUserAgent(userAgent: string): Platform {
  if (/\bWindows\b/u.test(userAgent)) return "windows";
  if (/\b(?:Macintosh|Mac OS X)\b/u.test(userAgent)) return "macos";
  return "linux";
}

/** Système de la WebView (lu une fois). */
export const currentPlatform: Platform = platformFromUserAgent(
  typeof navigator === "undefined" ? "" : navigator.userAgent,
);
