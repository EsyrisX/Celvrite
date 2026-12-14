/**
 * Détecte, dans un document Markdown, les éléments que le mode formaté ne sait
 * pas restituer fidèlement APRÈS une édition (mesuré sur le corpus
 * `tests/fixtures/`, voir son README). Sans édition, le document reste intact
 * dans tous les cas : cet avertissement concerne ce qui se passe si on modifie.
 *
 * Analyse volontairement simple (ligne par ligne) : elle ignore le contenu des
 * blocs de code délimités et du code en ligne. Elle peut signaler à tort un
 * exemple placé dans un bloc de code indenté : c'est sans danger (simple
 * avertissement), alors qu'un oubli ferait perdre des données.
 */

export type RichModeRisk = "frontMatter" | "referenceLinks" | "wikiLinks" | "math" | "rawHtml";

/** Ordre d'affichage dans l'avertissement. */
export const RISK_ORDER: readonly RichModeRisk[] = [
  "frontMatter",
  "referenceLinks",
  "wikiLinks",
  "math",
  "rawHtml",
];

/** Bloc YAML (`---`) ou TOML (`+++`) tout en haut du fichier. */
const FRONT_MATTER = /^(?:---|\+\+\+)[ \t]*\n[\s\S]*?\n(?:---|\.\.\.|\+\+\+)[ \t]*(?:\n|$)/;
/** Ouverture / fermeture de bloc de code délimité. */
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
/** Définition de lien de référence `[nom]: url` (pas une note `[^1]:`), éventuellement dans une citation. */
const REFERENCE_DEFINITION = /^(?:[ \t]*>)*[ \t]{0,3}\[(?!\^)(?:[^\]\\]|\\.)+\]:/;
/**
 * Lien wiki `[[Page]]` ou `[[Page|texte]]` (Obsidian, Foam...). Hors CommonMark :
 * après une édition, le mode formaté l'écrit `\[\[Page]]`, ce qui casse le lien.
 * Exclut `[[1]](url)`, qui est un lien Markdown classique dont le texte est `[1]`.
 * (Les `#tags` en début de ligne deviennent aussi `\#tag`, mais ils sont trop
 * fréquents pour justifier un avertissement : voir tests/fixtures/README.md.)
 */
const WIKI_LINK = /(?<!\\)\[\[[^[\]\n]+\]\](?!\()/;
/** Balise HTML ouvrante ou fermante, ou commentaire. Exclut `<https://...>` et `\<b>`. */
const HTML_TAG = /(?<!\\)<(?:\/?[A-Za-z][A-Za-z0-9-]*(?=[\s/>])|!--)/;
/** Bloc de formule `$$`. */
const MATH_BLOCK = /^[ \t]*\$\$/;
/**
 * Formule en ligne `$...$` : pas d'espace juste après le `$` ouvrant ni juste
 * avant le `$` fermant, pas de chiffre juste après (« 5 $ et 10 $ » n'en est pas une).
 */
const MATH_INLINE = /(?<![\\$])\$(?:[^\s$]|[^\s$][^$\n]*?[^\s\\$])\$(?![\d$])/;
/** Code en ligne, retiré avant l'analyse d'une ligne. */
const INLINE_CODE = /(`+)[^`]*?\1/g;

export function detectRichModeRisks(markdown: string): RichModeRisk[] {
  const found = new Set<RichModeRisk>();
  let body = markdown;

  const frontMatter = FRONT_MATTER.exec(markdown);
  if (frontMatter) {
    found.add("frontMatter");
    body = markdown.slice(frontMatter[0].length);
  }

  let fence: { char: string; length: number } | null = null;
  for (const line of body.split("\n")) {
    const fenceMatch = FENCE.exec(line);
    if (fence) {
      const marker = fenceMatch?.[1];
      if (marker?.[0] === fence.char && marker.length >= fence.length) fence = null;
      continue;
    }
    if (fenceMatch?.[1]) {
      fence = { char: fenceMatch[1][0] ?? "`", length: fenceMatch[1].length };
      continue;
    }
    const text = line.replace(INLINE_CODE, "");
    if (REFERENCE_DEFINITION.test(text)) found.add("referenceLinks");
    if (WIKI_LINK.test(text)) found.add("wikiLinks");
    if (MATH_BLOCK.test(text) || MATH_INLINE.test(text)) found.add("math");
    if (HTML_TAG.test(text)) found.add("rawHtml");
  }

  return RISK_ORDER.filter((risk) => found.has(risk));
}
