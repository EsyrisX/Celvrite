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
 * I4 (0.5.0, décision D3) : refus clairs. Caractère absent des polices : les premiers
 * caractères cités, « et N autres » au-delà. Écriture de droite à gauche (hébreu,
 * arabe) : message propre, sans parler de police (les polices n'ont pas ces
 * caractères, mais la vraie raison est que `pmd-layout` ne sait pas encore les mettre
 * en page : `not-implemented` pour l'hébreu, `unsupported-script` pour l'arabe). Sous
 * Windows, le contrôleur propose « Imprimer… » (`printFallback`).
 *
 * Chargé par `import()` au premier export PDF (`formats.ts`, `check-bundle`) ;
 * l'écrivain et les polices sont ceux de l'export PMD, eux aussi à la demande.
 */
import { t } from "../i18n";
import { loadPmdFace } from "./pmd-fonts";
import type { PmdProblem } from "../ipc";
import { codePointList, PDF_PAGE, pmdLosses, producePmd, type PmdRefusal } from "./pmd-writer";
import type { ExportFormat } from "./types";

/**
 * Écriture de droite à gauche (classes bidirectionnelles R et AL d'Unicode) : hébreu,
 * arabe, syriaque, thâna, n'ko, samaritain, mandéen..., formes de présentation, et
 * écritures historiques des plans supplémentaires.
 */
export function isRightToLeft(codePoint: number): boolean {
  return (
    (codePoint >= 0x0590 && codePoint <= 0x08ff) ||
    (codePoint >= 0xfb1d && codePoint <= 0xfdff) ||
    (codePoint >= 0xfe70 && codePoint <= 0xfeff) ||
    (codePoint >= 0x10800 && codePoint <= 0x10fff) ||
    (codePoint >= 0x1e800 && codePoint <= 0x1efff)
  );
}

/** Message d'un refus de l'écrivain (avant toute vérification par Rust). */
export function pdfWriterRefusal(refusal: PmdRefusal): string {
  if (refusal.reason === "tooDeep") return t.export.pdfTooDeep(refusal.depth, refusal.limit);
  // Droite à gauche d'abord : ces caractères manquent aussi aux polices, mais ce n'est
  // pas la raison à donner (D3).
  const rtl = refusal.missing.filter(isRightToLeft);
  if (rtl.length > 0) {
    const { list, others } = codePointList(rtl);
    return t.export.pdfRightToLeft(list, others);
  }
  const { list, others } = codePointList(refusal.missing);
  return t.export.pdfMissingGlyphs(list, others);
}

/** Message d'un refus de la mise en page (Rust, `pmd-layout`). */
export function pdfLayoutRefusal(problems: readonly PmdProblem[]): string {
  const first = problems[0];
  if (first === undefined) return t.export.pdfLayoutRefused("?", "?");
  // Filet : le front refuse l'écriture de droite à gauche avant Rust ; si un caractère
  // lui échappait, Rust dit `not-implemented` (« right-to-left », hébreu) ou
  // `unsupported-script` (arabe...), et le message reste celui de l'écriture.
  const cited = /\(U\+([0-9A-F]{4,6})\)/u.exec(first.message)?.[1];
  const rtl =
    (first.code === "not-implemented" && first.message.includes("right-to-left")) ||
    (first.code === "unsupported-script" &&
      cited !== undefined &&
      isRightToLeft(parseInt(cited, 16)));
  if (rtl) return t.export.pdfRightToLeft("", 0);
  return t.export.pdfLayoutRefused(first.code, first.message);
}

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
    if (result.kind === "refused") {
      return { kind: "refused", message: pdfWriterRefusal(result), printFallback: true };
    }
    if (!services.checkPdf) throw new Error("vérification du PDF indisponible");
    const verdict = await services.checkPdf(result.content);
    if (verdict.kind === "refused") {
      return {
        kind: "refused",
        message: pdfLayoutRefusal(verdict.refusal.problems),
        printFallback: true,
      };
    }
    return { kind: "pdf", pmd: result.content, losses: result.losses };
  },
};
