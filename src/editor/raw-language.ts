/**
 * P4 : langage Markdown du mode brut, chargé par `import()` au démarrage (voir
 * `loadRawLanguage` dans `raw.ts`), hors du paquet initial.
 *
 * `@codemirror/lang-markdown` importe statiquement `@codemirror/lang-html`, qui
 * importe les langages CSS et JavaScript (HTML écrit dans le Markdown, avec ses
 * `<style>` et `<script>`) : environ 220 Ko, sans possibilité de les écarter sans
 * changer la coloration. Ils restent donc chargés à chaque démarrage, mais dans un
 * fichier à part, AVANT la création des éditeurs : la coloration et les raccourcis du
 * mode brut sont exactement ceux d'avant.
 */
import type { Extension } from "@codemirror/state";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";

/** `markdownLanguage` = CommonMark + extensions GFM (tableaux, barré, tâches...). */
export function rawMarkdownLanguage(): Extension {
  return markdown({ base: markdownLanguage });
}
