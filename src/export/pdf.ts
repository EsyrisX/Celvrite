/**
 * I1 (0.5.0, décision D1) : nouvel export PDF d'un document Markdown, sur les trois
 * systèmes, sans boîte d'impression.
 *
 * Markdown → document PMD en mémoire (`producePmd`, mêmes règles et mêmes pertes que
 * l'export PMD, page du PDF : A4 ou Letter selon les Paramètres (I3), marges de
 * 25 mm, numéros « n / N ») → vérification
 * de la mise en page par Rust (`check_markdown_pdf`) → résultat `pdf`, que le
 * contrôleur fait écrire après la question des pertes et « Exporter sous »
 * (`export_markdown_pdf`). Tout refus (caractère absent des polices, mise en page
 * impossible) arrive AVANT la question et le dialogue : rien n'est écrit.
 *
 * Chargé par `import()` au premier export PDF (`formats.ts`, `check-bundle`) ;
 * l'écrivain et les polices sont ceux de l'export PMD, eux aussi à la demande.
 */
import { t } from "../i18n";
import { loadPmdFace } from "./pmd-fonts";
import { PDF_PAGE, pmdLosses, pmdRefusalMessage, producePmd } from "./pmd-writer";
import type { ExportFormat } from "./types";

export const pdfFormat: ExportFormat = {
  id: "pdf",
  extension: "pdf",
  filterLabel: t.export.pdfFilter,
  dialogTitle: t.export.pdfPmdDialogTitle,
  // I2 (D2) : même liste que l'export PMD, titre propre au PDF.
  lossesTitle: t.export.pdfLossesTitle,
  losses: (source) => pmdLosses(source),
  async produce(source, services) {
    const result = await producePmd(
      source,
      {
        readImage: (docId, target) => services.readImage(docId, target),
        loadFont: loadPmdFace,
      },
      PDF_PAGE[services.pdfPage?.() ?? "a4"],
    );
    if (result.kind === "refused") return { kind: "refused", message: pmdRefusalMessage(result) };
    if (!services.checkPdf) throw new Error("vérification du PDF indisponible");
    const verdict = await services.checkPdf(result.content);
    if (verdict.kind === "refused") {
      const first = verdict.refusal.problems[0];
      return {
        kind: "refused",
        message: t.export.pdfLayoutRefused(first ? `${first.code} : ${first.message}` : "?"),
      };
    }
    return { kind: "pdf", pmd: result.content, losses: result.losses };
  },
};
