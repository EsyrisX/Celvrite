// @vitest-environment jsdom
/**
 * 6.11 : commande « Exporter » (contrôleur commun à tous les formats) et 6.13 :
 * impression dans un cadre isolé.
 *
 * - L'export ne modifie JAMAIS le document ni son état « enregistré » (vrais
 *   éditeurs, deux modes, document modifié ou non) ;
 * - pertes : une question les liste AVANT toute écriture ; « Annuler » : rien
 *   n'est écrit ; aucune perte : aucune question ;
 * - écriture par Rust seulement (`export_file`), chemin jamais choisi par le front ;
 * - PDF : la page est imprimée dans un cadre `sandbox` sans scripts, jamais dans la
 *   page de l'application.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExportController, lossesMessage, type ExportDeps } from "../src/commands/export";
import { loadExportFormat, exportFormats } from "../src/export/formats";
import { printHtml, PrintUnavailable } from "../src/export/print-frame";
import type { ExportApi, ConfirmText, MarkdownPdfApi } from "../src/ipc";
import { t } from "../src/i18n";
import { createTabsFixture, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";
import { createExportMenu } from "../src/ui/export-menu";

let fx: TabsFixture | null = null;
afterEach(() => {
  fx?.destroy();
  fx = null;
  for (const frame of document.querySelectorAll("iframe")) frame.remove();
});

const settle = async (rounds = 20): Promise<void> => {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
};

interface Harness {
  readonly exporter: ExportController;
  readonly written: Parameters<ExportApi["exportFile"]>[0][];
  readonly questions: ConfirmText[];
  readonly printed: string[];
  /** I1 (0.5.0) : documents PMD vérifiés, puis écrits en PDF par Rust (simulé). */
  readonly checked: string[];
  readonly pdfs: Parameters<MarkdownPdfApi["exportPdf"]>[];
  readonly notices: { message: string; kind: string }[];
  answer: boolean;
  path: string | null;
}

function harness(document: ExportDeps["document"], overrides: Partial<ExportDeps> = {}): Harness {
  const h: Harness = {
    exporter: null as unknown as ExportController,
    written: [],
    questions: [],
    printed: [],
    checked: [],
    pdfs: [],
    notices: [],
    answer: true,
    path: "/exports/notes.html",
  };
  const exporter = new ExportController({
    document,
    loadFormat: loadExportFormat,
    services: {
      readImage: () => Promise.reject(new Error("aucune image")),
      checkPdf: (pmd) => {
        h.checked.push(pmd);
        return Promise.resolve({ kind: "ok" });
      },
    },
    markdownPdf: {
      check: () => Promise.reject(new Error("passe par services.checkPdf")),
      exportPdf: (...args) => {
        h.pdfs.push(args);
        return Promise.resolve(
          h.path === null ? { kind: "cancelled" } : { kind: "written", path: h.path },
        );
      },
    },
    api: {
      exportFile: (request) => {
        h.written.push(request);
        return Promise.resolve(h.path);
      },
    },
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
    ...overrides,
  });
  return Object.assign(h, { exporter });
}

const staticDoc =
  (markdown: string, docId: number | null = 1): ExportDeps["document"] =>
  () => ({
    markdown: () => markdown,
    name: () => "notes.md",
    docId: () => docId,
  });

describe("6.11 : l'export ne modifie jamais le document", () => {
  it.each(["raw", "rich"] as const)(
    "mode %s : document non modifié puis modifié, HTML et PDF : contenu, état « enregistré » et historique intacts",
    async (mode) => {
      fx = createTabsFixture({ defaultMode: mode });
      fx.disk.toOpen.push(opened(1, "# Titre\n\nTexte avec $x$ et `code`.\n\n- [ ] tâche\n"));
      const tab = await fx.workspace.open();
      if (!tab) throw new Error("ouverture");
      await tab.modes.applyDefaultMode(mode);
      await settle();
      expect(tab.session.mode).toBe(mode);
      const fixture = fx;
      const h = harness(() => ({
        markdown: () => tab.session.getMarkdown(),
        name: () => "doc1.md",
        docId: () => tab.store.state.docId,
      }));
      const check = async (): Promise<void> => {
        const before = {
          markdown: tab.session.getMarkdown(),
          modified: tab.session.isModified(),
          stored: { ...tab.store.state },
          undo: tab.session.getActiveState().canUndo,
        };
        expect(await h.exporter.run("html")).toBe("written");
        // I1 (0.5.0) : modifié. « pdf » est le nouveau PDF (écrit par Rust) ;
        // l'impression s'appelle « print » (Windows).
        expect(await h.exporter.run("pdf")).toBe("written");
        expect(await h.exporter.run("print")).toBe("printed");
        // R2 (0.3.0) : l'export PMD suit les mêmes règles.
        expect(await h.exporter.run("pmd")).toBe("written");
        expect(tab.session.getMarkdown()).toBe(before.markdown);
        expect(tab.session.isModified()).toBe(before.modified);
        expect(tab.store.state).toEqual(before.stored);
        expect(tab.session.getActiveState().canUndo).toBe(before.undo);
        expect(tab.session.mode).toBe(mode);
      };
      await check();
      expect(tab.session.isModified()).toBe(false);
      typeAtEnd(fixture, tab, " ajout");
      expect(tab.session.isModified()).toBe(true);
      await check();
      expect(tab.session.isModified()).toBe(true);
      // Le fichier du document n'a jamais été écrit.
      expect(fixture.disk.saves).toHaveLength(0);
      expect(h.written.map((w) => w.format)).toEqual(["html", "pmd", "html", "pmd"]);
      expect(h.printed).toHaveLength(2);
      expect(h.pdfs).toHaveLength(2);
    },
    30_000,
  );
});

describe("6.11 : question avant l'export si des éléments sont perdus", () => {
  it("aucune perte : aucune question, écriture par Rust, message avec le chemin", async () => {
    const h = harness(staticDoc("# Titre\n"));
    expect(await h.exporter.run("html")).toBe("written");
    expect(h.questions).toHaveLength(0);
    expect(h.written).toHaveLength(1);
    expect(h.written[0]).toMatchObject({
      docId: 1,
      format: "html",
      title: t.export.htmlDialogTitle,
      filterName: t.export.htmlFilter,
      suggestedName: "notes.md",
    });
    expect(h.written[0]?.content).toMatch(/^<!DOCTYPE html>/u);
    expect(h.notices).toEqual([{ message: t.export.done("/exports/notes.html"), kind: "info" }]);
  });

  it("pertes : question avec la liste ; « Annuler » : rien n'est écrit", async () => {
    const h = harness(staticDoc("<b>x</b> et [[Page]]\n\n![d](https://ex.org/a.png)\n"));
    h.answer = false;
    expect(await h.exporter.run("html")).toBe("cancelled");
    expect(h.written).toHaveLength(0);
    expect(h.questions).toHaveLength(1);
    const q = h.questions[0];
    expect(q?.title).toBe(t.export.lossesTitle);
    expect(q?.confirm).toBe(t.export.lossesConfirm);
    expect(q?.message).toContain(t.export.lossesIntro);
    expect(q?.message).toContain(t.export.losses.rawHtml(2));
    expect(q?.message).toContain(t.export.losses.wikiLinks(1));
    expect(q?.message).toContain(t.export.losses.remoteImage(1));
  });

  it("pertes acceptées : écrit", async () => {
    const h = harness(staticDoc("<b>x</b>\n"));
    expect(await h.exporter.run("html")).toBe("written");
    expect(h.questions).toHaveLength(1);
    expect(h.written).toHaveLength(1);
  });

  it("« Exporter sous » annulé : rien d'écrit, aucun message", async () => {
    const h = harness(staticDoc("# T\n"));
    h.path = null;
    expect(await h.exporter.run("html")).toBe("cancelled");
    expect(h.notices).toEqual([]);
  });

  it("document jamais enregistré : export permis, ses images relatives dans la liste", async () => {
    const h = harness(staticDoc("![a](a.png)\n", null));
    expect(await h.exporter.run("html")).toBe("written");
    expect(h.questions[0]?.message).toContain(t.export.losses.unsavedImage(1));
    expect(h.written[0]?.docId).toBeNull();
  });

  // I1 (0.5.0) : modifié. L'impression est « Imprimer… » (id `print`, Windows).
  it("PDF : liens relatifs dans la liste ; page imprimée, jamais écrite par MarkLite", async () => {
    const h = harness(staticDoc("[voir](autre.md)\n"));
    expect(await h.exporter.run("print")).toBe("printed");
    expect(h.questions[0]?.message).toContain(t.export.losses.relativeLink(1));
    expect(h.written).toHaveLength(0);
    expect(h.printed[0]).toMatch(/^<!DOCTYPE html>/u);
    expect(h.notices.at(-1)).toEqual({ message: t.export.printOpened, kind: "info" });
  });

  // I1 (0.5.0) : modifié, même raison.
  it("impression impossible : message d'erreur qui propose l'export HTML", async () => {
    const h = harness(staticDoc("# T\n"), { print: () => Promise.reject(new Error("non")) });
    expect(await h.exporter.run("print")).toBe("failed");
    expect(h.notices.at(-1)).toEqual({ message: t.export.printFailed, kind: "error" });
  });

  it("erreur de Rust à l'écriture : message, rien d'autre", async () => {
    const h = harness(staticDoc("# T\n"), {
      api: {
        // Erreur Rust telle qu'elle arrive au front ({ kind, path }), pas une Error.
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        exportFile: () => Promise.reject({ kind: "permissionDenied", path: "/x.html" }),
      },
    });
    expect(await h.exporter.run("html")).toBe("failed");
    expect(h.notices.at(-1)?.kind).toBe("error");
  });

  it("un export à la fois", async () => {
    let release: () => void = () => undefined;
    const h = harness(staticDoc("# T\n"), {
      api: {
        exportFile: () =>
          new Promise((resolve) => {
            release = () => {
              resolve("/x.html");
            };
          }),
      },
    });
    const first = h.exporter.run("html");
    await settle();
    expect(await h.exporter.run("html")).toBe("busy");
    release();
    expect(await first).toBe("written");
  });

  it("texte de la question : lignes dans l'ordre fixe", () => {
    const message = lossesMessage(
      new Map([
        ["diagramError", 1],
        ["frontMatter", 1],
      ]),
    );
    expect(message.split("\n")).toEqual([
      t.export.lossesIntro,
      `• ${t.export.losses.frontMatter}`,
      `• ${t.export.losses.diagramError(1)}`,
    ]);
  });
});

describe("6.11 : menu « Exporter »", () => {
  it("un élément par format ; clavier et souris ; textes dans fr.ts", () => {
    const chosen: string[] = [];
    // I1 (0.5.0) : modifié. Menu d'un système sans « Imprimer… » (Linux) : la liste
    // dépend du système (tests par système dans export-pdf-dom.test.ts).
    const menu = createExportMenu({
      formats: exportFormats("linux"),
      onChoose: (id) => chosen.push(id),
    });
    document.body.append(menu.element);
    const button = menu.element.querySelector("button");
    const list = menu.element.querySelector<HTMLElement>("[role=menu]");
    expect(button?.textContent).toBe(t.export.button);
    expect(button?.getAttribute("aria-haspopup")).toBe("menu");
    expect(list?.hidden).toBe(true);
    button?.click();
    expect(list?.hidden).toBe(false);
    const items = [...menu.element.querySelectorAll<HTMLElement>("[role=menuitem]")];
    // R2 (0.3.0) : PMD à la suite des exports existants (il y en avait deux).
    expect(items.map((i) => i.textContent)).toEqual([t.export.html, t.export.pdf, t.export.pmd]);
    expect(t.export.pmd).toBe("Exporter en PMD 0.1 (brouillon)…");
    expect(document.activeElement).toBe(items[0]);
    list?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(document.activeElement).toBe(items[1]);
    list?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(chosen).toEqual(["pdf"]);
    expect(list?.hidden).toBe(true);
    menu.element.remove();
  });

  it("R2 : export en cours : bouton désactivé et aria-busy, menu fermé", () => {
    // I1 (0.5.0) : modifié. EXPORT_FORMATS dépend du système ; liste de Linux, fixe.
    const menu = createExportMenu({ formats: exportFormats("linux"), onChoose: () => undefined });
    document.body.append(menu.element);
    const button = menu.element.querySelector("button");
    const list = menu.element.querySelector<HTMLElement>("[role=menu]");
    button?.click();
    expect(list?.hidden).toBe(false);
    menu.setBusy(true);
    expect(list?.hidden).toBe(true);
    expect(button?.disabled).toBe(true);
    expect(button?.getAttribute("aria-busy")).toBe("true");
    menu.setBusy(false);
    expect(button?.disabled).toBe(false);
    expect(button?.getAttribute("aria-busy")).toBe("false");
    menu.element.remove();
  });
});

describe("R2 (0.3.0) : export PMD dans l'application", () => {
  it("pertes annoncées, puis dialogue, puis écriture par Rust au format pmd", async () => {
    const order: string[] = [];
    const h = harness(staticDoc("# Titre\n\nUne formule $x$.\n"), {
      confirm: (text) => {
        order.push("question");
        expect(text.message).toContain(t.export.losses.math(1));
        return Promise.resolve(true);
      },
      api: {
        exportFile: (request) => {
          order.push("dialogue");
          h.written.push(request);
          return Promise.resolve("/exports/notes.pmd");
        },
      },
    });
    expect(await h.exporter.run("pmd")).toBe("written");
    expect(order).toEqual(["question", "dialogue"]);
    const [w] = h.written;
    expect(w?.format).toBe("pmd");
    expect(w?.title).toBe(t.export.pmdDialogTitle);
    expect(w?.filterName).toBe("PMD 0.1 (brouillon)");
    expect(w?.suggestedName).toBe("notes.md");
    expect(w?.content.startsWith("%PMD-0.1\n%PMD:meta\ntitle: Titre\n")).toBe(true);
    expect(w?.content.endsWith("%PMD:end\n")).toBe(true);
    expect(h.notices).toEqual([{ message: t.export.done("/exports/notes.pmd"), kind: "info" }]);
  });

  it("glyphes manquants : refus clair (5 caractères au plus, U+XXXX, « et N autres »), rien d'écrit", async () => {
    // P3 (0.5.0) : modifié. Le grec est désormais dans les polices ; l'hébreu non.
    const h = harness(staticDoc("Hébreu אבגדהוז et # titre\n"));
    expect(await h.exporter.run("pmd")).toBe("refused");
    expect(h.questions).toEqual([]);
    expect(h.written).toEqual([]);
    expect(h.notices).toHaveLength(1);
    const notice = h.notices[0];
    expect(notice?.kind).toBe("error");
    expect(notice?.message).toBe(
      t.export.pmdMissingGlyphs("א (U+05D0), ב (U+05D1), ג (U+05D2), ד (U+05D3), ה (U+05D4)", 2),
    );
    expect(notice?.message).toContain("et 2 autres");
  });

  it("plus de 32 niveaux : refus avec la limite de PMD, avant toute question, rien d'écrit", async () => {
    const h = harness(staticDoc(`${">".repeat(33)} trop profond\n\n<b>html</b>\n`));
    expect(await h.exporter.run("pmd")).toBe("refused");
    expect(h.questions).toEqual([]);
    expect(h.written).toEqual([]);
    expect(h.notices).toEqual([{ message: t.export.pmdTooDeep(33, 32), kind: "error" }]);
  });

  it("contenu refusé par Rust à l'écriture : message, rien n'est marqué comme fait", async () => {
    const h = harness(staticDoc("Texte simple.\n"), {
      api: {
        exportFile: () =>
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- AppError : objet comme l'envoie Rust
          Promise.reject({ kind: "invalidExportContent", path: "/x.pmd", detail: "pmd" }),
      },
    });
    expect(await h.exporter.run("pmd")).toBe("failed");
    expect(h.notices).toEqual([
      { message: t.export.failed(t.errors.invalidExportContent("pmd")), kind: "error" },
    ]);
  });

  it("indicateur d'attente pendant la préparation ; aucun double lancement", async () => {
    let release: () => void = () => undefined;
    const states: string[] = [];
    const h = harness(staticDoc("![i](a.png)\n"), {
      services: {
        readImage: () =>
          new Promise((_resolve, reject) => {
            release = () => {
              reject(new Error("illisible"));
            };
          }),
      },
      onBusy: (state) => states.push(state),
    });
    const first = h.exporter.run("pmd");
    await settle();
    expect(states).toEqual(["preparing"]);
    expect(h.exporter.running).toBe(true);
    expect(await h.exporter.run("pmd")).toBe("busy");
    expect(await h.exporter.run("html")).toBe("busy");
    release();
    expect(await first).toBe("written");
    expect(states).toEqual(["preparing", "waiting", "idle"]);
    expect(h.questions).toHaveLength(1);
    expect(h.written).toHaveLength(1);
  });

  it("refus et erreur : l'indicateur revient toujours à l'état de repos", async () => {
    const states: string[] = [];
    const h = harness(staticDoc("Émoji 🎉\n"), { onBusy: (state) => states.push(state) });
    expect(await h.exporter.run("pmd")).toBe("refused");
    expect(states).toEqual(["preparing", "waiting", "idle"]);
    states.length = 0;
    const failing = harness(staticDoc("x"), {
      loadFormat: () => Promise.reject(new Error("chargement")),
      onBusy: (state) => states.push(state),
    });
    expect(await failing.exporter.run("pmd")).toBe("failed");
    expect(states).toEqual(["preparing", "idle"]);
  });
});

describe("6.13 : impression isolée de l'application", () => {
  it("cadre sandbox sans scripts ni navigation (ni src ni srcdoc) ; page écrite dedans ; print() du cadre ; retiré après", async () => {
    const pageBefore = document.body.innerHTML;
    // print() n'existe pas dans jsdom : posé sur chaque nouvelle fenêtre de cadre ; il
    // envoie `beforeprint` comme WebView2 / Chromium.
    const print = vi.fn(function (this: Window) {
      this.dispatchEvent(new Event("beforeprint"));
    });
    const append = HTMLElement.prototype.append;
    const spy = vi.spyOn(HTMLElement.prototype, "append").mockImplementation(function (
      this: HTMLElement,
      ...nodes: (Node | string)[]
    ) {
      append.apply(this, nodes);
      for (const node of nodes) {
        if (node instanceof HTMLIFrameElement && node.contentWindow) {
          Object.defineProperty(node.contentWindow, "print", { value: print });
        }
      }
    });
    try {
      await printHtml("<!DOCTYPE html><html><body><p>Bonjour</p></body></html>");
    } finally {
      spy.mockRestore();
    }
    const frame = document.querySelector<HTMLIFrameElement>("iframe.ml-print-frame");
    if (!frame?.contentWindow || !frame.contentDocument) throw new Error("cadre absent");
    const sandbox = frame.getAttribute("sandbox")?.split(/\s+/u) ?? [];
    expect(sandbox.sort()).toEqual(["allow-modals", "allow-same-origin"]);
    expect(sandbox).not.toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-top-navigation");
    // Aucune navigation (garde 5.6) : ni src ni srcdoc, page écrite dans le document vide.
    expect(frame.hasAttribute("src")).toBe(false);
    expect(frame.hasAttribute("srcdoc")).toBe(false);
    expect(frame.contentDocument.body.textContent).toBe("Bonjour");
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    expect(print).toHaveBeenCalledTimes(1);
    frame.contentWindow.dispatchEvent(new Event("afterprint"));
    expect(document.querySelector("iframe")).toBeNull();
    // La page de l'application n'a pas changé.
    expect(document.body.innerHTML).toBe(pageBefore);
  });

  it("moteur sans impression (WebKitGTK, WKWebView) : PrintUnavailable, cadre retiré", async () => {
    vi.useFakeTimers();
    try {
      const printing = printHtml("<p>x</p>");
      const failed = expect(printing).rejects.toBeInstanceOf(PrintUnavailable);
      await vi.advanceTimersByTimeAsync(2000);
      await failed;
    } finally {
      vi.useRealTimers();
    }
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("une nouvelle impression retire le cadre précédent", async () => {
    const first = printHtml("<p>1</p>").catch(() => undefined);
    const frame = document.querySelector("iframe");
    const second = printHtml("<p>2</p>").catch(() => undefined);
    expect(frame?.isConnected).toBe(false);
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
    await Promise.all([first, second]);
  });
});
