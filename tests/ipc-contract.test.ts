/**
 * Contrat IPC côté TypeScript : ce que `src/ipc` envoie à `invoke` doit avoir
 * exactement la forme décrite dans `src-tauri/ipc-contract.json` (mêmes noms de
 * commandes, mêmes clés, mêmes types). Le test Rust `ipc_contract` vérifie le même
 * fichier contre les signatures des commandes : un renommage d'un seul côté casse
 * un test au lieu de casser l'application.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../src-tauri/ipc-contract.json";
import type {
  Choice,
  FileStatus,
  LaunchItem,
  OpenOutcome,
  PmdPreview,
  PmdExportInfo,
  MarkdownPdfCheck,
  UpdateInstallOutcome,
  UpdateStatus,
  PmdPdfOutcome,
  PmdSaveAsOutcome,
  PmdSaveAsPick,
  PmdSaveOutcome,
  Recovered,
  RecoveryItem,
  ReloadOutcome,
} from "../src/ipc";

const calls: { cmd: string; args: unknown }[] = [];

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args: unknown) => {
    calls.push({ cmd, args });
    return Promise.resolve(null);
  },
}));

const {
  tauriAppMenuApi,
  tauriChoiceApi,
  tauriFileApi,
  tauriDialogApi,
  tauriDropApi,
  tauriExportApi,
  tauriImageApi,
  tauriLargeFileApi,
  tauriLaunchApi,
  tauriPmdApi,
  tauriPmdExportApi,
  tauriMarkdownPdfApi,
  tauriUpdateApi,
  tauriPmdFileApi,
  tauriRecentApi,
  tauriRecoveryApi,
  tauriWatchApi,
} = await import("../src/ipc");

/** Forme d'une valeur : clés triées pour un objet, `typeof` pour une feuille. */
function shape(value: unknown): unknown {
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, shape(v)]),
    );
  }
  return value === null ? "null" : typeof value;
}

const req = { content: "x", lineEnding: "lf" as const, hasBom: false };
const commands: Record<string, unknown> = contract.commands;

async function lastCallOf(run: () => Promise<unknown>): Promise<{ cmd: string; args: unknown }> {
  await run();
  const call = calls.at(-1);
  if (!call) throw new Error("aucun appel à invoke");
  return call;
}

describe("contrat IPC (TS -> Rust)", () => {
  beforeEach(() => {
    calls.length = 0;
  });

  const cases: [string, () => Promise<unknown>][] = [
    ["open_file_dialog", () => tauriFileApi.openDialog()],
    ["save_file", () => tauriFileApi.save(1, req)],
    ["save_file_as", () => tauriFileApi.saveAs(1, "notes.md", req)],
    ["release_document", () => tauriFileApi.release(1)],
    [
      "export_file",
      () =>
        tauriExportApi.exportFile({
          docId: 1,
          format: "html",
          title: "Exporter en HTML",
          filterName: "Page web (HTML)",
          suggestedName: "notes.md",
          content: "<!DOCTYPE html>",
        }),
    ],
    ["ask_unsaved_changes", () => tauriFileApi.askUnsavedChanges("notes.md")],
    [
      "ask_confirm",
      () => tauriDialogApi.confirm({ title: "t", message: "m", confirm: "o", cancel: "n" }),
    ],
    ["choose_image", () => tauriImageApi.chooseImage(1)],
    // La fausse réponse (null) n'est pas une image : seul l'appel compte ici.
    [
      "read_image",
      () => tauriImageApi.readImage(1, "images/mon%20image.png").catch(() => undefined),
    ],
    ["insert_dropped_image", () => tauriDropApi.insertDroppedImage(1, 3)],
    ["open_dropped", () => tauriDropApi.openDropped(4)],
    ["open_large", () => tauriLargeFileApi.open(5)],
    ["pending_launch_files", () => tauriLaunchApi.pending()],
    ["open_launched", () => tauriLaunchApi.open(4)],
    ["install_app_menu", () => tauriAppMenuApi.install("Quitter Celvrite")],
    ["file_status", () => tauriWatchApi.status(1)],
    [
      "recovery_save",
      () =>
        tauriRecoveryApi.save(3, {
          name: "Sans titre",
          docId: null,
          content: "# Brouillon\n",
          lineEnding: "lf",
          hasBom: false,
          mode: "raw",
        }),
    ],
    ["recovery_clear", () => tauriRecoveryApi.clear(3)],
    ["recovery_pending", () => tauriRecoveryApi.pending()],
    ["recovery_restore", () => tauriRecoveryApi.restore(2, 3)],
    ["recovery_discard", () => tauriRecoveryApi.discard(2)],
    ["reload_file", () => tauriWatchApi.reload(1, false)],
    // E1 (0.4.0) : corps modifié envoyé avec l'aperçu, clé avec chaque page.
    ["pmd_preview", () => tauriPmdApi.preview(1, "# Titre modifié\n")],
    ["pmd_page", () => tauriPmdApi.page(1, 0, 0)],
    ["save_pmd", () => tauriPmdFileApi.save(1, "# Titre\n")],
    ["pmd_save_as_pick", () => tauriPmdFileApi.pickSaveAs(1, "rapport.pmd", "# Titre\n")],
    ["pmd_save_as_write", () => tauriPmdFileApi.writeSaveAs(1, 3, "# Titre\n")],
    // X1, X2 (0.4.0) : exports d'un PMD.
    ["export_pmd_pdf", () => tauriPmdExportApi.exportPdf(1, "# Titre\n", "rapport.pmd")],
    ["pmd_export_info", () => tauriPmdExportApi.info(1, "# Titre\n")],
    // P5 (0.5.0) : nouvel export PDF d'un document Markdown.
    [
      "export_markdown_pdf",
      () =>
        tauriMarkdownPdfApi.exportPdf(
          1,
          "%PMD-0.1\n%PMD:meta\n%PMD:body\n# Titre\n%PMD:end\n",
          "notes.md",
        ),
    ],
    // UP2 (0.5.1) : mises à jour (appelées à l'étape 3, après l'accord de l'utilisateur).
    ["update_check", () => tauriUpdateApi.check("auto")],
    ["update_install", () => tauriUpdateApi.install()],
    // UF1 (0.5.1) : page de la release, sans argument (Rust choisit l'adresse).
    ["update_open_page", () => tauriUpdateApi.openPage()],
    // I2 (0.5.0) : vérification du nouvel export PDF, avant la question des pertes.
    [
      "check_markdown_pdf",
      () => tauriMarkdownPdfApi.check("%PMD-0.1\n%PMD:meta\n%PMD:body\n# Titre\n%PMD:end\n"),
    ],
    ["confirm_reload", () => tauriWatchApi.confirmReload(1, "ab".repeat(32))],
    [
      "ask_choice",
      () =>
        tauriChoiceApi.choose({
          title: "Fichier modifié",
          message: "Le fichier a changé.",
          safe: "Garder ma version",
          risky: "Recharger (perdre mes modifications)",
          later: "Décider plus tard",
        }),
    ],
    ["list_recent", () => tauriRecentApi.list()],
    ["open_recent", () => tauriRecentApi.open(1)],
  ];

  it.each(cases)("%s : arguments conformes au contrat", async (name, run) => {
    const call = await lastCallOf(run);
    expect(call.cmd).toBe(name);
    expect(shape(call.args)).toEqual(shape(commands[name]));
  });

  it("chaque commande du contrat est appelée par src/ipc", () => {
    expect(cases.map(([name]) => name).sort()).toEqual(Object.keys(commands).sort());
  });

  it("« Enregistrer sous » d'un nouveau document envoie docId: null", async () => {
    const call = await lastCallOf(() => tauriFileApi.saveAs(null, "a.md", req));
    expect(call.args).toMatchObject({ docId: null });
  });

  it("5.5 : lire une image d'un document jamais enregistré envoie docId: null", async () => {
    const call = await lastCallOf(() =>
      tauriImageApi.readImage(null, "/a.png").catch(() => undefined),
    );
    expect(call).toEqual({ cmd: "read_image", args: { docId: null, target: "/a.png" } });
  });

  it("6.11 : exporter un document jamais enregistré envoie docId: null", async () => {
    const call = await lastCallOf(() =>
      tauriExportApi.exportFile({
        docId: null,
        format: "html",
        title: "t",
        filterName: "f",
        suggestedName: "Sans titre",
        content: "",
      }),
    );
    expect(call.args).toMatchObject({ docId: null, format: "html" });
  });

  it("« Choisir une image » d'un document jamais enregistré envoie docId: null", async () => {
    const call = await lastCallOf(() => tauriImageApi.chooseImage(null));
    expect(call.args).toMatchObject({ docId: null });
  });
});

describe("contrat IPC : résultats (côté TypeScript)", () => {
  it("OpenedFile : les champs attendus par le front sont exactement ceux du contrat", () => {
    // Le type impose tous les champs (Required) et refuse les champs en trop :
    // un champ ajouté côté Rust sans le type TS (ou l'inverse) casse ce test.
    // 0.4.0 : `pmd` est absent pour un fichier Markdown (test suivant pour un PMD).
    const example: Required<Omit<Extract<OpenOutcome, { kind: "opened" }>, "pmd">> = {
      kind: "opened",
      docId: 1,
      path: "/a.md",
      content: "# a\n",
      lineEnding: "lf",
      hasBom: false,
      mixedLineEndings: false,
      loneCr: false,
    };
    expect(shape(example)).toEqual(shape(contract.results.OpenedFile));
    expect(example).toEqual(contract.results.OpenedFile);
  });

  it("V1 (0.4.0) : document PMD ouvert et aperçu, mêmes champs que Rust", () => {
    const pmd: Required<Extract<OpenOutcome, { kind: "opened" }>> = {
      kind: "opened",
      docId: 1,
      path: "/a.pmd",
      content: "# a\n",
      lineEnding: "lf",
      hasBom: false,
      mixedLineEndings: false,
      loneCr: false,
      pmd: {
        state: "errors",
        readOnly: [],
        problems: [
          {
            code: "unknown-id",
            message: "nothing in the document has the id `x`",
            bodyLine: 3,
            fileLine: 7,
          },
        ],
        hasLayout: false,
      },
    };
    expect(pmd).toEqual(contract.results.OpenedPmd);
    const pages: PmdPreview = {
      kind: "pages",
      count: 3,
      widthPt: "595.276",
      heightPt: "841.890",
      key: 0,
    };
    expect(pages).toEqual(contract.results.PmdPreview);
    const unavailable: PmdPreview = {
      kind: "unavailable",
      reason: "layout",
      problems: [
        {
          code: "no-font",
          message: "no embedded face at weight 700: no `font-family` is set",
          bodyLine: 1,
          fileLine: 5,
        },
      ],
    };
    expect(unavailable).toEqual(contract.results.PmdPreviewUnavailable);
  });

  it("E1, E2 (0.4.0) : enregistrer un PMD, mêmes champs que Rust", () => {
    const saved: PmdSaveOutcome = {
      kind: "saved",
      info: { state: "valid", readOnly: [], problems: [], hasLayout: true },
      layoutRecorded: true,
    };
    expect(saved).toEqual(contract.results.PmdSaved);
    const refused: PmdSaveOutcome = {
      kind: "refused",
      refusal: {
        reason: "invalid",
        problems: [
          {
            code: "raw-html",
            message: "HTML is not allowed in a valid document",
            bodyLine: 4,
            fileLine: 8,
          },
        ],
      },
    };
    expect(refused).toEqual(contract.results.PmdSaveRefused);
    const pick: Required<PmdSaveAsPick> = {
      token: 3,
      format: "markdown",
      name: "rapport.md",
      losses: ["assetImages", "fonts"],
    };
    expect(pick).toEqual(contract.results.PmdSaveAsPick);
    const savedAs: PmdSaveAsOutcome = {
      kind: "saved",
      docId: 1,
      path: "/docs/rapport.md",
      pmd: null,
    };
    expect(savedAs).toEqual(contract.results.PmdSaveAsSaved);
  });

  it("X1, X2 (0.4.0) : exports d'un PMD, mêmes champs que Rust", () => {
    const written: PmdPdfOutcome = { kind: "written", path: "/docs/rapport.pdf" };
    expect(written).toEqual(contract.results.PmdPdfWritten);
    const info: PmdExportInfo = { losses: ["assetImages", "style"], title: "Rapport" };
    expect(info).toEqual(contract.results.PmdExportInfo);
  });

  it("UP2 (0.5.1) : réponses des mises à jour, mêmes champs que Rust", () => {
    const page = "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2";
    const statuses: [UpdateStatus, string][] = [
      [{ kind: "upToDate" }, "UpdateUpToDate"],
      [
        { kind: "available", version: "0.5.2", page, notifyReason: "systemPackage" },
        "UpdateAvailable",
      ],
      [{ kind: "ready", version: "0.5.2", page }, "UpdateReady"],
      [{ kind: "failed" }, "UpdateFailed"],
    ];
    for (const [status, name] of statuses) {
      expect(status, name).toEqual(contract.results[name as keyof typeof contract.results]);
    }
    const outcomes: [UpdateInstallOutcome, string][] = [
      [{ kind: "notReady" }, "UpdateInstallNotReady"],
      [{ kind: "failed", detail: "permission denied" }, "UpdateInstallFailed"],
    ];
    for (const [outcome, name] of outcomes) {
      expect(outcome, name).toEqual(contract.results[name as keyof typeof contract.results]);
    }
  });

  it("I2 (0.5.0) : vérification du nouvel export PDF, mêmes champs que Rust", () => {
    const ok: MarkdownPdfCheck = { kind: "ok" };
    expect(ok).toEqual(contract.results.MarkdownPdfCheckOk);
    const refused: MarkdownPdfCheck = {
      kind: "refused",
      refusal: {
        reason: "invalid",
        problems: [
          {
            code: "not-implemented",
            message: "right-to-left text is not implemented yet",
            bodyLine: 1,
            fileLine: 4,
          },
        ],
      },
    };
    expect(refused).toEqual(contract.results.MarkdownPdfCheckRefused);
  });

  it("6.3 : TooLarge, mêmes champs que Rust", () => {
    const example: Required<Extract<OpenOutcome, { kind: "tooLarge" }>> = {
      kind: "tooLarge",
      token: 3,
      name: "gros.md",
      size: 104_857_578,
    };
    expect(example).toEqual(contract.results.TooLarge);
  });

  it("6.1 : fichiers reçus, mêmes champs que Rust (aucun chemin)", () => {
    const example: Required<LaunchItem>[] = [{ id: 4, name: "notes.md" }];
    expect(example).toEqual(contract.results.LaunchItems);
  });

  it("6.7 : état du fichier et rechargement, mêmes champs que Rust", () => {
    const status: Required<FileStatus> = {
      state: "changed",
      stamp: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    };
    expect(status).toEqual(contract.results.FileStatus);
    const large: ReloadOutcome = { kind: "tooLarge", size: 104857578 };
    expect(large).toEqual(contract.results.ReloadTooLarge);
    const reloaded: ReloadOutcome = {
      kind: "reloaded",
      docId: 1,
      path: "/a.md",
      content: "# a\n",
      lineEnding: "lf",
      hasBom: false,
      mixedLineEndings: false,
      loneCr: false,
      stamp: "ab".repeat(32),
    };
    expect(reloaded).toEqual(contract.results.Reloaded);
    const choice: Choice = "risky";
    expect(choice).toBe(contract.results.Choice);
  });

  it("6.8 : copies de récupération, mêmes champs que Rust (aucun chemin envoyé)", () => {
    const item: Required<RecoveryItem> = {
      id: 2,
      name: "notes.md",
      savedAt: 1766325600000,
      hasPath: true,
      fileChanged: false,
      fileMissing: false,
    };
    expect(item).toEqual(contract.results.RecoveryItem);
    // E3 (0.4.0) : `pmd` est absent d'une copie Markdown.
    const recovered: Required<Omit<Recovered, "pmd">> = {
      content: "# Brouillon\n",
      lineEnding: "crlf",
      hasBom: true,
      mode: "rich",
      docId: 1,
      path: "/notes.md",
      fileChanged: true,
    };
    expect(recovered).toEqual(contract.results.Recovered);
  });
});
