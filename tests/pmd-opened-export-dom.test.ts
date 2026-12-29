// @vitest-environment jsdom
/**
 * X1, X2 (0.4.0) : exports d'un document PMD ouvert, par le contrôleur commun
 * (`commands/export.ts`) avec les vrais formats, et un double de Rust :
 * - PDF (décision 13) : le PDF fidèle est produit et écrit par Rust (`export_pmd_pdf`)
 *   avec le corps ACTUEL ; jamais imprimé ; un refus a le message de l'enregistrement
 *   (ligne du corps) ;
 * - HTML (décision 9) : le corps passe par l'export HTML ; ce que perd le PMD s'ajoute
 *   à la même question ; les images `asset:` ne comptent qu'une fois ; le titre de la
 *   page est le `title` des métadonnées ; « Annuler » : rien d'écrit ; aucune perte
 *   inventée pour un corps purement Markdown ;
 * - export PMD : sans objet pour un PMD ouvert.
 */
import { describe, expect, it } from "vitest";
import { ExportController } from "../src/commands/export";
import { EXPORT_FORMATS, loadExportFormat } from "../src/export/formats";
import { createExportMenu } from "../src/ui/export-menu";
import type { ConfirmText, ExportApi, MarkdownLoss, PmdExportApi, PmdPdfOutcome } from "../src/ipc";
import { t } from "../src/i18n";

interface Harness {
  exporter: ExportController;
  written: Parameters<ExportApi["exportFile"]>[0][];
  pdfs: { docId: number; body: string; name: string }[];
  questions: ConfirmText[];
  printed: string[];
  notices: { message: string; kind: string }[];
  answer: boolean;
  pdf: PmdPdfOutcome;
  losses: MarkdownLoss[];
  title: string | null;
}

function harness(body: string): Harness {
  const h = {
    written: [],
    pdfs: [],
    questions: [],
    printed: [],
    notices: [],
    answer: true,
    pdf: { kind: "written", path: "/exports/rapport.pdf" },
    losses: [],
    title: null,
  } as unknown as Harness;
  const pmd: PmdExportApi = {
    exportPdf: (docId, sent, name) => {
      h.pdfs.push({ docId, body: sent, name });
      return Promise.resolve(h.pdf);
    },
    info: () => Promise.resolve({ losses: h.losses, title: h.title }),
  };
  h.exporter = new ExportController({
    document: () => ({
      markdown: () => body,
      name: () => "rapport.pmd",
      docId: () => 7,
      pmd: () => true,
    }),
    loadFormat: loadExportFormat,
    services: { readImage: () => Promise.reject(new Error("aucune image")) },
    api: {
      exportFile: (request) => {
        h.written.push(request);
        return Promise.resolve("/exports/rapport.html");
      },
    },
    pmd,
    confirm: (text) => {
      h.questions.push(text);
      return Promise.resolve(h.answer);
    },
    print: (html) => {
      h.printed.push(html);
      return Promise.resolve();
    },
    notify: (message, kind) => {
      h.notices.push({ message, kind });
    },
  });
  return h;
}

describe("X1 (0.4.0) : export PDF fidèle d'un PMD", () => {
  it("Rust produit et écrit le PDF avec le corps actuel ; jamais imprimé", async () => {
    const h = harness("# Rapport\n\nModifié, pas enregistré.\n");
    expect(await h.exporter.run("pdf")).toBe("written");
    expect(h.pdfs).toEqual([
      { docId: 7, body: "# Rapport\n\nModifié, pas enregistré.\n", name: "rapport.pmd" },
    ]);
    expect(h.printed).toEqual([]);
    expect(h.written).toEqual([]);
    expect(h.notices).toEqual([{ message: t.export.done("/exports/rapport.pdf"), kind: "info" }]);
  });

  it("refus : message de l'enregistrement avec la ligne du corps, rien d'écrit", async () => {
    const h = harness("# Rapport\n\nΩ\n");
    h.pdf = {
      kind: "refused",
      refusal: {
        reason: "invalid",
        problems: [{ code: "missing-glyph", message: "", bodyLine: 3, fileLine: 9 }],
      },
    };
    expect(await h.exporter.run("pdf")).toBe("refused");
    expect(h.notices[0]?.kind).toBe("error");
    expect(h.notices[0]?.message).toContain(t.pmd.refused.title);
    expect(h.notices[0]?.message).toContain(t.pmd.refused.line(3, t.pmd.codes["missing-glyph"]));
    expect(h.written).toEqual([]);
  });

  it("annulé dans le dialogue : rien", async () => {
    const h = harness("# R\n");
    h.pdf = { kind: "cancelled" };
    expect(await h.exporter.run("pdf")).toBe("cancelled");
    expect(h.notices).toEqual([]);
  });
});

describe("X2 (0.4.0) : export HTML d'un PMD", () => {
  it("pertes du PMD dans la même question ; images asset: comptées une fois ; titre", async () => {
    const h = harness("# Rapport\n\n![logo](asset:logo)\n\n<b>brut</b>\n");
    h.losses = ["assetImages", "style", "fonts", "comments"];
    h.title = "Rapport annuel";
    expect(await h.exporter.run("html")).toBe("written");
    expect(h.questions).toHaveLength(1);
    const message = h.questions[0]?.message ?? "";
    for (const line of [
      t.export.losses.pmdAssetImages,
      t.export.losses.pmdStyle,
      t.export.losses.pmdFonts,
      t.export.losses.pmdComments,
      t.export.losses.rawHtml(2), // `<b>` et `</b>`
    ]) {
      expect(message).toContain(line);
    }
    expect(message).not.toContain(t.export.losses.unsupportedImage(1));
    const html = h.written[0]?.content ?? "";
    expect(html).toContain("<title>Rapport annuel</title>");
  });

  it("annuler la question : rien n'est écrit", async () => {
    const h = harness("# Rapport\n");
    h.losses = ["style"];
    h.answer = false;
    expect(await h.exporter.run("html")).toBe("cancelled");
    expect(h.written).toEqual([]);
  });

  it("corps purement Markdown, sans perte PMD : aucune question, titre tiré du nom", async () => {
    const h = harness("# Simple\n\nTexte *simple*.\n");
    expect(await h.exporter.run("html")).toBe("written");
    expect(h.questions).toEqual([]);
    expect(h.written[0]?.content).toContain("<title>rapport</title>");
  });

  it("export PMD d'un PMD ouvert : sans objet, rien d'écrit", async () => {
    const h = harness("# R\n");
    expect(await h.exporter.run("pmd")).toBe("refused");
    expect(h.notices).toEqual([{ message: t.pmd.exportDisabled, kind: "error" }]);
    expect(h.written).toEqual([]);
  });
});

describe("X1 (0.4.0) : libellé du PDF dans le menu d'un PMD", () => {
  // I1 (0.5.0) : modifié (nom seulement). Le PDF d'un document Markdown n'est plus une
  // impression : les deux libellés sont « Exporter en PDF… », le mécanisme reste.
  it("PDF fidèle pour un PMD, nouveau PDF pour un document Markdown", () => {
    const menu = createExportMenu({ formats: EXPORT_FORMATS, onChoose: () => undefined });
    const pdf = menu.element.querySelector<HTMLElement>('[data-format="pdf"]');
    expect(pdf?.textContent).toBe(t.export.pdf);
    menu.setLabels(new Map([["pdf", t.export.pdfPmd]]));
    expect(pdf?.textContent).toBe(t.export.pdfPmd);
    menu.setLabels(new Map());
    expect(pdf?.textContent).toBe(t.export.pdf);
  });
});
