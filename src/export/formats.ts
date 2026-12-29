/**
 * 6.11 : formats d'export proposés. Ce fichier est dans le paquet initial : il ne
 * contient que les libellés et un `import()` par format ; le rendu (remark, KaTeX,
 * lowlight, Mermaid) n'est chargé qu'au premier export (`check-bundle`).
 *
 * Ajouter un format : une implémentation de `ExportFormat` (`types.ts`) et une
 * ligne ici ; s'il est écrit par Celvrite, une variante dans `src-tauri/src/export.rs`.
 */
import { t } from "../i18n";
import { currentPlatform, type Platform } from "../platform";
import type { ExportFormat, ExportFormatId } from "./types";

export interface ExportFormatEntry {
  readonly id: ExportFormatId;
  /** Libellé du menu « Exporter ». */
  readonly menuLabel: string;
  readonly load: () => Promise<ExportFormat>;
}

/** Tous les formats, dans l'ordre du menu. */
const ALL_FORMATS: readonly ExportFormatEntry[] = [
  { id: "html", menuLabel: t.export.html, load: async () => (await import("./html")).htmlFormat },
  // I1 (0.5.0, D1) : nouveau PDF par pmd-layout, sur les trois systèmes.
  { id: "pdf", menuLabel: t.export.pdf, load: async () => (await import("./pdf")).pdfFormat },
  // I1 (0.5.0, D1) : l'ancienne impression, sous Windows seulement (`exportFormats`).
  {
    id: "print",
    menuLabel: t.export.print,
    load: async () => (await import("./print")).printFormat,
  },
  // R2 (0.3.0) : écrivain et polices chargés au premier export PMD (`check-bundle`).
  { id: "pmd", menuLabel: t.export.pmd, load: async () => (await import("./pmd")).pmdFormat },
];

/**
 * I1 (0.5.0, D1) : formats du menu pour un système. « Imprimer… » n'existe que sous
 * Windows : sous WebKitGTK (Linux) et WKWebView (macOS), l'impression de la WebView
 * ne fait rien (`export/print-frame.ts`).
 */
export function exportFormats(platform: Platform): readonly ExportFormatEntry[] {
  return ALL_FORMATS.filter((f) => f.id !== "print" || platform === "windows");
}

/** Formats du menu sur ce système. */
export const EXPORT_FORMATS: readonly ExportFormatEntry[] = exportFormats(currentPlatform);

/** Charge l'implémentation d'un format. */
export function loadExportFormat(id: ExportFormatId): Promise<ExportFormat> {
  const entry = ALL_FORMATS.find((f) => f.id === id);
  if (!entry) return Promise.reject(new Error(`format d'export inconnu : ${id}`));
  return entry.load();
}
