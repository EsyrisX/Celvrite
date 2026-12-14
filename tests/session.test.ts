import { beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentSession } from "../src/state/session";
import { FakeAdapter, fakeNormalize } from "./helpers/fake-adapter";

let raw: FakeAdapter;
let rich: FakeAdapter;
let loader: ReturnType<typeof vi.fn<() => Promise<FakeAdapter>>>;
let session: DocumentSession;

beforeEach(() => {
  raw = new FakeAdapter("raw");
  rich = new FakeAdapter("rich");
  loader = vi.fn(() => Promise.resolve(rich));
  session = new DocumentSession(raw, loader);
});

const DOC = "# Titre\n\n---\n\nTexte\n";

describe("DocumentSession : bascule sans édition", () => {
  it("brut -> formaté -> brut ne touche pas l'éditeur brut (0 octet modifié)", async () => {
    session.load(DOC);
    await session.setMode("rich");
    await session.setMode("raw");
    expect(raw.setMarkdownCalls.slice(1)).toEqual([]); // seul l'appel de load
    expect(session.getMarkdown()).toBe(DOC);
    expect(session.isModified()).toBe(false);
  });

  it("enregistrer en mode formaté sans édition écrit la source exacte", async () => {
    session.load(DOC);
    await session.setMode("rich");
    expect(session.snapshot().content).toBe(DOC);
  });

  it("plusieurs allers-retours ne rechargent pas l'éditeur formaté", async () => {
    session.load(DOC);
    await session.setMode("rich");
    await session.setMode("raw");
    await session.setMode("rich");
    expect(rich.setMarkdownCalls).toHaveLength(1);
    expect(loader).toHaveBeenCalledOnce();
  });

  it("l'éditeur masqué est seulement caché, jamais détruit", async () => {
    await session.setMode("rich");
    expect([raw.visible, rich.visible]).toEqual([false, true]);
    await session.setMode("raw");
    expect([raw.visible, rich.visible]).toEqual([true, false]);
  });
});

describe("DocumentSession : bascule avec édition", () => {
  it("une édition en mode formaté est transmise au brut (annulable)", async () => {
    session.load(DOC);
    await session.setMode("rich");
    rich.type("ajout");
    await session.setMode("raw");
    expect(raw.setMarkdownCalls.at(-1)).toEqual({
      markdown: fakeNormalize(DOC + "ajout"),
      resetHistory: false,
    });
  });

  it("une édition en mode brut est transmise au formaté (historique remis à zéro)", async () => {
    session.load(DOC);
    await session.setMode("rich");
    await session.setMode("raw");
    raw.type("x");
    await session.setMode("rich");
    expect(rich.setMarkdownCalls.at(-1)).toEqual({ markdown: DOC + "x", resetHistory: true });
  });
});

describe("DocumentSession : état « modifié »", () => {
  it("changer de mode ne remet jamais « modifié » à zéro", async () => {
    session.load(DOC);
    raw.type("x");
    expect(session.isModified()).toBe(true);
    await session.setMode("rich");
    expect(session.isModified()).toBe(true);
    await session.setMode("raw");
    expect(session.isModified()).toBe(true);
  });

  it("bascule d'un document non modifié : reste non modifié", async () => {
    session.load(DOC);
    await session.setMode("rich");
    expect(session.isModified()).toBe(false);
  });

  it("enregistré en mode formaté puis retour en brut : non modifié", async () => {
    session.load(DOC);
    await session.setMode("rich");
    rich.type("ajout");
    const snap = session.snapshot();
    session.markSaved(snap.marker);
    expect(session.isModified()).toBe(false);
    await session.setMode("raw");
    expect(session.getMarkdown()).toBe(snap.content);
    expect(session.isModified()).toBe(false);
  });

  it("frappe pendant l'enregistrement : reste modifié", async () => {
    session.load(DOC);
    await session.setMode("rich");
    rich.type("a");
    const snap = session.snapshot();
    rich.type("b");
    session.markSaved(snap.marker);
    expect(session.isModified()).toBe(true);
  });

  it("markSaved ignore un repère inconnu", () => {
    session.load(DOC);
    raw.type("x");
    session.markSaved("n'importe quoi");
    expect(session.isModified()).toBe(true);
  });
});

describe("DocumentSession : chargement et notifications", () => {
  it("ouvrir un fichier en mode formaté charge les deux éditeurs", async () => {
    await session.setMode("rich");
    session.load("nouveau");
    expect(session.getMarkdown()).toBe("nouveau");
    expect(session.isModified()).toBe(false);
    await session.setMode("raw");
    expect(session.getMarkdown()).toBe("nouveau");
  });

  it("ouvrir un fichier en mode brut ne charge pas l'éditeur formaté tout de suite", async () => {
    await session.setMode("rich");
    await session.setMode("raw");
    const before = rich.setMarkdownCalls.length;
    session.load("autre");
    expect(rich.setMarkdownCalls).toHaveLength(before);
    await session.setMode("rich");
    expect(rich.getMarkdown()).toBe("autre");
  });

  it("une seule notification par chargement et par bascule", async () => {
    let count = 0;
    session.onChange(() => (count += 1));
    session.load(DOC);
    expect(count).toBe(1);
    await session.setMode("rich");
    expect(count).toBe(2);
  });

  it("transporte la position du curseur", async () => {
    session.load(DOC);
    raw.hint = { block: 2, fraction: 0.8 };
    await session.setMode("rich");
    expect(rich.hint).toEqual({ block: 2, fraction: 0.8 });
  });

  it("un échec de chargement du mode formaté laisse en brut et permet de réessayer", async () => {
    loader.mockRejectedValueOnce(new Error("réseau"));
    await expect(session.setMode("rich")).rejects.toThrow("réseau");
    expect(session.mode).toBe("raw");
    await session.setMode("rich");
    expect(session.mode).toBe("rich");
  });

  it("deux demandes simultanées ne chargent Milkdown qu'une fois", async () => {
    await Promise.all([session.setMode("rich"), session.setMode("rich")]);
    expect(loader).toHaveBeenCalledOnce();
    expect(session.mode).toBe("rich");
  });
});
