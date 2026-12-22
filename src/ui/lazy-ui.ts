/**
 * P2 : versions « à la demande » de la recherche et des dialogues d'insertion. Elles
 * ont la même interface que les vraies (`FindPanel`, `InsertDialogs`) : `main.ts` et la
 * barre d'outils ne voient pas la différence, et aucun raccourci ne change.
 *
 * Premier appui (bouton ou raccourci : Ctrl+F, Ctrl+H, Ctrl+K...) : le module est
 * chargé puis l'élément s'ouvre. Pendant le chargement, un second appui n'ouvre rien de
 * plus (pas de double ouverture) ; pour la recherche, il retient seulement si la ligne
 * « Remplacer » est demandée.
 */
import type { EditCommand } from "../editor/types";
import type { FindPanel, FindPanelDeps } from "./find-panel";
import type { InsertDialogs, InsertDialogsDeps } from "./insert-dialogs";
import { lazyModule } from "./lazy";

type FindModule = typeof import("./find-panel");
type InsertModule = typeof import("./insert-dialogs");

/** Ce que `main.ts` et la touche Échap utilisent de la recherche. */
export interface LazyFindPanel {
  open(replace: boolean): void;
  close(): void;
  readonly isOpen: boolean;
}

export function createLazyFindPanel(
  deps: FindPanelDeps,
  /** Place l'élément du panneau dans la page, une fois créé. */
  mount: (element: HTMLElement) => void,
  onError: (error: unknown) => void,
  load: () => Promise<FindModule> = () => import("./find-panel"),
): LazyFindPanel {
  const module = lazyModule(load, onError);
  let panel: FindPanel | null = null;
  /** Ouverture demandée pendant le chargement (`true` : avec « Remplacer »). */
  let requested: boolean | null = null;
  return {
    open(replace) {
      if (panel) {
        panel.open(replace);
        return;
      }
      const loading = requested !== null;
      requested = (requested ?? false) || replace;
      if (loading) return;
      void module.load().then((loaded) => {
        const wanted = requested ?? false;
        requested = null;
        if (!loaded) return;
        panel = loaded.createFindPanel(deps);
        mount(panel.element);
        panel.open(wanted);
      });
    },
    close() {
      panel?.close();
    },
    get isOpen() {
      return panel?.isOpen ?? false;
    },
  };
}

export function createLazyInsertDialogs(
  deps: InsertDialogsDeps,
  onError: (error: unknown) => void,
  load: () => Promise<InsertModule> = () => import("./insert-dialogs"),
): InsertDialogs {
  const module = lazyModule(load, onError);
  let dialogs: InsertDialogs | null = null;
  let busy = false;
  const open =
    (pick: (d: InsertDialogs) => Promise<EditCommand | null>) =>
    async (): Promise<EditCommand | null> => {
      // Un dialogue à la fois : un second appui pendant le chargement (ou pendant que
      // le dialogue est ouvert) ne fait rien.
      if (busy) return null;
      busy = true;
      try {
        const loaded = await module.load();
        if (!loaded) return null;
        dialogs ??= loaded.createInsertDialogs(deps);
        return await pick(dialogs);
      } finally {
        busy = false;
      }
    };
  return {
    link: open((d) => d.link()),
    image: open((d) => d.image()),
    codeBlock: open((d) => d.codeBlock()),
    table: open((d) => d.table()),
  };
}
