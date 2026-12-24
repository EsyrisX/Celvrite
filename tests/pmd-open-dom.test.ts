// @vitest-environment jsdom
/**
 * V2 (0.4.0) : ouvrir et voir un fichier PMD dans de vrais onglets (CodeMirror par
 * onglet, Milkdown partagé, même câblage que main.ts) :
 * - un PMD s'ouvre en aperçu ; le mode brut (Ctrl+E) montre son corps en lecture
 *   seule ; Milkdown n'en reçoit jamais le contenu, même avec le mode formaté par
 *   défaut ;
 * - rien n'est jamais écrit (règles de sécurité des données) : ni Ctrl+S, ni
 *   « Enregistrer sous », ni la bascule, ni la fermeture ne demandent d'écriture.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { PmdInfo } from "../src/ipc";
import { t } from "../src/i18n";
import {
  createTabsFixture,
  opened,
  openedPmd as pmdFile,
  rawView,
  type TabsFixture,
} from "./helpers/tabs";

const BODY = "# Rapport\n\nTexte du **corps**.\n";

function pmdInfo(over: Partial<PmdInfo> = {}): PmdInfo {
  return { state: "valid", readOnly: [], problems: [], hasLayout: false, ...over };
}

function openedPmd(docId: number, content: string, pmd: PmdInfo = pmdInfo()) {
  return pmdFile(docId, content, pmd);
}

describe("V2 (0.4.0) : ouvrir et voir un fichier PMD", () => {
  let fx: TabsFixture;
  let richContents: string[];

  afterEach(() => {
    fx.destroy();
  });

  const setup = (): void => {
    richContents = [];
    fx = createTabsFixture({
      defaultMode: "rich",
      onRichContent: (markdown) => richContents.push(markdown),
    });
  };

  it("aperçu par défaut, brut en lecture seule, Milkdown jamais chargé avec le corps", async () => {
    setup();
    fx.disk.toOpen = [openedPmd(7, BODY)];
    const tab = await fx.workspace.open();
    if (!tab) throw new Error("onglet attendu");
    expect(tab.store.state.pmd).toEqual(pmdInfo());
    expect(tab.store.state.pmdView).toBe("preview");
    expect(tab.session.mode).toBe("raw");
    expect(tab.session.getMarkdown()).toBe(BODY);
    expect(tab.session.restrictions).toEqual({ rawOnly: true, readOnly: true });
    // Lecture seule : CodeMirror refuse la saisie, et aucune commande ne s'exécute.
    expect(rawView(tab).state.readOnly).toBe(true);
    expect(tab.session.execute({ id: "bold" })).toBe(false);
    expect(tab.session.getMarkdown()).toBe(BODY);
    // Le mode formaté par défaut ne s'applique pas à un PMD.
    await tab.modes.applyDefaultMode("rich");
    expect(await tab.modes.switchTo("rich")).toBe(false);
    expect(tab.session.mode).toBe("raw");
    expect(richContents).not.toContain(BODY);
    expect(fx.infoMessages()).toEqual([]);
  });

  it("Ctrl+E (toggle) passe de l'aperçu au mode brut et revient, sans Milkdown", async () => {
    setup();
    fx.disk.toOpen = [openedPmd(7, BODY)];
    const tab = await fx.workspace.open();
    if (!tab) throw new Error("onglet attendu");
    expect(await tab.modes.toggle()).toBe(true);
    expect(tab.store.state.pmdView).toBe("raw");
    expect(tab.session.mode).toBe("raw");
    expect(await tab.modes.toggle()).toBe(true);
    expect(tab.store.state.pmdView).toBe("preview");
    expect(richContents).not.toContain(BODY);
    // L'indicateur « modifié » ne bouge pas (règle 4).
    expect(tab.store.state.modified).toBe(false);
  });

  it("ouvrir, basculer, tenter d'enregistrer et fermer : aucune écriture demandée", async () => {
    setup();
    fx.disk.toOpen = [openedPmd(7, BODY)];
    const tab = await fx.workspace.open();
    if (!tab) throw new Error("onglet attendu");
    await tab.modes.toggle();
    await tab.modes.toggle();
    expect(await tab.files.save()).toBe(false);
    expect(await tab.files.saveAs()).toBe(false);
    expect(fx.errors).toEqual([t.pmd.notSavable, t.pmd.notSavable]);
    expect(await fx.workspace.closeTab(tab)).toBe(true);
    // Fermé sans question (jamais modifié) ; Rust est prévenu, rien n'est écrit.
    expect(fx.disk.asked).toEqual([]);
    expect(fx.disk.saves).toEqual([]);
    expect(fx.disk.released).toContain(7);
  });

  it("un document Markdown ouvert ensuite n'a aucune restriction", async () => {
    setup();
    fx.disk.toOpen = [openedPmd(7, BODY), opened(8, "# Notes\n")];
    const pmd = await fx.workspace.open();
    const markdown = await fx.workspace.open();
    if (!pmd || !markdown) throw new Error("onglets attendus");
    expect(markdown.store.state.pmd).toBeNull();
    expect(markdown.session.restrictions).toEqual({ rawOnly: false, readOnly: false });
    expect(markdown.modes.pmd).toBe(false);
    expect(await markdown.modes.switchTo("rich")).toBe(true);
    expect(markdown.session.mode).toBe("rich");
    // Retour à l'onglet PMD : toujours en brut, toujours en lecture seule.
    await fx.workspace.activate(pmd);
    expect(pmd.session.mode).toBe("raw");
    expect(pmd.session.restrictions.readOnly).toBe(true);
    expect(richContents).not.toContain(BODY);
  });

  it("rechargement : état PMD mis à jour, vue gardée", async () => {
    setup();
    fx.disk.toOpen = [openedPmd(7, BODY)];
    const tab = await fx.workspace.open();
    if (!tab) throw new Error("onglet attendu");
    await tab.modes.toggle();
    const errors = pmdInfo({
      state: "errors",
      problems: [{ code: "unknown-id", message: "m", bodyLine: 3, fileLine: 7 }],
    });
    const reloaded = openedPmd(7, "# Autre\n", errors);
    expect(await tab.files.reload(reloaded, { force: false })).toBe("reloaded");
    expect(tab.store.state.pmd).toEqual(errors);
    expect(tab.store.state.pmdView).toBe("raw");
    expect(tab.session.getMarkdown()).toBe("# Autre\n");
    expect(tab.session.restrictions.readOnly).toBe(true);
  });
});
