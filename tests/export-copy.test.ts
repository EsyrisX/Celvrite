// @vitest-environment jsdom
/**
 * 0.6.0 (étape 2) : boutons « Copier » du HTML exporté (`src/export/copy-script.ts`,
 * décision 12 de `docs/PDF-RENDU-ETUDE.md`).
 *
 * - Contrôle demandé par la revue : l'empreinte écrite dans la CSP est celle du
 *   script réellement écrit dans la page. Il échoue si le script, ou un texte
 *   `codeCopy` de l'un des dictionnaires, change sans `COPY_SCRIPT_HASHES`.
 * - Sans JavaScript : aucun bouton dans le HTML (ils sont créés par le script).
 * - Impression : boutons masqués ; « Imprimer… » n'a jamais le script.
 */
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { htmlFormat } from "../src/export/html";
import { printFormat } from "../src/export/print";
import { COPY_CSS, COPY_SCRIPT_HASHES, copyScript } from "../src/export/copy-script";
import { exportCsp } from "../src/export/render";
import type { ExportServices, ExportSource } from "../src/export/types";
import { activeLanguage, t } from "../src/i18n";
import { fr } from "../src/i18n/fr";
import { en } from "../src/i18n/en";

const services: ExportServices = {
  readImage: () => Promise.reject(new Error("aucune image")),
};

const source = (markdown: string): ExportSource => ({ markdown, name: "notes.md", docId: 1 });

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("base64");

const CODE = "\tdef f(x):\n\n        return x  \n}";
const DOC = [
  "---",
  "title: essai",
  "---",
  "",
  "```python",
  CODE,
  "```",
  "",
  "```",
  "deux",
  "```",
  "",
  "<div>HTML brut</div>",
  "",
  "Texte et `code en ligne`.",
  "",
].join("\n");

async function exported(markdown: string): Promise<string> {
  const out = await htmlFormat.produce(source(markdown), services);
  if (out.kind !== "file") throw new Error("export HTML inattendu");
  return out.content;
}

const parse = (html: string): Document => new DOMParser().parseFromString(html, "text/html");

function cspOf(doc: Document): string {
  return (
    doc.querySelector("meta[http-equiv='Content-Security-Policy']")?.getAttribute("content") ?? ""
  );
}

describe("0.6.0 (étape 2) : boutons « Copier » de l'export HTML", () => {
  it("empreinte des constantes = empreinte du script, pour chaque dictionnaire", () => {
    for (const [language, messages] of [
      ["fr", fr],
      ["en", en],
    ] as const) {
      const script = copyScript(messages.codeCopy, language);
      expect(
        sha256(script),
        `COPY_SCRIPT_HASHES.${language} à mettre à jour : ${sha256(script)}`,
      ).toBe(COPY_SCRIPT_HASHES[language]);
    }
  });

  it("la CSP de la page autorise exactement le script écrit dans la page, et rien d'autre", async () => {
    const html = await exported(DOC);
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)].map((m) => m[1] ?? "");
    expect(scripts).toHaveLength(1);
    const script = scripts[0] ?? "";
    const csp = cspOf(parse(html));
    const hashes = [...csp.matchAll(/'sha256-([^']+)'/gu)].map((m) => m[1]);
    expect(hashes).toEqual([sha256(script)]);
    expect(csp).toBe(exportCsp("data:", sha256(script)));
    // Ni 'unsafe-inline' ni 'unsafe-eval' pour les scripts.
    expect(csp).toMatch(/script-src 'sha256-[^']+'(;|$)/u);
    expect(csp).not.toMatch(/script-src[^;]*unsafe/u);
    // Le script est celui de la langue de l'interface.
    expect(script).toBe(copyScript(t.codeCopy, activeLanguage));
  });

  it("sans JavaScript : aucun bouton, page complète ; style d'impression qui masque les boutons", async () => {
    const html = await exported(DOC);
    const doc = parse(html); // DOMParser n'exécute pas les scripts
    expect(doc.querySelectorAll("button")).toHaveLength(0);
    expect(doc.querySelectorAll("pre")).toHaveLength(4); // front matter, 2 blocs, HTML brut
    expect(html).toContain(COPY_CSS);
    expect(COPY_CSS).toMatch(/@media print \{ \.ml-copy \{ display: none; \} \}/u);
  });

  it("aucun bloc de code : ni script, ni style des boutons, CSP d'avant", async () => {
    const html = await exported("---\na: 1\n---\n\n<p>brut</p>\n\nTexte et `code`.\n");
    expect(html).not.toContain("<script");
    expect(html).not.toContain(".ml-copy");
    expect(cspOf(parse(html))).toBe(exportCsp("data:"));
  });

  it("« Imprimer… » : jamais de script ni de bouton", async () => {
    const out = await printFormat.produce(source(DOC), services);
    if (out.kind !== "print") throw new Error("impression inattendue");
    expect(out.html).not.toContain("<script");
    expect(out.html).toContain(exportCsp("'self'"));
  });

  it("le script crée un bouton par bloc de code (pas le front matter ni le HTML brut) et copie le code exact", async () => {
    const html = await exported(DOC);
    const doc = parse(html);
    const script = /<script>([\s\S]*?)<\/script>/u.exec(html)?.[1] ?? "";
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    // Exécution du script de la page dans jsdom, sur ce document.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const run = new Function("document", "navigator", script) as (
      document: Document,
      navigator: unknown,
    ) => void;
    run(doc, { clipboard: { writeText } });
    const buttons = [...doc.querySelectorAll<HTMLButtonElement>("button.ml-copy")];
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button.type).toBe("button");
      expect(button.textContent).toBe(t.codeCopy.button);
      expect(button.getAttribute("aria-label")).toBe(t.codeCopy.exportLabel);
      expect(button.lang).toBe(activeLanguage);
      expect(button.parentElement?.className).toBe("ml-code");
    }
    expect(doc.querySelector(".ml-front-matter")?.parentElement?.className).not.toBe("ml-code");
    buttons[0]?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith(CODE);
    expect(buttons[0]?.textContent).toBe(t.codeCopy.done);
  });

  it("un texte ne peut pas fermer la balise du script", () => {
    const script = copyScript({ ...fr.codeCopy, button: "</script><b>" }, "fr");
    expect(script).not.toContain("</script");
    expect(script).not.toContain("<");
  });
});
