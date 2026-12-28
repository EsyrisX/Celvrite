/**
 * E1, E2 (0.4.0) : après un refus d'enregistrer un PMD (message, sortie en `.md`) et
 * « Enregistrer sous » d'un PMD (PMD ou Markdown, pertes annoncées avant
 * l'écriture). Chargé par `import()` au premier besoin (`FileController`,
 * `check-bundle`) : le paquet initial reste sous 450 Ko.
 *
 * Toutes les dépendances viennent du `FileController` (`PmdSaveContext`) : la logique
 * se teste sans Tauri ni DOM, et les règles restent les siennes (verrou d'opération,
 * « enregistré » seulement après une écriture réussie, pour la version écrite).
 */
import type { DocumentContent } from "../editor/types";
import { t } from "../i18n";
import type { ConfirmText, MarkdownLoss, PmdFileApi, PmdInfo, PmdRefusal } from "../ipc";
import type { DocumentStore } from "../state/document";
import { MAX_PROBLEMS, problemSentence } from "../ui/pmd-refusal";
import { displayName } from "../ui/title";

export interface PmdSaveContext {
  readonly api: PmdFileApi;
  readonly editor: DocumentContent;
  readonly store: DocumentStore;
  readonly confirm: ((text: ConfirmText) => Promise<boolean>) | undefined;
  readonly notifyError: (message: string) => void;
  /** Restrictions de l'éditeur pour la sorte du document (PMD ou Markdown). */
  readonly restrict: (pmd: PmdInfo | null) => void;
  /** Le document est devenu un document Markdown (mode formaté possible). */
  readonly becameMarkdown: () => void;
  /** Enregistrement réussi (abonnés du `FileController`). */
  readonly saved: () => void;
}

/** Message complet d'un refus, sur plusieurs lignes (au plus `MAX_PROBLEMS` erreurs). */
export function pmdRefusalMessage(refusal: PmdRefusal): string {
  const r = t.pmd.refused;
  switch (refusal.reason) {
    case "readOnly":
      return r.readOnly;
    case "diskNotPmd":
      return r.diskNotPmd;
    case "layoutNotRecorded":
    case "markerLine":
    case "invalid": {
      const title = refusal.reason === "layoutNotRecorded" ? r.layoutNotRecorded : r.title;
      const lines = refusal.problems.slice(0, MAX_PROBLEMS).map(problemSentence);
      const rest = refusal.problems.length - MAX_PROBLEMS;
      if (rest > 0) lines.push(t.pmd.more(rest));
      return [title, ...lines].join("\n");
    }
  }
}

/**
 * Refus d'un enregistrement : le message (ligne du corps, comment corriger) et la
 * sortie de secours « Enregistrer sous… » en `.md`. `true` si la copie Markdown a été
 * enregistrée (une fermeture peut alors continuer).
 */
export async function offerMarkdown(ctx: PmdSaveContext, refusal: PmdRefusal): Promise<boolean> {
  const message = pmdRefusalMessage(refusal);
  if (ctx.confirm === undefined) {
    ctx.notifyError(message);
    return false;
  }
  const r = t.pmd.refused;
  const wanted = await ctx.confirm({
    title: r.dialogTitle,
    message: `${message}\n\n${r.offer}`,
    confirm: r.saveAsMarkdown,
    cancel: r.close,
  });
  return wanted ? saveAsPmd(ctx, true) : false;
}

/**
 * « Enregistrer sous » d'un PMD. Le dialogue propose PMD et Markdown (Rust) ; en
 * Markdown, les pertes sont annoncées AVANT l'écriture ; en PMD, même tête, même
 * queue, même vérification. `markdown` : nom proposé en `.md` (après un refus).
 */
export async function saveAsPmd(ctx: PmdSaveContext, markdown: boolean): Promise<boolean> {
  const state = ctx.store.state;
  if (state.docId === null) return false;
  const name = displayName(state);
  const suggested = markdown ? `${name.replace(/\.pmd$/iu, "")}.md` : name;
  const { content, marker } = ctx.editor.snapshot();
  const pick = await ctx.api.pickSaveAs(state.docId, suggested, content);
  if (pick === null) return false;
  if (pick.format === "markdown" && pick.losses.length > 0) {
    if (!(await confirmLosses(ctx, pick.name, pick.losses))) return false;
  }
  const outcome = await ctx.api.writeSaveAs(state.docId, pick.token, content);
  if (outcome.kind === "refused") {
    ctx.notifyError(pmdRefusalMessage(outcome.refusal));
    return false;
  }
  ctx.store.update({ docId: outcome.docId, path: outcome.path, pmd: outcome.pmd });
  ctx.restrict(outcome.pmd);
  if (outcome.pmd === null) ctx.becameMarkdown();
  ctx.editor.markSaved(marker);
  ctx.saved();
  return true;
}

/**
 * M1 (0.4.1) : directives et attributs restent dans le corps enregistré, comme texte
 * sans effet ; ils ne sont pas perdus.
 */
const KEPT_AS_TEXT: ReadonlySet<MarkdownLoss> = new Set(["directives", "attributes"]);

/** Question des pertes d'un enregistrement en Markdown. Sans dialogue : refus. */
async function confirmLosses(
  ctx: PmdSaveContext,
  name: string,
  losses: readonly MarkdownLoss[],
): Promise<boolean> {
  if (ctx.confirm === undefined) return false;
  const l = t.pmd.losses;
  return ctx.confirm({
    title: l.title,
    message: l.message(
      name,
      losses.filter((loss) => !KEPT_AS_TEXT.has(loss)).map((loss) => `• ${l.items[loss]}`),
      losses.filter((loss) => KEPT_AS_TEXT.has(loss)).map((loss) => `• ${l.items[loss]}`),
    ),
    confirm: l.confirm,
    cancel: l.cancel,
  });
}
