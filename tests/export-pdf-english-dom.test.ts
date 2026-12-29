// @vitest-environment jsdom
/**
 * I3, I4 (0.5.0) : textes du nouvel export PDF en anglais. Le réglage « Langue » est
 * posé AVANT les imports (`vi.hoisted`), comme si Celvrite démarrait en anglais.
 */
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  localStorage.setItem("celvrite.settings", JSON.stringify({ language: "en" }));
});

import { ExportController } from "../src/commands/export";
import { loadExportFormat } from "../src/export/formats";
import { pdfLayoutRefusal } from "../src/export/pdf";
import { activeLanguage, t } from "../src/i18n";
import type { ConfirmText } from "../src/ipc";

/** Contrôleur sous Windows (« Print… » proposé) dont la question est notée. */
function windowsExport(markdown: string) {
  const questions: ConfirmText[] = [];
  const notices: string[] = [];
  const exporter = new ExportController({
    document: () => ({ markdown: () => markdown, name: () => "notes.md", docId: () => 1 }),
    loadFormat: loadExportFormat,
    services: {
      readImage: () => Promise.reject(new Error("no image")),
      checkPdf: () => Promise.resolve({ kind: "ok" }),
    },
    api: { exportFile: () => Promise.reject(new Error("no")) },
    offerPrint: true,
    confirm: (text) => {
      questions.push(text);
      return Promise.resolve(false);
    },
    notify: (message) => notices.push(message),
  });
  return { exporter, questions, notices };
}

const FRENCH = /refusé|écrit|caractères|droite|Imprimer|Fermer|police/u;

describe("I4 (0.5.0) : refus du nouvel export PDF en anglais", () => {
  it("dictionnaire anglais actif", () => {
    expect(activeLanguage).toBe("en");
  });

  it.each([
    [
      "caractères absents des polices",
      "🎉 中文 ☃ ✈ 💡 🚀\n",
      "PDF export refused, nothing was written: these characters are missing from the fonts of the PDF: 🎉 (U+1F389), 中 (U+4E2D), 文 (U+6587), ☃ (U+2603), ✈ (U+2708) and 2 others.",
    ],
    [
      "hébreu",
      "שלום\n",
      "PDF export refused, nothing was written: right-to-left text (Hebrew, Arabic…) is not supported by the PDF layout yet (ש (U+05E9), ל (U+05DC), ו (U+05D5), ם (U+05DD)).",
    ],
    [
      "arabe",
      "مرحبا بك\n",
      "PDF export refused, nothing was written: right-to-left text (Hebrew, Arabic…) is not supported by the PDF layout yet (م (U+0645), ر (U+0631), ح (U+062D), ب (U+0628), ا (U+0627) and 1 other).",
    ],
  ])("%s : question de Windows en anglais, « Print… » et « Close »", async (_n, md, message) => {
    const h = windowsExport(md);
    expect(await h.exporter.run("pdf")).toBe("refused");
    const question = h.questions[0];
    expect(question?.title).toBe("PDF export refused");
    expect(question?.confirm).toBe("Print…");
    expect(question?.cancel).toBe("Close");
    expect(question?.message).toBe(`${message}\n\n${t.export.pdfRefusedPrint}`);
    expect(question?.message).not.toMatch(FRENCH);
    expect(h.notices).toEqual([]);
  });

  it("refus de la mise en page (Rust) en anglais, droite à gauche sans parler de police", () => {
    expect(
      pdfLayoutRefusal([
        {
          code: "not-implemented",
          message: "right-to-left text is not implemented yet",
          bodyLine: 1,
          fileLine: 4,
        },
      ]),
    ).toBe(
      "PDF export refused, nothing was written: right-to-left text (Hebrew, Arabic…) is not supported by the PDF layout yet.",
    );
    expect(
      pdfLayoutRefusal([
        { code: "bad-image", message: "image cannot be read", bodyLine: 2, fileLine: 9 },
      ]),
    ).toBe(
      "PDF export refused, nothing was written: the layout of the document failed (bad-image: image cannot be read).",
    );
  });

  it("textes du menu et du réglage en anglais", () => {
    expect(t.export.pdf).toBe("Export as PDF…");
    expect(t.export.print).toBe("Print…");
    expect(t.export.pdfLossesTitle).toBe("PDF export: elements lost or changed");
    expect(t.settings.pdfPages.a4).toBe("A4 (210 × 297 mm)");
    expect(t.export.pdfLossesPrintKeeps).toBe(
      "“Print…” keeps formulas, diagrams and code colors (print window, “Microsoft Print to PDF”).",
    );
  });
});
