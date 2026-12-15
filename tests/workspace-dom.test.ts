// @vitest-environment jsdom
/**
 * 4.3 : modèle d'onglets avec les vrais éditeurs (CodeMirror par onglet, un
 * Milkdown partagé). Règles de sécurité des données vérifiées onglet par onglet.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTabsFixture, loadFile, typeAtEnd, type TabsFixture } from "./helpers/tabs";
import type { Tab } from "../src/state/workspace";

/** Contenu que le mode formaté normaliserait (titre souligné, `*`) s'il le sérialisait. */
const A = "Titre A\n=======\n\n* un\n* deux\n\nFin A\n";
const B = "Titre B\n-------\n\n+ trois\n\nFin B\n";

let fx: TabsFixture;
let a: Tab;
let b: Tab;

beforeEach(() => {
  fx = createTabsFixture();
  a = fx.workspace.active;
  loadFile(a, 1, A);
  b = fx.workspace.addTab();
  loadFile(b, 2, B);
});

afterEach(() => {
  fx.destroy();
});

const ws = () => fx.workspace;

describe("4.3 : changer d'onglet sans édition ne modifie aucun octet", () => {
  it("en mode brut", async () => {
    await ws().activate(b);
    await ws().activate(a);
    expect(a.session.getMarkdown()).toBe(A);
    expect(b.session.getMarkdown()).toBe(B);
    expect(a.store.state.modified).toBe(false);
    expect(b.store.state.modified).toBe(false);
  });

  it("en mode formaté, dans les deux onglets, aller-retour répété", async () => {
    await a.modes.switchTo("rich");
    await ws().activate(b);
    await b.modes.switchTo("rich");
    for (let i = 0; i < 3; i++) {
      await ws().activate(a);
      await ws().activate(b);
    }
    expect(a.session.getMarkdown()).toBe(A);
    expect(b.session.getMarkdown()).toBe(B);
    expect(a.session.snapshot().content).toBe(A);
    expect([a.store.state.modified, b.store.state.modified]).toEqual([false, false]);
    expect(a.session.mode).toBe("rich");
  });
});

describe("4.3 : états « modifié » indépendants", () => {
  it("éditer A (formaté) ne marque pas B, et A reste modifié après un changement d'onglet", async () => {
    await a.modes.switchTo("rich");
    typeAtEnd(fx, a, "x");
    expect(a.store.state.modified).toBe(true);
    await ws().activate(b);
    expect(a.store.state.modified).toBe(true);
    expect(b.store.state.modified).toBe(false);
    // Le contenu de A a été recopié dans son éditeur brut (normalisé : édité).
    expect(a.session.getMarkdown()).toContain("Fin Ax");
    await ws().activate(a);
    expect(a.session.mode).toBe("rich");
    expect(a.store.state.modified).toBe(true);
  });

  it("la révision de Milkdown partagé ne fait jamais passer un onglet pour enregistré", async () => {
    await a.modes.switchTo("rich");
    // Enregistré pendant que A a l'éditeur formaté : référence liée à Milkdown.
    expect(await a.files.save()).toBe(true);
    typeAtEnd(fx, a, "y");
    expect(a.store.state.modified).toBe(true);
    await ws().activate(b);
    await b.modes.switchTo("rich");
    // B tape autant de fois qu'il le faut pour que la révision de l'instance
    // partagée dépasse celle de la référence de A.
    for (let i = 0; i < 5; i++) typeAtEnd(fx, b, "z");
    await ws().activate(a);
    expect(a.store.state.modified).toBe(true);
    expect(a.session.getMarkdown()).toContain("Fin Ay");
  });
});

describe("4.3 : markSaved appliqué au bon onglet", () => {
  it("changer d'onglet pendant l'écriture : A enregistré, B intact, frappe pendant l'écriture conservée", async () => {
    await a.modes.switchTo("rich");
    typeAtEnd(fx, a, "x");
    let release!: () => void;
    fx.disk.hold = new Promise((r) => {
      release = r;
    });
    const saving = a.files.save();
    const written = a.session.snapshot().content;
    await ws().activate(b);
    typeAtEnd(fx, b, "b");
    release();
    expect(await saving).toBe(true);
    expect(fx.disk.files.get(1)).toBe(written);
    expect(a.store.state.modified).toBe(false);
    expect(b.store.state.modified).toBe(true);
    await ws().activate(a);
    expect(a.store.state.modified).toBe(false);
    expect(a.session.getMarkdown()).toBe(written);
  });
});

describe("4.3 : fermeture d'onglet (base)", () => {
  it("onglet non modifié : fermé sans question, document libéré côté Rust", async () => {
    expect(await ws().closeTab(b)).toBe(true);
    expect(ws().tabs).toEqual([a]);
    expect(fx.disk.released).toEqual([2]);
    expect(fx.disk.asked).toEqual([]);
  });

  it("fermer le dernier onglet laisse un onglet « Sans titre » vide", async () => {
    await ws().closeTab(b);
    await ws().closeTab(a);
    expect(ws().tabs.length).toBe(1);
    expect(ws().active.store.state.path).toBeNull();
    expect(ws().active.session.getMarkdown()).toBe("");
  });
});
