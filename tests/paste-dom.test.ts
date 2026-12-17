// @vitest-environment jsdom
/**
 * D2 : coller en mode formaté (vrai Milkdown, DOM simulé).
 * Le collage passe par un vrai événement `paste` envoyé à la vue ProseMirror,
 * avec un presse-papiers simulé (`clipboardData`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { ModeController } from "../src/commands/mode";
import { createRawEditor } from "../src/editor/raw";
import { createRichEditor } from "../src/editor/rich";
import type { EditorAdapter } from "../src/editor/types";
import type { DialogApi } from "../src/ipc";
import { DocumentStore } from "../src/state/document";
import { DocumentSession } from "../src/state/session";

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;

/** Simule un collage avec les types de données donnés. */
function paste(data: Record<string, string>): void {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", {
    value: { getData: (type: string) => data[type] ?? "", types: Object.keys(data) },
  });
  view.dom.dispatchEvent(event);
}

beforeEach(async () => {
  host = document.createElement("div");
  document.body.append(host);
  editor = await createRichEditor(host, {
    onView: (v) => {
      view = v;
    },
  });
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

describe("D2 : collage en mode formaté", () => {
  it("du Markdown collé est interprété : titre et liste, sans échappement", () => {
    editor.load("");
    paste({ "text/plain": "# Titre\n\n- a\n- b" });
    const types: string[] = [];
    view.state.doc.forEach((node) => types.push(node.type.name));
    expect(types).toEqual(["heading", "bullet_list"]);
    const markdown = editor.getMarkdown();
    expect(markdown).toContain("# Titre");
    expect(markdown).toMatch(/^[-*] a$/m);
    expect(markdown).not.toContain("\\");
  });

  it("une phrase sans syntaxe donne un paragraphe identique", () => {
    editor.load("");
    paste({ "text/plain": "Une phrase toute simple, sans syntaxe." });
    expect(view.state.doc.childCount).toBe(1);
    expect(editor.getMarkdown()).toBe("Une phrase toute simple, sans syntaxe.\n");
  });

  it("dans un bloc de code, le texte collé reste littéral", () => {
    editor.load("```\ncode\n```\n");
    const end = (view.state.doc.firstChild?.nodeSize ?? 2) - 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)));
    paste({ "text/plain": "\n# pas un titre\n- pas une liste" });
    expect(view.state.doc.childCount).toBe(1);
    expect(view.state.doc.firstChild?.type.name).toBe("code_block");
    expect(view.state.doc.firstChild?.textContent).toBe("code\n# pas un titre\n- pas une liste");
  });

  it("du HTML collé : seuls les éléments du schéma, ni script ni attribut d'événement", () => {
    editor.load("");
    paste({
      "text/html":
        '<h2 onclick="alert(1)">Titre collé</h2><p>Texte <b>gras</b><script>alert(2)</script>' +
        '<img src="https://distant.example/x.png" onerror="alert(3)"></p>',
      "text/plain": "Titre collé\nTexte gras",
    });
    const html = host.innerHTML;
    expect(html).not.toMatch(/<script|onclick|onerror|alert/);
    expect(view.state.doc.firstChild?.type.name).toBe("heading");
    expect(JSON.stringify(view.state.doc.toJSON())).not.toMatch(/onclick|onerror|alert|script/);
    expect(editor.getMarkdown()).toContain("**gras**");
  });

  it("un collage compte comme une modification", () => {
    editor.load("Texte\n");
    const revision = editor.revision;
    paste({ "text/plain": " ajouté" });
    expect(editor.revision).toBeGreaterThan(revision);
    expect(editor.isModified()).toBe(true);
  });
});

describe("D2 : contexte de sécurité et avertissement", () => {
  it("la CSP bloque toujours les images distantes", () => {
    const conf = JSON.parse(
      readFileSync(join(import.meta.dirname, "..", "src-tauri", "tauri.conf.json"), "utf8"),
    ) as { app: { security: { csp: string } } };
    const imgSrc = conf.app.security.csp
      .split(";")
      .map((d) => d.trim())
      .find((d) => d.startsWith("img-src"));
    expect(imgSrc).toBeDefined();
    const sources = (imgSrc ?? "").split(/\s+/).slice(1);
    // Seulement l'application elle-même, les données inline, les URL blob: des
    // images locales lues par Rust (5.5) et le protocole asset local.
    expect(
      sources.every((s) =>
        ["'self'", "data:", "blob:", "asset:", "http://asset.localhost"].includes(s),
      ),
    ).toBe(true);
  });

  it("un front matter collé en mode formaté devient ligne horizontale + titre, sans avertissement", async () => {
    // L'avertissement ne porte que sur le document ouvert, pas sur ce qu'on colle ensuite.
    const sessionHost = document.createElement("div");
    document.body.append(sessionHost);
    let richView: EditorView | null = null;
    const session = new DocumentSession(createRawEditor(sessionHost), () =>
      createRichEditor(sessionHost, {
        onView: (v) => {
          richView = v;
        },
      }),
    );
    const confirm = vi.fn<DialogApi["confirm"]>().mockResolvedValue(true);
    const modes = new ModeController({
      session,
      store: new DocumentStore(),
      dialogs: { confirm },
      notify: () => undefined,
      onLoading: () => undefined,
    });
    session.load("");
    await modes.switchTo("rich");
    view = richView as unknown as EditorView;
    paste({ "text/plain": "---\ntitre: Essai\n---\n\n# Document" });
    expect(confirm).not.toHaveBeenCalled();
    expect(session.mode).toBe("rich");
    const markdown = session.getMarkdown();
    expect(markdown).toContain("***");
    expect(markdown).toContain("# Document");
    expect(markdown).not.toContain("\\");
    sessionHost.remove();
  });
});
