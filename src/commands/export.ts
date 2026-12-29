/**
 * 6.11 : commande « Exporter » (tous formats). Ne connaît que l'interface commune
 * (`export/types.ts`) : ajouter un format ne change rien ici.
 *
 * Déroulement : texte du document lu (jamais modifié : ni contenu, ni historique,
 * ni état « enregistré ») → résultat produit par le format → si des éléments sont
 * perdus ou modifiés, une question les liste AVANT toute écriture → fichier écrit
 * par Rust (« Exporter sous ») ou page envoyée à l'impression (PDF).
 *
 * R2 (0.3.0) : un format peut refuser l'export (PMD : caractères sans glyphe, plus de
 * 32 niveaux) : son message est affiché, AVANT toute question et tout dialogue, et
 * rien n'est écrit. Pendant la préparation (lecture des images, polices), `onBusy`
 * signale l'attente ; un seul export à la fois (« busy »).
 *
 * X1, X2 (0.4.0) : document PMD ouvert. PDF : le PDF fidèle de `pmd-layout`, produit
 * et écrit par Rust (`export_pmd_pdf`), avec le corps actuel ; un corps refusé a le
 * message de l'enregistrement. HTML : le corps passe par l'export HTML habituel, et
 * ce que le PMD perd (images intégrées, directives, attributs, style, polices...)
 * s'ajoute à la même question. Export PMD : sans objet (menu désactivé).
 *
 * I1 (0.5.0, décision D1) : PDF d'un document Markdown par `pmd-layout` (résultat
 * `pdf`) : le format produit le document PMD et le fait vérifier par Rust ; après la
 * question des pertes, Rust ouvre « Exporter sous » et écrit le PDF
 * (`export_markdown_pdf`). « Imprimer… » (Windows) garde l'ancienne impression ; pour
 * un PMD ouvert, il est refusé (le PDF fidèle reste « Exporter en PDF »).
 *
 * I2 (0.5.0, décision D2) : ordre du nouveau PDF, refus (du format ou de la
 * vérification de Rust), puis question des pertes (titre propre au PDF), puis
 * « Exporter sous », puis écriture ; « Annuler » à chaque étape n'écrit rien.
 */
import { t } from "../i18n";
import type {
  ConfirmText,
  DocId,
  ExportApi,
  MarkdownLoss,
  MarkdownPdfApi,
  PmdExportApi,
} from "../ipc";
import type { Logger } from "../ipc/log";
import { errorMessage } from "../ui/errors";
import {
  LOSS_ORDER,
  mergeLosses,
  type ExportFormat,
  type ExportFormatId,
  type ExportServices,
  type LossKind,
  type Losses,
} from "../export/types";

export interface ExportDocument {
  /** Markdown actuel (lecture seule). */
  markdown(): string;
  /** Nom affiché (nom du fichier, ou « Sans titre »). */
  name(): string;
  docId(): DocId | null;
  /** X1, X2 (0.4.0) : document PMD ouvert. Absent : Markdown. */
  pmd?(): boolean;
}

export interface ExportDeps {
  /** Document de l'onglet actif au moment de la commande. */
  readonly document: () => ExportDocument;
  readonly loadFormat: (id: ExportFormatId) => Promise<ExportFormat>;
  readonly services: ExportServices;
  readonly api: ExportApi;
  /** X1, X2 (0.4.0) : exports d'un PMD. Absent : un PMD est exporté comme Markdown. */
  readonly pmd?: PmdExportApi;
  /** I1 (0.5.0) : écriture du nouveau PDF. Absent : un résultat `pdf` échoue avec un message. */
  readonly markdownPdf?: MarkdownPdfApi;
  /**
   * I4 (0.5.0, D3) : « Imprimer… » existe (Windows). Un refus du nouveau PDF le
   * propose alors dans sa question ; ailleurs, le refus est un simple message.
   */
  readonly offerPrint?: boolean;
  readonly confirm: (text: ConfirmText) => Promise<boolean>;
  /** Impression d'une page (PDF, 6.13). Absente : un format à imprimer échoue avec un message. */
  readonly print?: (html: string) => Promise<void>;
  readonly notify: (message: string, kind: "error" | "info") => void;
  readonly log?: Logger;
  /**
   * R2 (0.3.0) : `preparing` pendant le chargement du format et la production du
   * contenu (lecture des images, polices) ; `waiting` pendant la question des pertes,
   * le dialogue ou l'écriture ; `idle` à la fin, quelle que soit l'issue.
   */
  readonly onBusy?: (state: "preparing" | "waiting" | "idle") => void;
}

/** Une ligne de la question pour une sorte de perte. */
export function lossLine(kind: LossKind, count: number): string {
  const text = t.export.losses[kind];
  return typeof text === "string" ? text : text(count);
}

/** Texte de la question (liste dans l'ordre fixe). */
/** Pertes du nouveau PDF que « Imprimer… » (Windows) n'a pas. */
const PRINT_KEEPS: readonly LossKind[] = ["math", "diagram", "codeColors"];

export function lossesMessage(losses: Losses): string {
  const lines = LOSS_ORDER.filter((kind) => (losses.get(kind) ?? 0) > 0).map(
    (kind) => `• ${lossLine(kind, losses.get(kind) ?? 0)}`,
  );
  return `${t.export.lossesIntro}\n${lines.join("\n")}`;
}

export type ExportOutcome = "written" | "printed" | "cancelled" | "refused" | "failed" | "busy";

/** X2 : perte PMD → sorte de perte de l'export. */
const PMD_LOSS: Readonly<Record<MarkdownLoss, LossKind>> = {
  assetImages: "pmdAssetImages",
  directives: "pmdDirectives",
  attributes: "pmdAttributes",
  style: "pmdStyle",
  fonts: "pmdFonts",
  form: "pmdForm",
  comments: "pmdComments",
  signature: "pmdSignature",
};

export class ExportController {
  readonly #deps: ExportDeps;
  #running = false;

  constructor(deps: ExportDeps) {
    this.#deps = deps;
  }

  get running(): boolean {
    return this.#running;
  }

  async run(id: ExportFormatId): Promise<ExportOutcome> {
    if (this.#running) return "busy";
    this.#running = true;
    this.#deps.onBusy?.("preparing");
    try {
      return await this.#run(id);
    } catch (error) {
      this.#deps.log?.("export.échec", { format: id });
      this.#deps.notify(t.export.failed(errorMessage(error)), "error");
      return "failed";
    } finally {
      this.#running = false;
      this.#deps.onBusy?.("idle");
    }
  }

  async #run(id: ExportFormatId): Promise<ExportOutcome> {
    const doc = this.#deps.document();
    // Lecture seule : rien dans le document ni dans son état ne change.
    const base = { markdown: doc.markdown(), name: doc.name(), docId: doc.docId() };
    const pmdApi = this.#deps.pmd;
    if (doc.pmd?.() === true && pmdApi !== undefined && base.docId !== null) {
      if (id === "pdf") return this.#pmdPdf(pmdApi, base.docId, base.markdown, base.name);
      if (id === "pmd") {
        this.#deps.notify(t.pmd.exportDisabled, "error");
        return "refused";
      }
      if (id === "print") {
        this.#deps.notify(t.pmd.printDisabled, "error");
        return "refused";
      }
    }
    let source: Parameters<ExportFormat["produce"]>[0] = base;
    let pmdLosses: Losses = new Map();
    if (doc.pmd?.() === true && pmdApi !== undefined && base.docId !== null) {
      const info = await pmdApi.info(base.docId, base.markdown);
      source = { ...base, pmd: { title: info.title } };
      pmdLosses = new Map(info.losses.map((loss) => [PMD_LOSS[loss], 1]));
    }
    const format = await this.#deps.loadFormat(id);
    const produced = await format.produce(source, this.#deps.services);
    const output =
      produced.kind === "refused"
        ? produced
        : { ...produced, losses: mergeLosses(produced.losses, pmdLosses) };
    this.#deps.onBusy?.("waiting");
    if (output.kind === "refused") {
      // Refus du format : message clair, aucune question, aucun dialogue, rien d'écrit.
      this.#deps.log?.("export.refusé", { format: id });
      if (output.printFallback === true && this.#deps.offerPrint === true) {
        // I4 (D3) : sous Windows, « Imprimer… » ou « Fermer » ; rien n'est écrit.
        const print = await this.#deps.confirm({
          title: t.export.pdfRefusedTitle,
          message: `${output.message}\n\n${t.export.pdfRefusedPrint}`,
          confirm: t.export.print,
          cancel: t.export.close,
        });
        if (!print) return "refused";
        this.#deps.log?.("export.impression_proposée", { format: id });
        this.#deps.onBusy?.("preparing");
        return this.#run("print");
      }
      this.#deps.notify(output.message, "error");
      return "refused";
    }
    const lossCount = [...output.losses.values()].reduce((sum, n) => sum + n, 0);
    this.#deps.log?.("export.produit", { format: id, pertes: lossCount });
    if (lossCount > 0) {
      // Complément de l'étape 4 (0.5.0, D7) : sous Windows, si le nouveau PDF perd
      // formules, diagrammes ou couleurs du code, la question rappelle que
      // « Imprimer… » les garde (jusqu'à la 0.6.0).
      const printKeeps =
        id === "pdf" &&
        this.#deps.offerPrint === true &&
        PRINT_KEEPS.some((kind) => output.losses.has(kind));
      const ok = await this.#deps.confirm({
        title: format.lossesTitle ?? t.export.lossesTitle,
        message: printKeeps
          ? `${lossesMessage(output.losses)}\n\n${t.export.pdfLossesPrintKeeps}`
          : lossesMessage(output.losses),
        confirm: t.export.lossesConfirm,
        cancel: t.export.lossesCancel,
      });
      if (!ok) return "cancelled";
    }
    if (output.kind === "pdf") {
      const api = this.#deps.markdownPdf;
      if (!api) throw new Error("export PDF indisponible");
      const outcome = await api.exportPdf(source.docId, output.pmd, source.name);
      switch (outcome.kind) {
        case "cancelled":
          return "cancelled";
        case "refused": {
          // Vérifié avant la question : n'arrive que si la mise en page change entre
          // les deux passages (même texte : ne devrait pas arriver). Rien n'est écrit.
          const first = outcome.refusal.problems[0];
          this.#deps.log?.("export.refusé", { format: id, étape: "écriture" });
          this.#deps.notify(
            t.export.pdfLayoutRefused(first?.code ?? "?", first?.message ?? "?"),
            "error",
          );
          return "refused";
        }
        case "written":
          this.#deps.log?.("export.écrit", { format: id });
          this.#deps.notify(t.export.done(outcome.path), "info");
          return "written";
      }
    }
    if (output.kind === "print") {
      const print = this.#deps.print;
      try {
        if (!print) throw new Error("impression indisponible");
        await print(output.html);
      } catch {
        this.#deps.notify(t.export.printFailed, "error");
        return "failed";
      }
      this.#deps.notify(t.export.printOpened, "info");
      return "printed";
    }
    const path = await this.#deps.api.exportFile({
      docId: source.docId,
      format: output.format,
      title: format.dialogTitle,
      filterName: format.filterLabel,
      suggestedName: source.name,
      content: output.content,
    });
    if (path === null) return "cancelled";
    this.#deps.log?.("export.écrit", { format: id });
    this.#deps.notify(t.export.done(path), "info");
    return "written";
  }

  /**
   * X1 : PDF fidèle d'un PMD. Rust vérifie le corps comme à l'enregistrement, produit
   * le PDF, puis ouvre « Exporter sous » et l'écrit ; le document ne change pas.
   */
  async #pmdPdf(
    api: PmdExportApi,
    docId: DocId,
    body: string,
    name: string,
  ): Promise<ExportOutcome> {
    const outcome = await api.exportPdf(docId, body, name);
    this.#deps.onBusy?.("waiting");
    switch (outcome.kind) {
      case "cancelled":
        return "cancelled";
      case "refused": {
        this.#deps.log?.("export.refusé", { format: "pdf-pmd", raison: outcome.refusal.reason });
        const { pmdRefusalMessage } = await import("../pmd/save-as");
        this.#deps.notify(pmdRefusalMessage(outcome.refusal), "error");
        return "refused";
      }
      case "written":
        this.#deps.log?.("export.écrit", { format: "pdf-pmd" });
        this.#deps.notify(t.export.done(outcome.path), "info");
        return "written";
    }
  }
}
