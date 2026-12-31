/**
 * 0.6.0 (étape 2) : bouton « Copier » des blocs de code dans le HTML exporté
 * (`docs/PDF-RENDU-ETUDE.md`, section 9.2 ; décision 12).
 *
 * - Un petit script intégré au fichier, autorisé par son EMPREINTE dans la CSP de
 *   la page (`script-src 'sha256-…'`) : aucun autre script ne peut tourner, même
 *   si un document en contenait un (le HTML brut reste échappé de toute façon).
 * - Sans JavaScript : aucun bouton (ils sont créés par le script), page complète.
 * - À l'impression : `@media print` masque les boutons (`COPY_CSS`).
 * - Il vise les `<pre>` sans classe : les blocs de code (et la source d'un
 *   diagramme en erreur), pas le front matter ni le HTML brut, qui ont une classe.
 * - Textes dans la langue de l'interface au moment de l'export, marqués `lang`
 *   (M1 : le reste du document n'a pas de langue déclarée).
 *
 * L'empreinte est une constante par langue, et non un calcul à l'export : Web
 * Crypto n'est pas utilisé ailleurs, et sa présence dans les trois WebView n'est
 * pas vérifiée. Contrôle : `tests/export-copy.test.ts` recalcule l'empreinte du
 * script réellement écrit (pour chaque dictionnaire) et la compare à celle de la
 * CSP ; il échoue si le script ou un texte change sans la constante.
 */
import type { Language } from "../i18n/language";
import type { Messages } from "../i18n/fr";

type CopyTexts = Messages["codeCopy"];

/** Délai avant le retour de « Copié » à « Copier » (comme en mode formaté). */
const DONE_MS = 1500;

/**
 * Texte exact du script. Les textes sont écrits par `JSON.stringify` (guillemets
 * et barres obliques échappés) ; `<` est échappé en plus : aucun texte ne peut
 * fermer la balise `<script>`.
 */
export function copyScript(texts: CopyTexts, language: Language): string {
  const literal = (value: string): string =>
    JSON.stringify(value).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
  return (
    `{const C=${literal(texts.button)},D=${literal(texts.done)},A=${literal(texts.exportLabel)},L=${literal(language)};` +
    'for(const p of document.querySelectorAll("pre:not([class])")){' +
    'const c=p.querySelector("code")||p,b=document.createElement("button");' +
    'b.type="button";b.className="ml-copy";b.lang=L;b.textContent=C;b.setAttribute("aria-label",A);' +
    `b.onclick=()=>navigator.clipboard.writeText(c.textContent).then(()=>{b.textContent=D;setTimeout(()=>{b.textContent=C},${DONE_MS})});` +
    'const w=document.createElement("div");w.className="ml-code";p.before(w);w.append(b,p)}}'
  );
}

/**
 * Empreintes SHA-256 (base64) du script, par langue de l'interface. À mettre à
 * jour avec le script ou les textes `codeCopy` : le test donne la nouvelle valeur.
 */
export const COPY_SCRIPT_HASHES: Readonly<Record<Language, string>> = {
  fr: "qVmzPTKFApoof5sVtw42OvNeICF6yt1P7rOZ6JeQd0A=",
  en: "EJufVwpDXz4OzSMRHKZIcxXWz6IW3ICUX43ZC5PwqxI=",
};

/** Style des boutons ; masqués à l'impression. */
export const COPY_CSS = `.ml-code { position: relative; }
.ml-copy { position: absolute; top: 0.4em; right: 0.4em; font: inherit; font-size: 0.8em; line-height: 1.4; padding: 0.1em 0.6em; color: #1f2328; background: #ffffff; border: 1px solid #d0d7de; border-radius: 4px; cursor: pointer; }
.ml-copy:focus-visible { outline: 2px solid #0969da; outline-offset: 1px; }
@media print { .ml-copy { display: none; } }`;
