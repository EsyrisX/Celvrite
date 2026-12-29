// @vitest-environment jsdom
/**
 * 0.5.0, étape 3 : interface du nouvel export PDF (décisions D1 à D4).
 *
 * I1 : « Exporter en PDF » = nouveau PDF (pmd-layout) sur les trois systèmes ;
 * « Imprimer… » (ancienne impression) sous Windows seulement, ni menu ni raccourci
 * sous Linux et macOS.
 * I2 : refus, puis question des pertes, puis dialogue, puis écriture ; document jamais
 * modifié. I3 : réglage A4 / Letter. I4 : refus clairs (« Imprimer… » sous Windows).
 * I5 : le PDF fidèle d'un PMD ouvert ne change pas.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createTabsFixture, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";
import { ExportController, type ExportDeps } from "../src/commands/export";
import { matchShortcut } from "../src/commands/shortcuts";
import { exportFormats, loadExportFormat } from "../src/export/formats";
import { t } from "../src/i18n";
import type { ConfirmText, MarkdownPdfApi, MarkdownPdfCheck, PmdPdfOutcome } from "../src/ipc";
import { platformFromUserAgent, type Platform } from "../src/platform";
import { createExportMenu } from "../src/ui/export-menu";
import { openSettingsPanel } from "../src/ui/settings-panel";
import { en } from "../src/i18n/en";
import { fr } from "../src/i18n/fr";
import {
  DEFAULT_SETTINGS,
  SETTINGS_KEY,
  loadSettings,
  saveSettings,
  type PdfPageSize,
  type Settings,
} from "../src/settings";

let fx: TabsFixture | null = null;
afterEach(() => {
  fx?.destroy();
  fx = null;
  document.body.replaceChildren();
});

const settle = async (rounds = 20): Promise<void> => {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
};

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

/** Une étape du nouvel export PDF, dans l'ordre où elle arrive. */
type Step = "check" | "question" | "dialog";

interface Scenario {
  /** Réponse de la vérification de Rust. */
  check?: MarkdownPdfCheck;
  /** Réponse à la question des pertes. */
  answer?: boolean;
  /** Réponse du dialogue « Exporter sous » (null : annulé). */
  path?: string | null;
  document?: ExportDeps["document"];
}

/** Contrôleur dont chaque étape est notée (I2). */
function recorder(scenario: Scenario = {}) {
  const steps: Step[] = [];
  const questions: ConfirmText[] = [];
  const notices: { message: string; kind: string }[] = [];
  const pmds: string[] = [];
  const exporter = new ExportController({
    document:
      scenario.document ??
      (() => ({ markdown: () => "# Titre\n\nTexte.\n", name: () => "notes.md", docId: () => 1 })),
    loadFormat: loadExportFormat,
    services: {
      readImage: () => Promise.reject(new Error("aucune image")),
      checkPdf: (pmd) => {
        steps.push("check");
        pmds.push(pmd);
        return Promise.resolve(scenario.check ?? { kind: "ok" });
      },
    },
    api: { exportFile: () => Promise.reject(new Error("pas de fichier texte pour un PDF")) },
    markdownPdf: {
      check: () => Promise.reject(new Error("passe par services.checkPdf")),
      exportPdf: () => {
        steps.push("dialog");
        const path = scenario.path === undefined ? "/exports/notes.pdf" : scenario.path;
        return Promise.resolve(path === null ? { kind: "cancelled" } : { kind: "written", path });
      },
    },
    confirm: (text) => {
      steps.push("question");
      questions.push(text);
      return Promise.resolve(scenario.answer ?? true);
    },
    notify: (message, kind) => {
      notices.push({ message, kind });
    },
  });
  return { exporter, steps, questions, notices, pmds };
}

/** Front matter : perte annoncée par l'export PMD, donc aussi par le PDF (D2). */
const WITH_LOSS = "---\ntitre: x\n---\n\n# Titre\n";

const RUST_REFUSAL: MarkdownPdfCheck = {
  kind: "refused",
  refusal: {
    reason: "invalid",
    problems: [{ code: "bad-image", message: "image cannot be read", bodyLine: 2, fileLine: 9 }],
  },
};

describe("I2 (0.5.0, D2) : refus, puis question des pertes, puis dialogue, puis écriture", () => {
  it("sans perte : vérification puis dialogue et écriture, aucune question", async () => {
    const r = recorder();
    expect(await r.exporter.run("pdf")).toBe("written");
    expect(r.steps).toEqual(["check", "dialog"]);
    expect(r.notices).toEqual([{ message: t.export.done("/exports/notes.pdf"), kind: "info" }]);
  });

  it("pertes : la question vient après la vérification et avant le dialogue, titre propre au PDF", async () => {
    const r = recorder({
      document: () => ({ markdown: () => WITH_LOSS, name: () => "notes.md", docId: () => 1 }),
    });
    expect(await r.exporter.run("pdf")).toBe("written");
    expect(r.steps).toEqual(["check", "question", "dialog"]);
    expect(r.questions[0]?.title).toBe(t.export.pdfLossesTitle);
    expect(t.export.pdfLossesTitle).toBe("Export PDF : éléments perdus ou modifiés");
    // Même liste que l'export PMD (D2).
    expect(r.questions[0]?.message).toContain(t.export.losses.frontMatterDropped(1));
  });

  it("refus de la vérification (Rust) : ni question ni dialogue, rien d'écrit", async () => {
    const r = recorder({
      check: RUST_REFUSAL,
      document: () => ({ markdown: () => WITH_LOSS, name: () => "notes.md", docId: () => 1 }),
    });
    expect(await r.exporter.run("pdf")).toBe("refused");
    expect(r.steps).toEqual(["check"]);
    expect(r.notices.map((n) => n.kind)).toEqual(["error"]);
  });

  it("refus du format (caractère absent des polices) : ni vérification, ni question, ni dialogue", async () => {
    const r = recorder({
      document: () => ({ markdown: () => "Fête 🎉\n", name: () => "notes.md", docId: () => 1 }),
    });
    expect(await r.exporter.run("pdf")).toBe("refused");
    expect(r.steps).toEqual([]);
    expect(r.notices.map((n) => n.kind)).toEqual(["error"]);
  });

  it("« Annuler » à la question : pas de dialogue, rien d'écrit, aucun message", async () => {
    const r = recorder({
      answer: false,
      document: () => ({ markdown: () => WITH_LOSS, name: () => "notes.md", docId: () => 1 }),
    });
    expect(await r.exporter.run("pdf")).toBe("cancelled");
    expect(r.steps).toEqual(["check", "question"]);
    expect(r.notices).toEqual([]);
  });

  it("« Annuler » au dialogue : rien d'écrit, aucun message", async () => {
    const r = recorder({ path: null });
    expect(await r.exporter.run("pdf")).toBe("cancelled");
    expect(r.steps).toEqual(["check", "dialog"]);
    expect(r.notices).toEqual([]);
  });

  it("le document envoyé à l'écriture est celui qui a été vérifié", async () => {
    const written: string[] = [];
    const r = recorder();
    const exporter = new ExportController({
      document: () => ({ markdown: () => "# A\n", name: () => "a.md", docId: () => null }),
      loadFormat: loadExportFormat,
      services: {
        readImage: () => Promise.reject(new Error("aucune image")),
        checkPdf: (pmd) => {
          r.pmds.push(pmd);
          return Promise.resolve({ kind: "ok" });
        },
      },
      api: { exportFile: () => Promise.reject(new Error("non")) },
      markdownPdf: {
        check: () => Promise.reject(new Error("non")),
        exportPdf: (docId, pmd, name) => {
          expect(docId).toBeNull();
          expect(name).toBe("a.md");
          written.push(pmd);
          return Promise.resolve({ kind: "cancelled" });
        },
      },
      confirm: () => Promise.resolve(true),
      notify: () => undefined,
    });
    expect(await exporter.run("pdf")).toBe("cancelled");
    expect(written).toEqual(r.pmds);
  });
});

/** Issues possibles d'un export, chacune doit laisser le document intact. */
const OUTCOMES: readonly [string, Scenario, string][] = [
  ["écrit", {}, "written"],
  ["« Annuler » à la question", { answer: false }, "cancelled"],
  ["« Annuler » au dialogue", { path: null }, "cancelled"],
  ["refusé par Rust", { check: RUST_REFUSAL }, "refused"],
];
const MODE_OUTCOMES = (["raw", "rich"] as const).flatMap((mode) =>
  OUTCOMES.map(([name, scenario, outcome]) => [mode, name, scenario, outcome] as const),
);

describe("I2 (0.5.0) : le document, son état « modifié » et ses récents ne changent jamais", () => {
  it.each(MODE_OUTCOMES)(
    "mode %s, export %s : contenu, « modifié », historique, mode et récents intacts",
    async (mode, _name, scenario, outcome) => {
      fx = createTabsFixture({ defaultMode: mode });
      // Une formule : perte annoncée (D2), donc la question est posée ; pas de front
      // matter, qui garderait le mode brut (avertissement du mode formaté).
      fx.disk.toOpen.push(opened(1, "# Titre\n\nTexte avec $x$ et `code`.\n"));
      const tab = await fx.workspace.open();
      if (!tab) throw new Error("ouverture");
      await tab.modes.applyDefaultMode(mode);
      await settle();
      expect(tab.session.mode).toBe(mode);
      const recents = new Map(fx.disk.recent);
      const r = recorder({
        ...scenario,
        document: () => ({
          markdown: () => tab.session.getMarkdown(),
          name: () => "doc1.md",
          docId: () => tab.store.state.docId,
        }),
      });
      const check = async (): Promise<void> => {
        const before = {
          markdown: tab.session.getMarkdown(),
          modified: tab.session.isModified(),
          stored: { ...tab.store.state },
          undo: tab.session.getActiveState().canUndo,
        };
        expect(await r.exporter.run("pdf")).toBe(outcome);
        expect(tab.session.getMarkdown()).toBe(before.markdown);
        expect(tab.session.isModified()).toBe(before.modified);
        expect(tab.store.state).toEqual(before.stored);
        expect(tab.session.getActiveState().canUndo).toBe(before.undo);
        expect(tab.session.mode).toBe(mode);
      };
      await check();
      expect(tab.session.isModified()).toBe(false);
      typeAtEnd(fx, tab, " ajout");
      expect(tab.session.isModified()).toBe(true);
      await check();
      expect(tab.session.isModified()).toBe(true);
      // La formule est bien annoncée (sauf refus, avant toute question).
      expect(r.steps.includes("question")).toBe(outcome !== "refused");
      // Le fichier du document n'a jamais été écrit ; les récents n'ont pas changé.
      expect(fx.disk.saves).toEqual([]);
      expect(fx.disk.recent).toEqual(recents);
    },
    30_000,
  );
});

describe("I3 (0.5.0, D4) : réglage A4 / Letter", () => {
  it("A4 par défaut ; enregistré comme les autres réglages ; valeur inconnue : A4", () => {
    expect(DEFAULT_SETTINGS.pdfPage).toBe("a4");
    const stored: Record<string, string> = {};
    const storage = {
      getItem: (k: string) => stored[k] ?? null,
      setItem: (k: string, v: string) => (stored[k] = v),
    };
    expect(saveSettings(storage, { ...DEFAULT_SETTINGS, pdfPage: "letter" })).toBe(true);
    expect(loadSettings(storage).pdfPage).toBe("letter");
    stored[SETTINGS_KEY] = JSON.stringify({ ...DEFAULT_SETTINGS, pdfPage: "a3" });
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
  });

  it("dans les Paramètres : liste A4 / Letter, choix enregistré", async () => {
    const saved: Settings[] = [];
    const result = openSettingsPanel({
      current: () => DEFAULT_SETTINGS,
      apply: () => undefined,
      save: (s) => {
        saved.push(s);
        return true;
      },
      notifyError: () => undefined,
      restoreFocus: () => undefined,
    });
    const field = document.querySelector<HTMLSelectElement>('select[name="pdfPage"]');
    if (!field) throw new Error("champ pdfPage absent");
    expect(field.value).toBe("a4");
    expect([...field.options].map((o) => [o.value, o.textContent])).toEqual([
      ["a4", t.settings.pdfPages.a4],
      ["letter", t.settings.pdfPages.letter],
    ]);
    expect(document.body.textContent).toContain(t.settings.pdfPage);
    field.value = "letter";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    const save = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === t.settings.save,
    );
    save?.click();
    expect((await result)?.pdfPage).toBe("letter");
    expect(saved.map((s) => s.pdfPage)).toEqual(["letter"]);
  });

  it("deux langues : textes du réglage en français et en anglais", () => {
    expect(fr.settings.pdfPage).toBe("Page du PDF");
    expect(en.settings.pdfPage).toBe("PDF page");
    expect(en.settings.pdfPages.letter).toBe("Letter (8.5 × 11 in)");
    expect(fr.settings.pdfPages.letter).toBe("Letter (8,5 × 11 pouces)");
    expect(en.settings.pdfPageHint).toContain("next export");
  });

  it("appliqué au prochain export : la page est relue à chaque export", async () => {
    let page: PdfPageSize = "a4";
    const checked: string[] = [];
    const exporter = new ExportController({
      document: () => ({ markdown: () => "# Titre\n", name: () => "n.md", docId: () => 1 }),
      loadFormat: loadExportFormat,
      services: {
        readImage: () => Promise.reject(new Error("aucune image")),
        checkPdf: (pmd) => {
          checked.push(pmd);
          return Promise.resolve({ kind: "ok" });
        },
        pdfPage: () => page,
      },
      api: { exportFile: () => Promise.reject(new Error("non")) },
      markdownPdf: {
        check: () => Promise.reject(new Error("non")),
        exportPdf: () => Promise.resolve({ kind: "cancelled" }),
      },
      confirm: () => Promise.resolve(true),
      notify: () => undefined,
    });
    await exporter.run("pdf");
    page = "letter";
    await exporter.run("pdf");
    expect(checked[0]).toContain("size: A4;");
    expect(checked[1]).toContain("size: letter;");
    expect(checked[1]).toContain('content: counter(page) " / " counter(pages);');
    // Seule la règle @page change.
    const strip = (pmd: string): string => pmd.replace(/size: [A-Za-z0-9]+;/u, "");
    expect(strip(checked[1] ?? "")).toBe(strip(checked[0] ?? ""));
  });
});

/** Contrôleur d'un système avec ou sans « Imprimer… » (I4). */
function refusalHarness(
  markdown: string,
  offerPrint: boolean,
  answer: boolean,
  check?: MarkdownPdfCheck,
) {
  const steps: string[] = [];
  const questions: ConfirmText[] = [];
  const notices: { message: string; kind: string }[] = [];
  const exporter = new ExportController({
    document: () => ({ markdown: () => markdown, name: () => "notes.md", docId: () => 1 }),
    loadFormat: loadExportFormat,
    services: {
      readImage: () => Promise.reject(new Error("aucune image")),
      checkPdf: () => {
        steps.push("check");
        return Promise.resolve(check ?? { kind: "ok" });
      },
    },
    api: { exportFile: () => Promise.reject(new Error("non")) },
    markdownPdf: {
      check: () => Promise.reject(new Error("non")),
      exportPdf: () => {
        steps.push("pdf");
        return Promise.resolve({ kind: "written", path: "/x.pdf" });
      },
    },
    offerPrint,
    confirm: (text) => {
      steps.push("question");
      questions.push(text);
      return Promise.resolve(answer);
    },
    print: () => {
      steps.push("print");
      return Promise.resolve();
    },
    notify: (message, kind) => {
      notices.push({ message, kind });
    },
  });
  return { exporter, steps, questions, notices };
}

const HEBREW = "שלום עולם\n";
const ARABIC = "مرحبا\n";
/** Sept caractères absents des polices : cinq cités, « et 2 autres ». */
const MISSING = "🎉 中文 ☃ ✈ 💡 🚀\n";

const layout = (code: string, message: string): MarkdownPdfCheck => ({
  kind: "refused",
  refusal: { reason: "invalid", problems: [{ code, message, bodyLine: 1, fileLine: 5 }] },
});

describe("I4 (0.5.0, D3) : refus clairs, avant tout dialogue, rien d'écrit", () => {
  it("caractères absents des polices : les cinq premiers cités, « et 2 autres »", async () => {
    const h = refusalHarness(MISSING, false, true);
    expect(await h.exporter.run("pdf")).toBe("refused");
    expect(h.steps).toEqual([]);
    expect(h.notices).toEqual([
      {
        kind: "error",
        message:
          "Export PDF refusé, rien n'a été écrit : ces caractères n'existent pas dans les polices du PDF : 🎉 (U+1F389), 中 (U+4E2D), 文 (U+6587), ☃ (U+2603), ✈ (U+2708) et 2 autres.",
      },
    ]);
  });

  it.each([
    ["hébreu", HEBREW, "ש (U+05E9), ל (U+05DC), ו (U+05D5), ם (U+05DD), ע (U+05E2)"],
    // Six lettres arabes distinctes : cinq citées, « et 1 autre ».
    [
      "arabe, plus long",
      "مرحبا بك\n",
      "م (U+0645), ر (U+0631), ح (U+062D), ب (U+0628), ا (U+0627) et 1 autre",
    ],
    ["arabe", ARABIC, "م (U+0645), ر (U+0631), ح (U+062D), ب (U+0628), ا (U+0627)"],
  ])(
    "écriture de droite à gauche (%s) : message propre, sans parler de police",
    async (_n, md, list) => {
      const h = refusalHarness(md, false, true);
      expect(await h.exporter.run("pdf")).toBe("refused");
      expect(h.steps).toEqual([]);
      const message = h.notices[0]?.message ?? "";
      expect(message).toBe(
        `Export PDF refusé, rien n'a été écrit : l'écriture de droite à gauche (hébreu, arabe…) n'est pas encore prise en charge par la mise en page du PDF (${list}).`,
      );
      expect(message).not.toMatch(/police/u);
    },
  );

  it("hébreu et émoji mêlés : la raison donnée est l'écriture, seuls ses caractères cités", async () => {
    const h = refusalHarness("🎉 א\n", false, true);
    await h.exporter.run("pdf");
    expect(h.notices[0]?.message).toContain("(א (U+05D0))");
    expect(h.notices[0]?.message).not.toContain("U+1F389");
  });

  it.each([
    ["not-implemented", "right-to-left text is not implemented yet", "droite à gauche"],
    [
      "unsupported-script",
      "`ܐ` (U+0710) is Syriac, which layout version 1 does not support",
      "droite à gauche",
    ],
    ["bad-image", "image cannot be read", "bad-image : image cannot be read"],
  ])(
    "refus de la mise en page (Rust, %s) : message clair, ni question ni dialogue",
    async (code, message, expected) => {
      const h = refusalHarness("# Titre\n", false, true, layout(code, message));
      expect(await h.exporter.run("pdf")).toBe("refused");
      expect(h.steps).toEqual(["check"]);
      expect(h.notices[0]?.message).toContain(expected);
      expect(h.notices[0]?.message).toMatch(/^Export PDF refusé, rien n'a été écrit : /u);
    },
  );

  it("imbrication trop profonde : refus avec la limite", async () => {
    const h = refusalHarness(`${"> ".repeat(40)}x\n`, false, true);
    expect(await h.exporter.run("pdf")).toBe("refused");
    expect(h.notices[0]?.message).toMatch(/imbrique 40 niveaux .* au plus 32\./u);
  });

  it.each([
    ["caractère absent", MISSING, undefined],
    ["droite à gauche", HEBREW, undefined],
    ["mise en page", "# Titre\n", layout("bad-image", "image cannot be read")],
  ] as const)(
    "Windows, %s : la question propose « Imprimer… », qui ouvre l'impression actuelle",
    async (_n, md, check) => {
      const h = refusalHarness(md, true, true, check);
      expect(await h.exporter.run("pdf")).toBe("printed");
      const question = h.questions[0];
      expect(question?.title).toBe(t.export.pdfRefusedTitle);
      expect(question?.confirm).toBe(t.export.print);
      expect(question?.cancel).toBe(t.export.close);
      expect(question?.message).toMatch(/^Export PDF refusé, rien n'a été écrit : /u);
      expect(question?.message).toContain(t.export.pdfRefusedPrint);
      expect(h.steps).not.toContain("pdf");
      expect(h.steps.at(-1)).toBe("print");
      expect(h.notices.at(-1)).toEqual({ message: t.export.printOpened, kind: "info" });
    },
  );

  it("Windows, « Fermer » : ni impression ni PDF, aucun autre message", async () => {
    const h = refusalHarness(HEBREW, true, false);
    expect(await h.exporter.run("pdf")).toBe("refused");
    expect(h.steps).toEqual(["question"]);
    expect(h.notices).toEqual([]);
  });

  it("Linux et macOS : simple message, aucune question, rien à imprimer", async () => {
    const h = refusalHarness(HEBREW, false, true);
    expect(await h.exporter.run("pdf")).toBe("refused");
    expect(h.questions).toEqual([]);
    expect(h.steps).not.toContain("print");
    expect(h.notices[0]?.message).not.toContain(t.export.print);
  });
});

describe("I5 (0.5.0) : le PDF d'un PMD ouvert ne change pas (PDF fidèle de la 0.4.0)", () => {
  /** Contrôleur complet (Windows : « Imprimer… » existe) pour un PMD ouvert. */
  function pmdHarness(pdf: PmdPdfOutcome) {
    const steps: string[] = [];
    const notices: { message: string; kind: string }[] = [];
    const exporter = new ExportController({
      document: () => ({
        markdown: () => "# Rapport\n\nשלום\n",
        name: () => "rapport.pmd",
        docId: () => 7,
        pmd: () => true,
      }),
      loadFormat: (id) => {
        steps.push(`format:${id}`);
        return loadExportFormat(id);
      },
      services: {
        readImage: () => Promise.reject(new Error("aucune image")),
        checkPdf: () => {
          steps.push("checkPdf");
          return Promise.resolve({ kind: "ok" });
        },
        pdfPage: () => "letter",
      },
      api: { exportFile: () => Promise.reject(new Error("non")) },
      pmd: {
        exportPdf: (docId, body, name) => {
          steps.push(`export_pmd_pdf:${String(docId)}:${name}:${body.length}`);
          return Promise.resolve(pdf);
        },
        info: () => Promise.resolve({ losses: [], title: null }),
      },
      markdownPdf: {
        check: () => Promise.reject(new Error("non")),
        exportPdf: () => {
          steps.push("export_markdown_pdf");
          return Promise.resolve({ kind: "written", path: "/x.pdf" });
        },
      },
      offerPrint: true,
      confirm: () => {
        steps.push("question");
        return Promise.resolve(true);
      },
      print: () => {
        steps.push("print");
        return Promise.resolve();
      },
      notify: (message, kind) => {
        notices.push({ message, kind });
      },
    });
    return { exporter, steps, notices };
  }

  it("« Exporter en PDF » : export_pmd_pdf avec le corps actuel ; ni écrivain, ni vérification, ni page réglée", async () => {
    const h = pmdHarness({ kind: "written", path: "/exports/rapport.pdf" });
    expect(await h.exporter.run("pdf")).toBe("written");
    // L'hébreu du corps n'est pas refusé par le nouvel export : c'est Rust (PDF fidèle)
    // qui décide, comme en 0.4.0.
    expect(h.steps).toEqual([
      `export_pmd_pdf:7:rapport.pmd:${String("# Rapport\n\nשלום\n".length)}`,
    ]);
    expect(h.notices).toEqual([{ message: t.export.done("/exports/rapport.pdf"), kind: "info" }]);
  });

  it("refus du PDF fidèle : message de l'enregistrement, sans proposer « Imprimer… »", async () => {
    const h = pmdHarness({
      kind: "refused",
      refusal: {
        reason: "invalid",
        problems: [{ code: "raw-html", message: "HTML is not allowed", bodyLine: 3, fileLine: 9 }],
      },
    });
    expect(await h.exporter.run("pdf")).toBe("refused");
    expect(h.steps).toHaveLength(1);
    expect(h.steps[0]).toMatch(/^export_pmd_pdf:/u);
    expect(h.notices[0]?.message).not.toMatch(/^Export PDF refusé/u);
    expect(h.notices[0]?.message).toContain("3");
  });

  it("« Imprimer… » refusé pour un PMD, et indisponible dans le menu avec sa raison", async () => {
    const h = pmdHarness({ kind: "cancelled" });
    expect(await h.exporter.run("print")).toBe("refused");
    expect(h.steps).toEqual([]);
    expect(h.notices).toEqual([{ message: t.pmd.printDisabled, kind: "error" }]);
    const menu = createExportMenu({ formats: exportFormats("windows"), onChoose: () => undefined });
    menu.setUnavailable(new Map([["print", t.pmd.printDisabled]]));
    const print = menu.element.querySelector<HTMLElement>('[data-format="print"]');
    expect(print?.getAttribute("aria-disabled")).toBe("true");
    expect(print?.title).toBe(t.pmd.printDisabled);
    expect(menu.element.querySelector('[data-format="pdf"]')?.hasAttribute("aria-disabled")).toBe(
      false,
    );
  });
});

describe("Complément de l'étape 4 (0.5.0) : la question des pertes rappelle « Imprimer… » sous Windows", () => {
  /** Question des pertes du nouveau PDF, sur un système avec ou sans « Imprimer… ». */
  async function question(markdown: string, offerPrint: boolean): Promise<string> {
    const questions: ConfirmText[] = [];
    const exporter = new ExportController({
      document: () => ({ markdown: () => markdown, name: () => "n.md", docId: () => 1 }),
      loadFormat: loadExportFormat,
      services: {
        readImage: () => Promise.reject(new Error("aucune image")),
        checkPdf: () => Promise.resolve({ kind: "ok" }),
      },
      api: { exportFile: () => Promise.reject(new Error("non")) },
      markdownPdf: {
        check: () => Promise.reject(new Error("non")),
        exportPdf: () => Promise.resolve({ kind: "cancelled" }),
      },
      offerPrint,
      confirm: (text) => {
        questions.push(text);
        return Promise.resolve(false);
      },
      notify: () => undefined,
    });
    await exporter.run("pdf");
    return questions[0]?.message ?? "";
  }

  it.each([
    ["formule", "Aire : $x^2$.\n"],
    ["diagramme", "```mermaid\ngraph TD; A-->B\n```\n"],
    ["couleurs du code", "```python\nprint(1)\n```\n"],
  ])("Windows, %s perdu(es) : la phrase est ajoutée", async (_n, markdown) => {
    const message = await question(markdown, true);
    expect(message).toContain(t.export.lossesIntro);
    expect(message.endsWith(`\n\n${t.export.pdfLossesPrintKeeps}`)).toBe(true);
    expect(t.export.pdfLossesPrintKeeps).toContain("« Imprimer… » garde les formules");
  });

  it("Linux et macOS : pas de phrase (pas d'« Imprimer… »)", async () => {
    expect(await question("Aire : $x^2$.\n", false)).not.toContain(t.export.pdfLossesPrintKeeps);
  });

  it("Windows, autre perte seulement (front matter) : pas de phrase", async () => {
    const message = await question("---\nt: x\n---\n\n# Titre\n", true);
    expect(message).toContain(t.export.lossesIntro);
    expect(message).not.toContain(t.export.pdfLossesPrintKeeps);
  });
});
