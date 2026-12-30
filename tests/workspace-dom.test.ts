// @vitest-environment jsdom
/**
 * 4.3 : modèle d'onglets avec les vrais éditeurs (CodeMirror par onglet, un
 * Milkdown partagé). Règles de sécurité des données vérifiées onglet par onglet.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTabsFixture, loadFile, opened, typeAtEnd, type TabsFixture } from "./helpers/tabs";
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

describe("4.4 : Nouveau et Ouvrir créent des onglets", () => {
  it("Ouvrir : nouvel onglet après l'actif, activé, document chargé", async () => {
    fx.disk.toOpen = [opened(3, "# Trois\n")];
    const c = await ws().open();
    expect(c).not.toBeNull();
    expect(ws().tabs).toEqual([a, c, b]);
    expect(ws().active).toBe(c);
    expect(c?.session.getMarkdown()).toBe("# Trois\n");
    expect(c?.store.state).toMatchObject({ docId: 3, path: "/doc3.md", modified: false });
  });

  it("fichier déjà ouvert (réponse de Rust) : son onglet est activé, rien n'est relu", async () => {
    fx.disk.toOpen = [{ kind: "alreadyOpen", docId: 1 }];
    await ws().activate(b);
    expect(await ws().open()).toBe(a);
    expect(ws().active).toBe(a);
    expect(ws().tabs.length).toBe(2);
  });

  it("dialogue annulé : rien ne change", async () => {
    expect(await ws().open()).toBeNull();
    expect(ws().tabs).toEqual([a, b]);
  });

  it("onglet « Sans titre » vide et non modifié : réutilisé par Ouvrir, gardé par Nouveau", async () => {
    await ws().closeTab(a);
    await ws().closeTab(b);
    const empty = ws().active;
    expect(await ws().newDocument()).toBe(empty);
    fx.disk.toOpen = [opened(5, "cinq\n")];
    expect(await ws().open()).toBe(empty);
    expect(ws().tabs).toEqual([empty]);
    // Plus vide : Nouveau crée un onglet.
    const fresh = await ws().newDocument();
    expect(fresh).not.toBe(empty);
    expect(ws().tabs.length).toBe(2);
  });

  it("mode par défaut formaté : appliqué aux nouveaux onglets, sauf contenu déconseillé (A2)", async () => {
    fx.destroy();
    fx = createTabsFixture({ defaultMode: "rich" });
    fx.disk.toOpen = [
      opened(1, "Un\n"),
      opened(2, "Texte\n"),
      opened(3, "---\ntitle: x\n---\n\nTexte\n"),
    ];
    // Le premier remplit l'onglet vide de départ, qui garde son mode (au
    // démarrage, `main.ts` lui applique le mode par défaut).
    expect((await ws().open())?.session.mode).toBe("raw");
    const first = await ws().open();
    expect(first?.session.mode).toBe("rich");
    const risky = await ws().open();
    expect(risky?.session.mode).toBe("raw");
    expect(risky?.session.getMarkdown()).toBe("---\ntitle: x\n---\n\nTexte\n");
  });
});

describe("4.4 : opérations concurrentes", () => {
  it("fermer un onglet pendant son enregistrement attend la fin de l'écriture", async () => {
    typeAtEnd(fx, b, "x");
    let release!: () => void;
    fx.disk.hold = new Promise((r) => {
      release = r;
    });
    const saving = b.files.save();
    const closing = ws().closeTab(b);
    await Promise.resolve();
    expect(ws().tabs).toContain(b);
    release();
    expect(await saving).toBe(true);
    // Enregistré entre-temps : plus de question, l'onglet se ferme.
    expect(await closing).toBe(true);
    expect(fx.disk.asked).toEqual([]);
    expect(ws().tabs).toEqual([a]);
    expect(fx.disk.files.get(2)).toContain("Fin Bx");
  });

  it("deux demandes de fermeture du même onglet partagent la même question", async () => {
    typeAtEnd(fx, b, "x");
    fx.disk.answers = ["discard"];
    const [one, two] = await Promise.all([ws().closeTab(b), ws().closeTab(b)]);
    expect([one, two]).toEqual([true, true]);
    expect(fx.disk.asked.length).toBe(1);
  });
});

describe("4.5 : fermetures", () => {
  it("onglet modifié : activé avant la question ; « Annuler » le garde", async () => {
    typeAtEnd(fx, a, "x");
    await ws().activate(b);
    fx.disk.answers = ["cancel"];
    expect(await ws().closeTab(a)).toBe(false);
    expect(ws().active).toBe(a);
    expect(ws().tabs).toEqual([a, b]);
    expect(fx.disk.asked).toEqual(["doc1.md"]);
    expect(fx.disk.released).toEqual([]);
  });

  it("onglet modifié, « Enregistrer » qui échoue : l'onglet reste, toujours modifié", async () => {
    typeAtEnd(fx, a, "x");
    fx.disk.answers = ["save"];
    fx.disk.failures = 1;
    expect(await ws().closeTab(a)).toBe(false);
    expect(ws().tabs).toContain(a);
    expect(a.store.state.modified).toBe(true);
    expect(fx.errors.length).toBe(1);
  });

  it("fenêtre, aucun onglet modifié : fermeture sans question", async () => {
    expect(await ws().canCloseWindow()).toBe(true);
    expect(fx.disk.asked).toEqual([]);
  });

  it("fenêtre, un seul onglet modifié : la question habituelle, onglet activé", async () => {
    typeAtEnd(fx, b, "x");
    await ws().activate(a);
    fx.disk.answers = ["discard"];
    expect(await ws().canCloseWindow()).toBe(true);
    expect(fx.disk.asked).toEqual(["doc2.md"]);
    expect(ws().active).toBe(b);
  });

  it("fenêtre, plusieurs onglets modifiés : une seule question qui les nomme", async () => {
    typeAtEnd(fx, a, "x");
    await ws().activate(b);
    typeAtEnd(fx, b, "y");
    fx.disk.answers = ["cancel"];
    expect(await ws().canCloseWindow()).toBe(false);
    expect(fx.disk.asked).toEqual(["doc1.md + doc2.md"]);
    fx.disk.answers = ["discard"];
    expect(await ws().canCloseWindow()).toBe(true);
    expect(fx.disk.saves).toEqual([]);
  });

  it("« Tout enregistrer » : de gauche à droite", async () => {
    typeAtEnd(fx, a, "x");
    await ws().activate(b);
    typeAtEnd(fx, b, "y");
    fx.disk.answers = ["save"];
    expect(await ws().canCloseWindow()).toBe(true);
    expect(fx.disk.saves.map((s) => s.docId)).toEqual([1, 2]);
    expect([a.store.state.modified, b.store.state.modified]).toEqual([false, false]);
  });

  it("« Tout enregistrer » avec un échec : arrêt, rien n'est fermé, ce qui est enregistré le reste", async () => {
    // Ordre des onglets : A, B, C (C ajouté après B).
    await ws().activate(b);
    const c = ws().addTab();
    loadFile(c, 3, "Trois\n");
    expect(ws().tabs).toEqual([a, b, c]);
    for (const tab of [a, b, c]) {
      await ws().activate(tab);
      typeAtEnd(fx, tab, "x");
    }
    fx.disk.answers = ["save"];
    // A réussit, B échoue : C n'est pas tenté.
    const saveB = b.files.save.bind(b.files);
    b.files.save = () => {
      fx.disk.failures = 1;
      return saveB();
    };
    expect(await ws().canCloseWindow()).toBe(false);
    expect(fx.disk.saves.map((s) => s.docId)).toEqual([1]);
    expect(ws().tabs).toEqual([a, b, c]);
    expect([a, b, c].map((t) => t.store.state.modified)).toEqual([false, true, true]);
    expect(fx.errors.length).toBe(1);
  });

  it("« Tout enregistrer » : un « Enregistrer sous » annulé arrête aussi la fermeture", async () => {
    const untitled = ws().addTab();
    await ws().activate(untitled);
    typeAtEnd(fx, untitled, "nouveau");
    typeAtEnd(fx, a, "x");
    fx.disk.answers = ["save"];
    // Le faux « Enregistrer sous » réussit toujours : on le fait annuler.
    untitled.files.saveAs = () => Promise.resolve(false);
    const saveUntitled = untitled.files.save.bind(untitled.files);
    untitled.files.save = () => saveUntitled().then(() => false);
    expect(await ws().canCloseWindow()).toBe(false);
    expect(ws().tabs.length).toBe(3);
  });

  it("UF3 (0.5.1) : fermeture acceptée puis mise à jour impossible : la fenêtre reprend", async () => {
    typeAtEnd(fx, a, "x");
    fx.disk.answers = ["discard"];
    expect(await ws().canCloseWindow()).toBe(true);
    expect(await ws().whenNoClosing()).toBe(false);
    ws().reopenWindow();
    expect(await ws().whenNoClosing()).toBe(true);
    // Rien n'a été jeté : le document est toujours là, toujours modifié (règle 4).
    expect(a.store.state.modified).toBe(true);
    expect(ws().tabs).toContain(a);
  });

  it("deux demandes de fermeture de la fenêtre : une seule question", async () => {
    typeAtEnd(fx, a, "x");
    await ws().activate(b);
    typeAtEnd(fx, b, "y");
    fx.disk.answers = ["discard"];
    const [one, two] = await Promise.all([ws().canCloseWindow(), ws().canCloseWindow()]);
    expect([one, two]).toEqual([true, true]);
    expect(fx.disk.asked.length).toBe(1);
  });
});

describe("4.11 : Ctrl+Tab / Ctrl+Maj+Tab", () => {
  it("onglet suivant / précédent, en boucle", async () => {
    const c = ws().addTab();
    loadFile(c, 3, "Trois\n");
    // Ordre : A, C, B (C ajouté après l'onglet actif A).
    expect(await ws().cycle(1)).toBe(c);
    expect(await ws().cycle(1)).toBe(b);
    expect(await ws().cycle(1)).toBe(a);
    expect(await ws().cycle(-1)).toBe(b);
    expect(ws().active).toBe(b);
  });

  it("un seul onglet : reste sur place", async () => {
    await ws().closeTab(b);
    expect(await ws().cycle(1)).toBe(a);
  });
});
