// @vitest-environment jsdom
/**
 * 5.5 : images du mode formaté. URL `blob:` créées par vue et toutes révoquées
 * (image retirée, cible changée, document remplacé, éditeur détruit) ; images
 * distantes jamais demandées ; SVG seulement dans une balise `<img>` ; cadre
 * d'erreur ; le Markdown n'est jamais modifié par l'affichage.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NodeSelection } from "@milkdown/kit/prose/state";
import type { EditorView } from "@milkdown/kit/prose/view";
import { createRichEditor } from "../src/editor/rich";
import { classifyImageTarget } from "../src/editor/rich-image";
import type { EditorAdapter, ImageLoad } from "../src/editor/types";
import { t } from "../src/i18n";

let host: HTMLElement;
let editor: EditorAdapter;
let view: EditorView;
let created: string[];
let revoked: string[];
let requests: string[];
let answers: Record<string, ImageLoad>;

const PNG = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  created = [];
  revoked = [];
  requests = [];
  answers = {};
  let next = 0;
  // jsdom n'a pas d'URL blob: : on compte créations et révocations.
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:marklite/${String(++next)}-${blob.type}`;
    created.push(url);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
  host = document.createElement("div");
  document.body.append(host);
  editor = await createRichEditor(host, {
    onView: (v) => {
      view = v;
    },
    images: {
      load: (target) => {
        requests.push(target);
        return Promise.resolve(answers[target] ?? { ok: true, blob: PNG });
      },
    },
  });
});

afterEach(() => {
  editor.destroy();
  host.remove();
});

/** URL encore vivantes (créées et pas révoquées). */
const alive = () => created.filter((url) => !revoked.includes(url));

function imagePos(nth = 0): number {
  let found = -1;
  let seen = 0;
  view.state.doc.descendants((node, pos) => {
    if (found === -1 && node.type.name === "image" && seen++ === nth) found = pos;
    return found === -1;
  });
  if (found === -1) throw new Error("image introuvable");
  return found;
}

describe("5.5 : affichage", () => {
  it("image locale : balise img avec une URL blob:, le Markdown n'est pas touché", async () => {
    const source = 'Avant ![Un chat](images/chat%20roux.png "Titre") après\n';
    editor.load(source);
    await tick();
    const image = host.querySelector<HTMLImageElement>(".ml-image img");
    expect(image?.getAttribute("src")).toMatch(/^blob:/u);
    expect(image?.alt).toBe("Un chat");
    expect(image?.title).toBe("Titre");
    expect(requests).toEqual(["images/chat%20roux.png"]); // cible telle qu'écrite
    expect(editor.getMarkdown()).toBe(source);
    expect(editor.isModified()).toBe(false);
  });

  // ProseMirror ajoute ses propres `img.ProseMirror-separator` : on ne compte que
  // les images de MarkLite (`.ml-image img`).
  it("image distante : aucun img, aucune requête, un cadre avec le texte alternatif", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    editor.load(
      "![Logo](https://exemple.org/logo.png) ![](http://x/a.png) ![Relatif au protocole](//cdn.x/a.png)\n",
    );
    await tick();
    expect(host.querySelectorAll(".ml-image img")).toHaveLength(0);
    expect(requests).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    const frames = [...host.querySelectorAll<HTMLElement>(".ml-image--remote")];
    expect(frames.map((frame) => frame.textContent)).toEqual([
      t.image.frame("Logo", t.image.reasons.remote),
      t.image.frame("", t.image.reasons.remote),
      t.image.frame("Relatif au protocole", t.image.reasons.remote),
    ]);
    expect(frames[0]?.getAttribute("role")).toBe("img");
    expect(frames[0]?.getAttribute("aria-label")).toBe(frames[0]?.textContent);
    vi.unstubAllGlobals();
  });

  it("image en erreur : cadre avec texte alternatif et raison, document intact", async () => {
    answers["absente.png"] = { ok: false, reason: "notFound" };
    answers["rel.png"] = { ok: false, reason: "notSaved" };
    answers["grosse.png"] = { ok: false, reason: "tooLarge" };
    answers["//srv/a.png"] = { ok: false, reason: "network" };
    const source = "![A](absente.png) ![B](rel.png) ![C](grosse.png) ![D](file://srv/a.png)\n";
    editor.load(source);
    await tick();
    const texts = [...host.querySelectorAll(".ml-image--frame")].map((f) => f.textContent);
    expect(texts.slice(0, 3)).toEqual([
      t.image.frame("A", t.image.reasons.notFound),
      t.image.frame("B", t.image.reasons.notSaved),
      t.image.frame("C", t.image.reasons.tooLarge),
    ]);
    expect(editor.getMarkdown()).toBe(source);
  });

  it("format non affiché par le système (erreur de décodage) : cadre", async () => {
    editor.load("![Photo](photo.avif)\n");
    await tick();
    const image = host.querySelector(".ml-image img");
    image?.dispatchEvent(new Event("error"));
    expect(host.querySelector(".ml-image--decode")?.textContent).toBe(
      t.image.frame("Photo", t.image.reasons.decode),
    );
  });

  it("SVG avec <script> et onload : seulement une balise img, rien n'est inséré ni exécuté", async () => {
    const svg = new Blob(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" onload="window.__pwned=1"><script>window.__pwned=2</script></svg>',
      ],
      { type: "image/svg+xml" },
    );
    answers["piege.svg"] = { ok: true, blob: svg };
    editor.load("![Piège](piege.svg)\n");
    await tick();
    await tick();
    expect(host.querySelector(".ml-image img")?.getAttribute("src")).toMatch(
      /^blob:.*image\/svg\+xml$/u,
    );
    expect(document.querySelector("svg")).toBeNull();
    expect(document.querySelector("script")).toBeNull();
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it("data:image : affichée telle quelle, sans lecture ni URL blob:", async () => {
    editor.load("![Point](data:image/png;base64,iVBORw0KGgo=)\n");
    await tick();
    expect(host.querySelector(".ml-image img")?.getAttribute("src")).toBe(
      "data:image/png;base64,iVBORw0KGgo=",
    );
    expect(requests).toEqual([]);
    expect(created).toEqual([]);
  });
});

describe("5.5 : URL blob: révoquées (pas de fuite de mémoire)", () => {
  it("image retirée : son URL est révoquée", async () => {
    editor.load("Texte ![A](a.png) ![B](b.png)\n");
    await tick();
    expect(alive()).toHaveLength(2);
    const pos = imagePos(0);
    view.dispatch(view.state.tr.delete(pos, pos + 1));
    expect(alive()).toHaveLength(1);
  });

  it("cible changée : l'ancienne URL est révoquée", async () => {
    editor.load("![A](a.png)\n");
    await tick();
    const first = alive()[0];
    view.dispatch(view.state.tr.setNodeAttribute(imagePos(), "src", "b.png"));
    await tick();
    expect(revoked).toContain(first);
    expect(alive()).toHaveLength(1);
    expect(editor.getMarkdown()).toBe("![A](b.png)\n");
  });

  it("document remplacé ou éditeur détruit : toutes révoquées", async () => {
    editor.load("![A](a.png) ![B](b.png) ![C](c.png)\n");
    await tick();
    expect(alive()).toHaveLength(3);
    editor.load("Autre document ![D](d.png)\n");
    await tick();
    expect(alive()).toHaveLength(1);
    editor.destroy(); // asynchrone chez Milkdown : les vues sont détruites ensuite
    await tick();
    expect(alive()).toHaveLength(0);
    // afterEach détruit de nouveau : sans effet.
    editor = await createRichEditor(host, {});
  });

  it("lecture terminée après la disparition de l'image : aucune URL créée", async () => {
    let resolve: (value: ImageLoad) => void = () => undefined;
    answers = {};
    editor.destroy();
    editor = await createRichEditor(host, {
      onView: (v) => {
        view = v;
      },
      images: {
        load: () =>
          new Promise<ImageLoad>((r) => {
            resolve = r;
          }),
      },
    });
    editor.load("![A](lente.png)\n");
    editor.load("Plus d'image\n");
    resolve({ ok: true, blob: PNG });
    await tick();
    expect(created).toEqual([]);
  });

  it("image sélectionnée puis supprimée au clavier : révoquée", async () => {
    editor.load("![A](a.png)\n");
    await tick();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, imagePos())));
    view.dispatch(view.state.tr.deleteSelection());
    expect(alive()).toHaveLength(0);
  });
});

describe("5.5 : nature de la cible", () => {
  it("classement d'après l'écriture", () => {
    expect(classifyImageTarget("img/a.png")).toBe("local");
    expect(classifyImageTarget("../a b.png")).toBe("local");
    expect(classifyImageTarget("/home/a.png")).toBe("local");
    expect(classifyImageTarget("C:\\images\\a.png")).toBe("local");
    expect(classifyImageTarget("d:/a.png")).toBe("local");
    expect(classifyImageTarget("file:///C:/a.png")).toBe("local");
    expect(classifyImageTarget("https://x/a.png")).toBe("remote");
    expect(classifyImageTarget("HTTP://x/a.png")).toBe("remote");
    expect(classifyImageTarget("//cdn/a.png")).toBe("remote");
    expect(classifyImageTarget("data:image/png;base64,AA")).toBe("data");
    expect(classifyImageTarget("data:text/html,<b>")).toBe("unsupported");
    expect(classifyImageTarget("javascript:alert(1)")).toBe("unsupported");
  });
});
