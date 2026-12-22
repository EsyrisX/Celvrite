/**
 * P4 : chargement du langage Markdown du mode brut (`raw-language.ts`, fichier à part
 * du paquet initial). `main.ts` l'attend avant de créer les éditeurs ; `raw.ts` le lit
 * à la création de chaque éditeur. Module sans dépendance (ni CodeMirror ni textes) :
 * les tests le chargent avant tout le reste (`tests/helpers/raw-language-setup.ts`).
 */
import type { Extension } from "@codemirror/state";

let markdownSupport: Extension | null = null;
let markdownLoading: Promise<void> | null = null;

/**
 * Charge le langage (une seule fois). Un échec est renvoyé à l'appelant ; un nouvel
 * appel réessaie.
 */
export function loadRawLanguage(
  load: () => Promise<{ rawMarkdownLanguage(): Extension }> = () => import("./raw-language"),
): Promise<void> {
  markdownLoading ??= load().then(
    (module) => {
      markdownSupport = module.rawMarkdownLanguage();
    },
    (error: unknown) => {
      markdownLoading = null;
      throw error;
    },
  );
  return markdownLoading;
}

/** Langage chargé, ou `null` (pas encore chargé, ou échec : texte sans coloration). */
export function currentRawLanguage(): Extension | null {
  return markdownSupport;
}
