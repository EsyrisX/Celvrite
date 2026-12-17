// @vitest-environment jsdom
/**
 * 5.5 : images et onglets. Un seul Milkdown partagé : chaque image est lue pour le
 * document de l'onglet actif (bon `docId`), une seule fois par document (bascules et
 * changements d'onglet compris), et relue après un nouveau document ou un changement
 * de chemin. Fermer l'onglet vide son cache. Document jamais enregistré : les images
 * relatives sont signalées, les absolues s'affichent.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { DocId, LoadedImage } from "../src/ipc";
import { t } from "../src/i18n";
import { createTabsFixture, loadFile, opened, type TabsFixture } from "./helpers/tabs";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let fx: TabsFixture;
let reads: { docId: DocId | null; target: string }[];

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Comme Rust : une cible relative exige un document enregistré. */
function fakeRead(docId: DocId | null, target: string): Promise<LoadedImage> {
  reads.push({ docId, target });
  const relative = !/^(?:\/|[a-z]:|file:)/iu.test(target);
  if (relative && docId === null) {
    // Tauri rejette avec l'objet AppError sérialisé.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    return Promise.reject({ kind: "documentNotSaved", path: "" });
  }
  return Promise.resolve({ mime: "image/png", bytes: PNG });
}

beforeEach(() => {
  reads = [];
  let next = 0;
  URL.createObjectURL = () => `blob:marklite/${String(++next)}`;
  URL.revokeObjectURL = () => undefined;
  fx = createTabsFixture({ readImage: fakeRead });
});

afterEach(() => {
  fx.destroy();
});

const ws = () => fx.workspace;
const images = () => [...fx.host.querySelectorAll<HTMLImageElement>(".ml-image img")];

describe("5.5 : images et onglets", () => {
  it("chaque onglet lit ses images pour son propre document", async () => {
    const a = ws().active;
    loadFile(a, 1, "![A](a.png)\n");
    await a.modes.switchTo("rich");
    await tick();
    const b = ws().addTab();
    loadFile(b, 2, "![B](a.png)\n");
    await ws().activate(b);
    await b.modes.switchTo("rich");
    await tick();
    expect(reads).toEqual([
      { docId: 1, target: "a.png" },
      { docId: 2, target: "a.png" },
    ]);
    expect(images()).toHaveLength(1);
  });

  it("même texte dans deux onglets : l'image est relue pour le document affiché", async () => {
    // Régression : l'éditeur partagé ne recharge pas un contenu identique, et
    // ProseMirror garde la vue ; l'image de A restait affichée dans B.
    const a = ws().active;
    loadFile(a, 1, "![X](a.png)\n");
    await a.modes.switchTo("rich");
    await tick();
    const b = ws().addTab();
    loadFile(b, 2, "![X](a.png)\n");
    await ws().activate(b);
    await b.modes.switchTo("rich");
    await tick();
    await tick();
    expect(reads).toEqual([
      { docId: 1, target: "a.png" },
      { docId: 2, target: "a.png" },
    ]);
    await ws().activate(a);
    await tick();
    await tick();
    expect(reads).toHaveLength(2); // A : déjà en cache, pas relu
  });

  it("le même fichier n'est lu qu'une fois par document (bascules, changements d'onglet)", async () => {
    const a = ws().active;
    loadFile(a, 1, "![A](a.png) et encore ![A bis](a.png)\n");
    await a.modes.switchTo("rich");
    await tick();
    const b = ws().addTab();
    for (let i = 0; i < 3; i++) {
      await ws().activate(b);
      await ws().activate(a);
      await a.modes.switchTo("raw");
      await a.modes.switchTo("rich");
      await tick();
    }
    expect(reads).toEqual([{ docId: 1, target: "a.png" }]);
    expect(images()).toHaveLength(2);
    expect(a.session.getMarkdown()).toBe("![A](a.png) et encore ![A bis](a.png)\n");
  });

  it("nouveau document ouvert dans l'onglet, ou chemin changé : relu", async () => {
    fx = (fx.destroy(), createTabsFixture({ readImage: fakeRead, defaultMode: "rich" }));
    fx.disk.toOpen = [opened(1, "![A](a.png)\n")];
    const tab = await ws().open();
    await tick();
    expect(reads).toHaveLength(1);
    expect(tab?.images.size).toBe(1);
    // « Enregistrer sous » ailleurs : une cible relative ne désigne plus le même fichier.
    // Chemin changé : le cache est vidé et l'image affichée aussitôt relue, pour
    // le nouveau dossier.
    tab?.store.update({ path: "/autre/dossier/doc.md" });
    await tick();
    expect(reads).toHaveLength(2);
    expect(tab?.images.size).toBe(1);
    // Puis une bascule sans édition ne la relit pas.
    await tab?.modes.switchTo("raw");
    await tab?.modes.switchTo("rich");
    await tick();
    expect(reads).toHaveLength(2);
    // Autre document dans un nouvel onglet : lu pour ce document.
    fx.disk.toOpen = [opened(3, "![A](a.png)\n")];
    await ws().open();
    await tick();
    await tick();
    expect(reads.at(-1)).toEqual({ docId: 3, target: "a.png" });
  });

  it("fermer l'onglet vide son cache", async () => {
    const a = ws().active;
    loadFile(a, 1, "![A](a.png)\n");
    await a.modes.switchTo("rich");
    await tick();
    expect(a.images.size).toBe(1);
    ws().addTab();
    await ws().closeTab(a);
    expect(a.images.size).toBe(0);
  });

  it("document jamais enregistré : image relative signalée, absolue affichée", async () => {
    const a = ws().active;
    a.session.load("![Rel](img/a.png) ![Abs](/home/moi/b.png) ![Uri](file:///C:/c.png)\n");
    await a.modes.switchTo("rich");
    await tick();
    expect(fx.host.querySelector(".ml-image--notSaved")?.textContent).toBe(
      t.image.frame("Rel", t.image.reasons.notSaved),
    );
    expect(images().map((image) => image.alt)).toEqual(["Abs", "Uri"]);
    expect(reads.map((r) => r.docId)).toEqual([null, null, null]);
  });
});
