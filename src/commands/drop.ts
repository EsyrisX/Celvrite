/**
 * Glisser-déposer (5.6), côté front. Rust a reçu les chemins et n'envoie que des
 * identifiants, des noms et des types (`DropPayload`) : ce module ne voit ni ne
 * renvoie aucun chemin.
 *
 * - Images : insérées au point de dépôt, dans l'ordre, dans l'onglet actif (en brut
 *   comme en formaté), par la commande d'édition « image » habituelle ; la chaîne
 *   insérée est calculée par Rust (`insert_dropped_image`, même logique que
 *   `choose_image`).
 * - Fichiers Markdown : ouverts par le même chemin que « Ouvrir » (onglet, décision
 *   de mode, onglet réactivé s'il est déjà ouvert).
 * - Dossiers et autres fichiers : ignorés, avec un message d'information.
 */
import { t } from "../i18n";
import type { ChosenImage, DocId, DropPayload } from "../ipc";
import type { EditCommand } from "../editor/types";
import { errorMessage } from "../ui/errors";

export interface DropDeps {
  /** Curseur de l'éditeur actif au point de dépôt (pixels CSS). */
  readonly placeCursorAt: (x: number, y: number) => boolean;
  /** Commande d'édition sur l'éditeur actif. */
  readonly execute: (command: EditCommand) => boolean;
  readonly focus: () => void;
  /** Document de l'onglet actif (`null` : jamais enregistré). */
  readonly docId: () => DocId | null;
  readonly insertImage: (docId: DocId | null, dropId: number) => Promise<ChosenImage>;
  readonly openMarkdown: (dropId: number) => Promise<unknown>;
  readonly notify: (message: string, kind: "error" | "info") => void;
  /**
   * 0.4.0 (V2) : raison de refuser les images déposées pour le document actif
   * (document PMD), ou `null`. Absent : jamais refusées.
   */
  readonly imagesRefused?: () => string | null;
}

/** Texte alternatif proposé : le nom du fichier sans son extension. */
export function altFromName(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

export async function handleDrop(payload: DropPayload, deps: DropDeps): Promise<void> {
  const images = payload.items.filter((item) => item.kind === "image");
  const markdown = payload.items.filter((item) => item.kind === "markdown");
  const ignored = payload.items.filter((item) => item.kind === "folder" || item.kind === "other");

  const refused = images.length > 0 ? (deps.imagesRefused?.() ?? null) : null;
  if (refused !== null) deps.notify(refused, "info");
  if (images.length > 0 && refused === null) {
    // Le document qui reçoit les images est celui affiché AU MOMENT du dépôt.
    const docId = deps.docId();
    deps.placeCursorAt(payload.x, payload.y);
    let absolute = false;
    for (const item of images) {
      try {
        const link = await deps.insertImage(docId, item.id);
        deps.execute({ id: "image", src: link.markdownPath, alt: altFromName(item.name) });
        absolute ||= link.absolute;
      } catch (error) {
        deps.notify(errorMessage(error), "error");
      }
    }
    if (absolute) {
      deps.notify(docId === null ? t.drop.absoluteUnsaved : t.insert.imageAbsolute, "info");
    }
    deps.focus();
  }

  for (const item of markdown) {
    // Erreurs signalées par `Workspace` (même chemin que « Ouvrir »).
    await deps.openMarkdown(item.id);
  }

  if (ignored.length > 0) {
    deps.notify(t.drop.ignored(ignored.map((item) => item.name)), "info");
  }
}
