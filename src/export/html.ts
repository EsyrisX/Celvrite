/**
 * 6.12 : export HTML autonome (un seul fichier, écrit par Rust : `export_file`).
 * Polices de KaTeX intégrées en `data:`, images en `data:`, aucune ressource
 * distante, CSP dans le fichier. Seul script : celui des boutons « Copier » des
 * blocs de code (0.6.0, `copy-script.ts`), permis par son empreinte.
 */
import { t } from "../i18n";
import { EMBEDDED_FONTS } from "./katex-fonts";
import { renderHtml, staticLosses, type FontSource } from "./render";
import { mergeLosses, type ExportFormat } from "./types";

/** Police intégrée (`data:font/woff2;base64,…`). */
export const embeddedFont: FontSource = async (file) => {
  const load = EMBEDDED_FONTS[file];
  if (!load) throw new Error(`police KaTeX inconnue : ${file}`);
  return (await load()).default;
};

export const htmlFormat: ExportFormat = {
  id: "html",
  extension: "html",
  filterLabel: t.export.htmlFilter,
  dialogTitle: t.export.htmlDialogTitle,
  losses: (source) => staticLosses(source, { relativeLinks: false }),
  async produce(source, services) {
    const known = staticLosses(source, { relativeLinks: false });
    const { html, losses } = await renderHtml(source, services, {
      fonts: embeddedFont,
      fontSrc: "data:",
      copyButtons: true,
    });
    return { kind: "file", format: "html", content: html, losses: mergeLosses(known, losses) };
  },
};
