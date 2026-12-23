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
 */
import { t } from "../i18n";
import type { ConfirmText, DocId, ExportApi } from "../ipc";
import type { Logger } from "../ipc/log";
import { errorMessage } from "../ui/errors";
import {
  LOSS_ORDER,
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
}

export interface ExportDeps {
  /** Document de l'onglet actif au moment de la commande. */
  readonly document: () => ExportDocument;
  readonly loadFormat: (id: ExportFormatId) => Promise<ExportFormat>;
  readonly services: ExportServices;
  readonly api: ExportApi;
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
export function lossesMessage(losses: Losses): string {
  const lines = LOSS_ORDER.filter((kind) => (losses.get(kind) ?? 0) > 0).map(
    (kind) => `• ${lossLine(kind, losses.get(kind) ?? 0)}`,
  );
  return `${t.export.lossesIntro}\n${lines.join("\n")}`;
}

export type ExportOutcome = "written" | "printed" | "cancelled" | "refused" | "failed" | "busy";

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
    const source = { markdown: doc.markdown(), name: doc.name(), docId: doc.docId() };
    const format = await this.#deps.loadFormat(id);
    const output = await format.produce(source, this.#deps.services);
    this.#deps.onBusy?.("waiting");
    if (output.kind === "refused") {
      // Refus du format : message clair, aucune question, aucun dialogue, rien d'écrit.
      this.#deps.log?.("export.refusé", { format: id });
      this.#deps.notify(output.message, "error");
      return "refused";
    }
    const lossCount = [...output.losses.values()].reduce((sum, n) => sum + n, 0);
    this.#deps.log?.("export.produit", { format: id, pertes: lossCount });
    if (lossCount > 0) {
      const ok = await this.#deps.confirm({
        title: t.export.lossesTitle,
        message: lossesMessage(output.losses),
        confirm: t.export.lossesConfirm,
        cancel: t.export.lossesCancel,
      });
      if (!ok) return "cancelled";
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
}
