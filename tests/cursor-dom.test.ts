// @vitest-environment jsdom
/**
 * D1 : position du curseur À L'INTÉRIEUR des blocs, d'un mode à l'autre
 * (vrais éditeurs, vraie session). Chaque cas est testé dans les deux sens.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EditorView } from "@codemirror/view";
import { TextSelection } from "@milkdown/kit/prose/state";
import type { EditorView as PmView } from "@milkdown/kit/prose/view";
import { createRawEditor } from "../src/editor/raw";
import { createRichEditor } from "../src/editor/rich";
import { resolveAnchor } from "../src/editor/cursor";
import type { EditorAdapter } from "../src/editor/types";
import { DocumentSession } from "../src/state/session";

let host: HTMLElement;
let session: DocumentSession;
let raw: EditorAdapter;
let rich: EditorAdapter | null;
let pm: PmView | null;

const cm = (): EditorView => {
  const view = EditorView.findFromDOM(host);
  if (!view) throw new Error("CodeMirror introuvable");
  return view;
};
const richView = (): PmView => {
  if (!pm) throw new Error("Milkdown pas encore chargé");
  return pm;
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  pm = null;
  rich = null;
  raw = createRawEditor(host);
  session = new DocumentSession(raw, async () => {
    rich = await createRichEditor(host, {
      onView: (v) => {
        pm = v;
      },
    });
    return rich;
  });
});

afterEach(() => {
  host.remove();
});

const WORD = /[\p{L}\p{N}]/u;

/** Mot qui contient la position `offset` dans `text` (ou qui commence juste après). */
function wordAt(text: string, offset: number): string {
  let start = offset;
  while (start > 0 && WORD.test(text[start - 1] ?? "")) start--;
  let end = offset;
  while (end < text.length && WORD.test(text[end] ?? "")) end++;
  if (start === end) {
    // Entre deux mots : on prend le suivant.
    while (end < text.length && !WORD.test(text[end] ?? "")) end++;
    start = end;
    while (end < text.length && WORD.test(text[end] ?? "")) end++;
  }
  return text.slice(start, end);
}

/** Mot sous le curseur en mode formaté. */
function richWord(): string {
  const { $from } = richView().state.selection;
  return wordAt($from.parent.textContent, $from.parentOffset);
}

/** Mot sous le curseur en mode brut. */
function rawWord(): string {
  return wordAt(session.getMarkdown(), cm().state.selection.main.head);
}

/** Texte de la ligne (bloc de texte) du curseur en mode formaté, depuis le curseur. */
function richTextAfterCursor(): string {
  const { $from } = richView().state.selection;
  return $from.parent.textContent.slice($from.parentOffset);
}

/** Place le curseur en mode formaté juste avant la première occurrence de `needle`. */
function putRichCursorBefore(needle: string, nth = 0): void {
  const view = richView();
  let found = -1;
  let seen = 0;
  view.state.doc.descendants((node, pos) => {
    if (found !== -1 || !node.isText) return found === -1;
    let from = 0;
    for (
      let at = (node.text ?? "").indexOf(needle, from);
      at !== -1;
      at = (node.text ?? "").indexOf(needle, from)
    ) {
      if (seen === nth) {
        found = pos + at;
        return false;
      }
      seen++;
      from = at + 1;
    }
    return true;
  });
  if (found === -1) throw new Error(`« ${needle} » introuvable en mode formaté`);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, found)));
}

/** Place le curseur en mode brut juste avant `needle`. */
function putRawCursorBefore(needle: string): void {
  const at = session.getMarkdown().indexOf(needle);
  if (at === -1) throw new Error(`« ${needle} » introuvable en mode brut`);
  cm().dispatch({ selection: { anchor: at } });
}

async function roundTrip(markdown: string, needle: string, expectedWord: string): Promise<void> {
  session.load(markdown);
  // Brut -> formaté.
  putRawCursorBefore(needle);
  await session.setMode("rich");
  expect(richWord(), `brut -> formaté pour « ${needle} »`).toBe(expectedWord);
  // Formaté -> brut : on déplace d'abord le curseur ailleurs en brut, pour vérifier
  // que c'est bien la position du mode formaté qui est transmise.
  await session.setMode("raw");
  cm().dispatch({ selection: { anchor: 0 } });
  await session.setMode("rich");
  putRichCursorBefore(needle);
  await session.setMode("raw");
  expect(rawWord(), `formaté -> brut pour « ${needle} »`).toBe(expectedWord);
}

describe("D1 : curseur à l'intérieur des blocs", () => {
  it("liste de 8 éléments : même élément, pour chaque élément", async () => {
    const words = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel"];
    const md = words.map((w) => `- élément ${w}`).join("\n") + "\n";
    for (const w of words) {
      await session.setMode("raw");
      await roundTrip(md, w, w);
    }
  });

  it("liste imbriquée : même élément", async () => {
    const md = "- un\n  - deux\n    - trois\n  - quatre\n- cinq\n";
    for (const w of ["deux", "trois", "quatre", "cinq"]) {
      await session.setMode("raw");
      await roundTrip(md, w, w);
    }
  });

  it("liste de tâches : même élément (les cases [x] ne faussent pas le compte)", async () => {
    const md = "- [x] premier\n- [ ] deuxième\n- [x] troisième\n- [ ] quatrième\n";
    for (const w of ["deuxième", "troisième", "quatrième"]) {
      await session.setMode("raw");
      await roundTrip(md, w, w);
    }
  });

  it("paragraphe de 6 lignes : début de la ligne k -> même mot", async () => {
    const lines = [
      "Lundi matin",
      "Mardi midi",
      "Mercredi soir",
      "Jeudi aube",
      "Vendredi nuit",
      "Samedi fin",
    ];
    const md = lines.join("\n") + "\n";
    for (const line of lines) {
      await session.setMode("raw");
      const first = line.split(" ")[0] ?? "";
      await roundTrip(md, line, first);
      // En mode formaté, la suite du texte commence bien à cette ligne.
      await session.setMode("rich");
      putRichCursorBefore(line);
      expect(richTextAfterCursor().startsWith(line)).toBe(true);
    }
  });

  it("mot en gras et mot dans un lien : le curseur reste dans le même mot", async () => {
    const md = "Du texte **important** puis un [exemple](https://exemple.fr) final.\n";
    await roundTrip(md, "portant", "important");
    await session.setMode("raw");
    await roundTrip(md, "emple", "exemple");
    await session.setMode("raw");
    await roundTrip(md, "final", "final");
  });

  it("tableau : même ligne (et même cellule)", async () => {
    const md =
      "| Nom | Valeur |\n| --- | --- |\n| pomme | rouge |\n| banane | jaune |\n| kiwi | vert |\n";
    for (const w of ["banane", "jaune", "kiwi"]) {
      await session.setMode("raw");
      await roundTrip(md, w, w);
    }
  });

  it("bloc de code : même ligne", async () => {
    const md = "```js\nconst premier = 1;\nconst second = 2;\nconst troisieme = 3;\n```\n";
    for (const w of ["second", "troisieme"]) {
      await session.setMode("raw");
      await roundTrip(md, w, w);
    }
  });

  it("citation sur plusieurs lignes : même ligne", async () => {
    const md = "> première ligne\n> deuxième ligne\n> troisième ligne\n";
    for (const w of ["deuxième", "troisième"]) {
      await session.setMode("raw");
      await roundTrip(md, w, w);
    }
  });

  it("bloc de premier niveau : toujours le bon bloc (pas de régression)", async () => {
    const md = "# Titre\n\nPremier paragraphe.\n\n- liste\n\nDernier paragraphe.\n";
    await roundTrip(md, "Dernier", "Dernier");
  });

  it("repli : texte introuvable -> début du bloc", () => {
    session.load("Premier bloc.\n\nSecond bloc ici.\n");
    raw.setCursorHint({ block: 1, fraction: 0, inline: { count: 5, tail: "zzzzz" } });
    expect(cm().state.selection.main.head).toBe(session.getMarkdown().indexOf("Second"));
  });

  it("getCursorHint / setCursorHint ne modifient ni le document ni la révision", async () => {
    const md = "Titre\n=====\n\n* puce **gras** [lien](u)\n\n---\n";
    session.load(md);
    putRawCursorBefore("gras");
    const rawRevision = raw.revision;
    await session.setMode("rich");
    const richRevision = rich?.revision;
    putRichCursorBefore("lien");
    await session.setMode("raw");
    await session.setMode("rich");
    expect(raw.revision).toBe(rawRevision);
    expect(rich?.revision).toBe(richRevision);
    expect(session.snapshot().content).toBe(md);
    await session.setMode("raw");
    expect(session.getMarkdown()).toBe(md);
    expect(session.isModified()).toBe(false);
  });

  it("coût sur 100 Ko : moins de 10 ms par bascule (hors premier chargement)", async () => {
    const para =
      "Un paragraphe de texte ordinaire avec quelques mots **gras** et un [lien](https://x.y).\n\n";
    const md = `${para.repeat(Math.ceil(100_000 / para.length))}- dernier élément\n`;
    session.load(md);
    putRawCursorBefore("dernier");
    await session.setMode("rich"); // premier chargement (analyse Milkdown), non mesuré
    await session.setMode("raw");
    const rounds = 10;
    const start = performance.now();
    for (let i = 0; i < rounds; i++) {
      await session.setMode("rich");
      await session.setMode("raw");
    }
    const perSwitch = (performance.now() - start) / (rounds * 2);
    expect(perSwitch).toBeLessThan(10);
    expect(rawWord()).toBe("dernier");
  });
});

describe("resolveAnchor", () => {
  it("cas normal, recherche de la fin de l'ancre, et repli", () => {
    expect(resolveAnchor("abcdef", { count: 3, tail: "abc" })).toBe(3);
    expect(resolveAnchor("xxabcdef", { count: 3, tail: "abc" })).toBe(5);
    expect(resolveAnchor("abcdef", { count: 3, tail: "zzz" })).toBeNull();
    expect(resolveAnchor("abcdef", { count: 0, tail: "" })).toBe(0);
  });
});
