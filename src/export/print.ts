/**
 * I1 (0.5.0, décision D1) : « Imprimer… », sous Windows seulement (ancien export PDF
 * de 6.13, renommé ; le PDF passe désormais par `pdf.ts`, sur les trois systèmes).
 *
 * 6.13 : export PDF par l'impression de la WebView, à partir du HTML exporté (même
 * rendu que 6.12) et de sa feuille d'impression. Le fichier PDF est écrit par le
 * dialogue d'impression du système (« Microsoft Print to PDF » sous Windows,
 * « Imprimer dans un fichier » sous Linux) : MarkLite n'écrit rien lui-même.
 *
 * Isolement (voir `print-frame.ts`) : la page à imprimer est chargée dans un cadre
 * `iframe` caché, `sandbox` sans `allow-scripts` (aucun script n'y tourne, même
 * ceux d'un document piégé), sans navigation possible de la page principale ; la
 * page de l'application n'est jamais remplacée (garde de navigation 5.6 intacte).
 * Polices de KaTeX : servies par l'application (la CSP héritée par le cadre refuse
 * les polices `data:`).
 */
import { t } from "../i18n";
import { APP_FONTS } from "./katex-fonts";
import { renderHtml, staticLosses, type FontSource } from "./render";
import { mergeLosses, type ExportFormat } from "./types";

/** Adresse d'une police servie par l'application. */
export const appFont: FontSource = async (file) => {
  const load = APP_FONTS[file];
  if (!load) throw new Error(`police KaTeX inconnue : ${file}`);
  return (await load()).default;
};

export const printFormat: ExportFormat = {
  id: "print",
  extension: "pdf",
  filterLabel: t.export.pdfFilter,
  // Pas de dialogue de MarkLite : celui de l'impression choisit le fichier.
  dialogTitle: t.export.print,
  losses: (source) => staticLosses(source, { relativeLinks: true }),
  async produce(source, services) {
    const known = staticLosses(source, { relativeLinks: true });
    const { html, losses } = await renderHtml(source, services, {
      fonts: appFont,
      fontSrc: "'self'",
    });
    return { kind: "print", html, losses: mergeLosses(known, losses) };
  },
};
