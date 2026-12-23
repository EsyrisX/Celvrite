/**
 * R2 (0.3.0) : format d'export PMD 0.1 (brouillon). Enveloppe l'écrivain pur
 * (`pmd-writer.ts`) dans l'interface commune `ExportFormat` : fichier écrit par Rust
 * (format `pmd`, contenu vérifié avant l'écriture), ou refus (caractères sans glyphe,
 * imbrication de plus de 32 niveaux) avec son message, avant tout dialogue.
 *
 * Chargé par `import()` au premier export PMD seulement (`formats.ts`) ; les polices,
 * elles, une face à la fois, seulement si le document l'utilise (`pmd-fonts.ts`).
 */
import { t } from "../i18n";
import { loadPmdFace } from "./pmd-fonts";
import { pmdLosses, pmdRefusalMessage, producePmd } from "./pmd-writer";
import type { ExportFormat } from "./types";

export const pmdFormat: ExportFormat = {
  id: "pmd",
  extension: "pmd",
  filterLabel: t.export.pmdFilter,
  dialogTitle: t.export.pmdDialogTitle,
  losses: (source) => pmdLosses(source),
  async produce(source, services) {
    const result = await producePmd(source, {
      readImage: (docId, target) => services.readImage(docId, target),
      loadFont: loadPmdFace,
    });
    if (result.kind === "refused") return { kind: "refused", message: pmdRefusalMessage(result) };
    return { kind: "file", format: "pmd", content: result.content, losses: result.losses };
  },
};
