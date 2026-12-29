// @vitest-environment jsdom
/**
 * 0.5.0, étape 3 : interface du nouvel export PDF (décisions D1 à D4).
 *
 * I1 : « Exporter en PDF » = nouveau PDF (pmd-layout) sur les trois systèmes ;
 * « Imprimer… » (ancienne impression) sous Windows seulement, ni menu ni raccourci
 * sous Linux et macOS.
 */
import { afterEach, describe, expect, it } from "vitest";
import { ExportController, type ExportDeps } from "../src/commands/export";
import { matchShortcut } from "../src/commands/shortcuts";
import { exportFormats, loadExportFormat } from "../src/export/formats";
import { t } from "../src/i18n";
import type { ConfirmText, MarkdownPdfApi, MarkdownPdfCheck } from "../src/ipc";
import { platformFromUserAgent, type Platform } from "../src/platform";
import { createExportMenu } from "../src/ui/export-menu";

afterEach(() => {
  document.body.replaceChildren();
});

/** Identifications réelles des trois WebView (relevées dans leur documentation). */
const USER_AGENTS: readonly [Platform, string][] = [
  [
    "windows",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  ],
  [
    "macos",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)",
  ],
  ["linux", "Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko)"],
  ["linux", ""],
  // jsdom sous Windows (« win32 ») : pas une WebView, donc rien de propre à Windows.
  ["linux", "Mozilla/5.0 (win32) AppleWebKit/537.36 (KHTML, like Gecko) jsdom/26.1.0"],
];

/** Menus attendus par système (I1, D1). */
const MENUS: readonly [Platform, string[]][] = [
  ["windows", ["html", "pdf", "print", "pmd"]],
  ["linux", ["html", "pdf", "pmd"]],
  ["macos", ["html", "pdf", "pmd"]],
];

describe("I1 (0.5.0, D1) : menus de l'export PDF par système", () => {
  it.each(USER_AGENTS)("système %s reconnu dans « %s »", (platform, userAgent) => {
    expect(platformFromUserAgent(userAgent)).toBe(platform);
  });

  it.each(MENUS)("%s : formats du menu %j", (platform, ids) => {
    const formats = exportFormats(platform);
    expect(formats.map((f) => f.id)).toEqual(ids);
    const menu = createExportMenu({ formats, onChoose: () => undefined });
    document.body.append(menu.element);
    const labels = [...menu.element.querySelectorAll("[role=menuitem]")].map((i) => i.textContent);
    expect(labels).toContain(t.export.pdf);
    expect(labels.includes(t.export.print)).toBe(platform === "windows");
    expect(t.export.pdf).toBe("Exporter en PDF…");
    expect(t.export.print).toBe("Imprimer…");
  });

  it.each(["windows", "linux", "macos"] as const)(
    "%s : aucun raccourci d'impression ni d'export (Ctrl+P, Cmd+P, avec Maj)",
    () => {
      for (const ctrlKey of [true, false]) {
        for (const shiftKey of [false, true]) {
          const key = {
            key: shiftKey ? "P" : "p",
            ctrlKey,
            metaKey: !ctrlKey,
            shiftKey,
            altKey: false,
          };
          expect(matchShortcut(key)).toBeNull();
        }
      }
    },
  );

  it("« Exporter en PDF » : document PMD produit, vérifié puis écrit par Rust, jamais imprimé", async () => {
    const checked: string[] = [];
    const written: Parameters<MarkdownPdfApi["exportPdf"]>[] = [];
    const printed: string[] = [];
    const questions: ConfirmText[] = [];
    const deps: ExportDeps = {
      document: () => ({
        markdown: () => "# Titre\n\nTexte.\n",
        name: () => "notes.md",
        docId: () => 4,
      }),
      loadFormat: loadExportFormat,
      services: {
        readImage: () => Promise.reject(new Error("aucune image")),
        checkPdf: (pmd): Promise<MarkdownPdfCheck> => {
          checked.push(pmd);
          return Promise.resolve({ kind: "ok" });
        },
      },
      api: { exportFile: () => Promise.reject(new Error("pas de fichier texte pour un PDF")) },
      markdownPdf: {
        check: () => Promise.reject(new Error("passe par services.checkPdf")),
        exportPdf: (...args) => {
          written.push(args);
          return Promise.resolve({ kind: "written", path: "/exports/notes.pdf" });
        },
      },
      confirm: (text) => {
        questions.push(text);
        return Promise.resolve(true);
      },
      print: (html) => {
        printed.push(html);
        return Promise.resolve();
      },
      notify: () => undefined,
    };
    const exporter = new ExportController(deps);
    expect(await exporter.run("pdf")).toBe("written");
    expect(printed).toEqual([]);
    expect(questions).toEqual([]);
    expect(checked).toHaveLength(1);
    expect(written).toEqual([[4, checked[0], "notes.md"]]);
    // Page du PDF (D4) : A4 et numéros « n / N » en bas au centre.
    expect(checked[0]).toContain("size: A4;");
    expect(checked[0]).toContain('content: counter(page) " / " counter(pages);');
    // « Imprimer… » garde l'ancienne impression.
    expect(await exporter.run("print")).toBe("printed");
    expect(printed).toHaveLength(1);
  });
});
