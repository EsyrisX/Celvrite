// @vitest-environment jsdom
/**
 * E1 à E3 (0.4.0) : enregistrer un document PMD dans de vrais onglets (même câblage
 * que main.ts), avec un double des commandes Rust (`save_pmd`, `pmd_save_as_*`) :
 * - Ctrl+S envoie le corps ; « enregistré » seulement après la réussite et pour la
 *   version envoyée (règle 1) ;
 * - un refus n'écrit rien, garde « modifié », donne la ligne du corps et comment
 *   corriger, et propose « Enregistrer sous… » en `.md` ;
 * - « Enregistrer sous » : PMD (même document) ou Markdown (pertes annoncées avant
 *   l'écriture, le document devient un document Markdown) ;
 * - fermeture refusée plutôt que perte (règle 5) ; bascule aperçu / brut sans effet
 *   sur « modifié » (règle 4) ;
 * - sauvegarde automatique : refus sans fenêtre, arrêtée jusqu'à la prochaine
 *   modification, message dans l'état du document (barre d'état) ;
 * - récupération : un PMD rouvert en PMD, ou son corps en document sans titre.
 */
import { afterEach, describe, expect, it } from "vitest";
import type {
  ConfirmText,
  MarkdownLoss,
  PmdFileApi,
  PmdInfo,
  PmdRefusal,
  PmdSaveAsOutcome,
  PmdSaveAsPick,
  PmdSaveOutcome,
  Recovered,
} from "../src/ipc";
import { t } from "../src/i18n";
import { AUTO_SAVE_IDLE_MS, AutoSaver } from "../src/state/auto-save";
import { restoreAfterCrash } from "../src/state/recovery";
import type { Tab } from "../src/state/workspace";
import { createStatusBar } from "../src/ui/status-bar";
import { ManualClock } from "./helpers/clock";
import { createTabsFixture, openedPmd, typeAtEnd, type TabsFixture } from "./helpers/tabs";

const BODY = "# Rapport\n\nTexte du corps.\n";
/** Corps après `typeAtEnd` (le texte est tapé avant le dernier saut de ligne). */
const typed = (text: string): string => `${BODY.slice(0, -1)}${text}\n`;

async function settle(rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 0));
}

function info(over: Partial<PmdInfo> = {}): PmdInfo {
  return { state: "valid", readOnly: [], problems: [], hasLayout: false, ...over };
}

const RAW_HTML: PmdRefusal = {
  reason: "invalid",
  problems: [{ code: "raw-html", message: "HTML", bodyLine: 4, fileLine: 9 }],
};

/** Double des commandes Rust d'enregistrement des PMD. */
class FakePmd implements PmdFileApi {
  saves: string[] = [];
  next: PmdSaveOutcome = { kind: "saved", info: info(), layoutRecorded: false };
  /** Retient la réponse de `save` jusqu'à `release()`. */
  hold: Promise<void> | null = null;
  picks: { suggested: string; body: string }[] = [];
  nextPick: PmdSaveAsPick | null = null;
  writes: { token: number; body: string }[] = [];
  nextWrite: PmdSaveAsOutcome = { kind: "saved", docId: 7, path: "/copie.pmd", pmd: info() };

  async save(_docId: number, body: string): Promise<PmdSaveOutcome> {
    this.saves.push(body);
    if (this.hold) await this.hold;
    return this.next;
  }

  pickSaveAs(_docId: number, suggested: string, body: string): Promise<PmdSaveAsPick | null> {
    this.picks.push({ suggested, body });
    return Promise.resolve(this.nextPick);
  }

  writeSaveAs(_docId: number, token: number, body: string): Promise<PmdSaveAsOutcome> {
    this.writes.push({ token, body });
    return Promise.resolve(this.nextWrite);
  }
}

let current: TabsFixture | null = null;
afterEach(() => {
  current?.destroy();
  current = null;
});

interface Setup {
  fx: TabsFixture;
  pmd: FakePmd;
  questions: ConfirmText[];
  answers: boolean[];
  open(pmdInfo?: PmdInfo): Promise<Tab>;
}

function setup(): Setup {
  const pmd = new FakePmd();
  const questions: ConfirmText[] = [];
  const answers: boolean[] = [];
  const fx = createTabsFixture({
    pmdFiles: pmd,
    confirm: (text) => {
      questions.push(text);
      return Promise.resolve(answers.shift() ?? false);
    },
  });
  current = fx;
  return {
    fx,
    pmd,
    questions,
    answers,
    open: async (pmdInfo = info()) => {
      fx.disk.toOpen.push(openedPmd(7, BODY, pmdInfo));
      const tab = await fx.workspace.open();
      if (!tab) throw new Error("onglet attendu");
      return tab;
    },
  };
}

describe("E1 (0.4.0) : Ctrl+S sur un document PMD", () => {
  it("envoie le corps, puis « enregistré » et nouvel état du fichier", async () => {
    const s = setup();
    const tab = await s.open(info({ state: "errors", problems: RAW_HTML.problems }));
    await tab.modes.toggle(); // mode brut
    typeAtEnd(s.fx, tab, "Ajout.");
    expect(tab.store.state.modified).toBe(true);
    let saved = 0;
    tab.files.onSaved(() => saved++);
    expect(await tab.files.save()).toBe(true);
    expect(s.pmd.saves).toEqual([typed("Ajout.")]);
    expect(tab.store.state.modified).toBe(false);
    expect(tab.store.state.pmd).toEqual(info());
    expect(saved).toBe(1);
    // Le fichier Markdown n'est jamais écrit par `save_file` pour un PMD.
    expect(s.fx.disk.saves).toEqual([]);
  });

  it("sans modification : le corps lu, tel quel (Rust redonne les mêmes octets)", async () => {
    const s = setup();
    const tab = await s.open();
    expect(await tab.files.save()).toBe(true);
    expect(s.pmd.saves).toEqual([BODY]);
  });

  it("frappe pendant l'écriture : le document reste « modifié » (règle 1)", async () => {
    const s = setup();
    const tab = await s.open();
    await tab.modes.toggle();
    let release = (): void => undefined;
    s.pmd.hold = new Promise<void>((r) => {
      release = r;
    });
    typeAtEnd(s.fx, tab, "A");
    const saving = tab.files.save();
    await settle(2);
    typeAtEnd(s.fx, tab, "B");
    release();
    expect(await saving).toBe(true);
    expect(s.pmd.saves).toEqual([typed("A")]);
    expect(tab.store.state.modified).toBe(true);
  });

  it("refus : rien d'« enregistré », message avec la ligne et la correction, sortie en .md", async () => {
    const s = setup();
    const tab = await s.open();
    await tab.modes.toggle();
    typeAtEnd(s.fx, tab, "<b>x</b>");
    s.pmd.next = { kind: "refused", refusal: RAW_HTML };
    s.answers.push(false); // « Fermer »
    expect(await tab.files.save()).toBe(false);
    expect(tab.store.state.modified).toBe(true);
    const question = s.questions[0];
    expect(question?.title).toBe(t.pmd.refused.dialogTitle);
    expect(question?.message).toContain(t.pmd.refused.title);
    expect(question?.message).toContain(t.pmd.refused.line(4, t.pmd.codes["raw-html"]));
    expect(question?.message).toContain("\\<");
    expect(question?.message).toContain(t.pmd.refused.offer);
    expect(question?.confirm).toBe(t.pmd.refused.saveAsMarkdown);
    expect(s.pmd.picks).toEqual([]);

    // « Enregistrer sous… (.md) » : le dialogue propose le même nom en `.md`.
    s.answers.push(true);
    s.pmd.nextPick = null; // annulé dans le dialogue
    expect(await tab.files.save()).toBe(false);
    expect(s.pmd.picks[0]?.suggested).toBe("doc7.md");
    expect(tab.store.state.modified).toBe(true);
  });

  it("fermeture d'un PMD modifié dont l'enregistrement est refusé : refusée (règle 5)", async () => {
    const s = setup();
    const tab = await s.open();
    await tab.modes.toggle();
    typeAtEnd(s.fx, tab, "%PMD:end");
    s.pmd.next = {
      kind: "refused",
      refusal: {
        reason: "markerLine",
        problems: [{ code: "marker-line", message: "", bodyLine: 4, fileLine: 7 }],
      },
    };
    s.fx.disk.answers.push("save");
    s.answers.push(false);
    expect(await s.fx.workspace.closeTab(tab)).toBe(false);
    expect(s.fx.workspace.tabs).toContain(tab);
    expect(s.questions[0]?.message).toContain("\\%PMD:");
  });

  it("aperçu et brut ne touchent pas à « modifié » (règle 4)", async () => {
    const s = setup();
    const tab = await s.open();
    await tab.modes.toggle();
    typeAtEnd(s.fx, tab, "Ajout.");
    await tab.modes.toggle();
    expect(tab.store.state.pmdView).toBe("preview");
    expect(tab.store.state.modified).toBe(true);
    await tab.modes.toggle();
    expect(tab.store.state.modified).toBe(true);
    expect(tab.session.getMarkdown()).toBe(typed("Ajout."));
  });
});

// M1 (0.4.1) : directives et attributs restent dans le corps enregistré en .md, comme
// texte sans effet ; ils ne sont pas « perdus ». Pertes de report.pmd : test Rust
// pmd_file::fixture_tests::report_pmd_pertes_markdown.
const REPORT_LOSSES = [
  "assetImages",
  "directives",
  "attributes",
  "style",
  "fonts",
  "comments",
] as const;

describe("M1 (0.4.1) : question des pertes d'un PMD enregistré en Markdown", () => {
  async function ask(losses: readonly MarkdownLoss[]): Promise<string | undefined> {
    const s = setup();
    const tab = await s.open();
    s.pmd.nextPick = { token: 3, format: "markdown", name: "report.md", losses: [...losses] };
    s.answers.push(false);
    await tab.files.saveAs();
    return s.questions[0]?.message;
  }
  const after = (message: string, heading: string): string =>
    message.slice(message.indexOf(heading) + heading.length);
  const l = t.pmd.losses;

  it("report.pmd : directives et attributs gardés comme texte, pas parmi les perdus", async () => {
    const message = (await ask(REPORT_LOSSES)) ?? "";
    const lostPart = message.slice(0, message.indexOf(l.keptHeading));
    expect(message).toContain(l.lostHeading);
    expect(message).toContain(l.keptHeading);
    for (const item of [l.items.assetImages, l.items.style, l.items.fonts, l.items.comments]) {
      expect(lostPart).toContain(item);
    }
    const keptPart = after(message, l.keptHeading);
    expect(keptPart).toContain(l.items.directives);
    expect(keptPart).toContain(l.items.attributes);
    expect(lostPart).not.toContain(l.items.directives);
    expect(lostPart).not.toContain(l.items.attributes);
  });

  it("pertes seules : pas de liste « gardés comme texte »", async () => {
    const message = (await ask(["style", "signature"])) ?? "";
    expect(message).toContain(l.lostHeading);
    expect(message).not.toContain(l.keptHeading);
  });

  it("texte seul : pas de liste « perdus »", async () => {
    const message = (await ask(["directives", "attributes"])) ?? "";
    expect(message).toContain(l.keptHeading);
    expect(message).not.toContain(l.lostHeading);
    expect(message).toContain(l.items.directives);
  });

  it("rien : aucune question", async () => {
    expect(await ask([])).toBeUndefined();
  });

  it("anglais : mêmes listes, « kept as text »", async () => {
    const { en } = await import("../src/i18n/en");
    const message = en.pmd.losses.message("report.md", ["• lost"], ["• kept"]);
    expect(message).toContain("Lost:");
    expect(message).toContain("Kept as text, with no effect:");
    expect(en.pmd.losses.message("r.md", [], ["• kept"])).not.toContain("Lost:");
    expect(en.pmd.losses.message("r.md", ["• lost"], [])).not.toContain("Kept as text");
  });
});

describe("E2 (0.4.0) : « Enregistrer sous » d'un document PMD", () => {
  it("en Markdown : pertes annoncées avant l'écriture ; annulé, rien n'est écrit", async () => {
    const s = setup();
    const tab = await s.open();
    s.pmd.nextPick = { token: 3, format: "markdown", name: "doc7.md", losses: ["fonts", "style"] };
    s.answers.push(false);
    expect(await tab.files.saveAs()).toBe(false);
    expect(s.questions[0]?.title).toBe(t.pmd.losses.title);
    expect(s.questions[0]?.message).toContain(t.pmd.losses.items.fonts);
    expect(s.questions[0]?.message).toContain(t.pmd.losses.items.style);
    expect(s.pmd.writes).toEqual([]);
    expect(tab.store.state.pmd).not.toBeNull();
  });

  it("en Markdown, confirmé : le document devient un document Markdown", async () => {
    const s = setup();
    const tab = await s.open();
    s.pmd.nextPick = { token: 3, format: "markdown", name: "doc7.md", losses: ["fonts"] };
    s.pmd.nextWrite = { kind: "saved", docId: 7, path: "/doc7.md", pmd: null };
    s.answers.push(true);
    expect(await tab.files.saveAs()).toBe(true);
    expect(s.pmd.writes).toEqual([{ token: 3, body: BODY }]);
    expect(tab.store.state.pmd).toBeNull();
    expect(tab.store.state.path).toBe("/doc7.md");
    expect(tab.store.state.modified).toBe(false);
    expect(tab.session.restrictions).toEqual({ rawOnly: false, readOnly: false });
    expect(tab.modes.pmd).toBe(false);
    expect(await tab.modes.switchTo("rich")).toBe(true);
  });

  it("en PMD : même document, nouveau chemin, sans question", async () => {
    const s = setup();
    const tab = await s.open();
    s.pmd.nextPick = { token: 5, format: "pmd", name: "copie.pmd", losses: [] };
    expect(await tab.files.saveAs()).toBe(true);
    expect(s.questions).toEqual([]);
    expect(s.pmd.picks[0]?.suggested).toBe("doc7.pmd");
    expect(tab.store.state.path).toBe("/copie.pmd");
    expect(tab.store.state.pmd).toEqual(info());
    expect(tab.session.restrictions.rawOnly).toBe(true);
  });

  it("refus en PMD : message, rien d'enregistré", async () => {
    const s = setup();
    const tab = await s.open();
    await tab.modes.toggle();
    typeAtEnd(s.fx, tab, "x");
    s.pmd.nextPick = { token: 5, format: "pmd", name: "copie.pmd", losses: [] };
    s.pmd.nextWrite = { kind: "refused", refusal: RAW_HTML };
    expect(await tab.files.saveAs()).toBe(false);
    expect(s.fx.errors[0]).toContain(t.pmd.codes["raw-html"]);
    expect(tab.store.state.modified).toBe(true);
    expect(tab.store.state.path).toBe("/doc7.pmd");
  });
});

describe("E3 (0.4.0) : sauvegarde automatique d'un PMD", () => {
  it("refus : rien d'écrit, aucune fenêtre, arrêtée jusqu'à la prochaine modification", async () => {
    const s = setup();
    const clock = new ManualClock();
    const auto = new AutoSaver({
      workspace: s.fx.workspace,
      enabled: () => true,
      blocked: () => false,
      notify: s.fx.notify,
      clock,
    });
    const tab = await s.open();
    const status = createStatusBar(s.fx.workspace);
    const warning = status.element.querySelector<HTMLElement>(".ml-statusbar__warning");
    await tab.modes.toggle();
    s.pmd.next = { kind: "refused", refusal: RAW_HTML };
    typeAtEnd(s.fx, tab, "<b>x</b>");
    clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.pmd.saves).toHaveLength(1);
    expect(s.questions).toEqual([]);
    expect(s.fx.errors).toEqual([]);
    expect(tab.store.state.modified).toBe(true);
    const note = t.pmd.autoSaveRefused(t.pmd.refused.line(4, t.pmd.codes["raw-html"]));
    expect(tab.store.state.autoSaveNote).toBe(note);
    expect(warning?.hidden).toBe(false);
    expect(warning?.textContent).toBe(note);
    // Plus d'essai sans modification.
    clock.advance(AUTO_SAVE_IDLE_MS * 3);
    await settle();
    expect(s.pmd.saves).toHaveLength(1);
    // La modification suivante lève l'arrêt ; l'enregistrement réussit.
    s.pmd.next = { kind: "saved", info: info(), layoutRecorded: false };
    typeAtEnd(s.fx, tab, " corrigé");
    expect(tab.store.state.autoSaveNote).toBeNull();
    clock.advance(AUTO_SAVE_IDLE_MS);
    await settle();
    expect(s.pmd.saves).toHaveLength(2);
    expect(tab.store.state.modified).toBe(false);
    expect(auto.isSuspended(tab)).toBe(false);
  });
});

describe("E3 (0.4.0) : récupération d'un document PMD", () => {
  const recovery = (recovered: Recovered, name: string) => ({
    pending: () =>
      Promise.resolve([
        { id: 1, name, savedAt: 0, hasPath: true, fileChanged: false, fileMissing: false },
      ]),
    restore: () => Promise.resolve(recovered),
    discard: () => Promise.resolve(),
  });

  it("fichier inchangé : rouvert en PMD, corps récupéré, en brut, « modifié »", async () => {
    const s = setup();
    const body = `${BODY}Récupéré.\n`;
    await restoreAfterCrash({
      workspace: s.fx.workspace,
      api: recovery(
        {
          content: body,
          lineEnding: "lf",
          hasBom: false,
          mode: "raw",
          docId: 9,
          path: "/rapport.pmd",
          fileChanged: false,
          pmd: info(),
        },
        "rapport.pmd",
      ),
      choose: () => Promise.resolve("safe"),
      notify: s.fx.notify,
    });
    const tab = s.fx.workspace.active;
    expect(tab.store.state.pmd).toEqual(info());
    expect(tab.store.state.pmdView).toBe("raw");
    expect(tab.session.getMarkdown()).toBe(body);
    expect(tab.store.state.modified).toBe(true);
    expect(tab.session.restrictions).toEqual({ rawOnly: true, readOnly: false });
    expect(s.fx.infoMessages()).toContain(t.recovery.restored("rapport.pmd"));
  });

  it("fichier changé : le corps en document Markdown sans titre, avec un message", async () => {
    const s = setup();
    await restoreAfterCrash({
      workspace: s.fx.workspace,
      api: recovery(
        {
          content: BODY,
          lineEnding: "lf",
          hasBom: false,
          mode: "raw",
          docId: null,
          path: null,
          fileChanged: true,
        },
        "rapport.pmd",
      ),
      choose: () => Promise.resolve("safe"),
      notify: s.fx.notify,
    });
    const tab = s.fx.workspace.active;
    expect(tab.store.state.pmd).toBeNull();
    expect(tab.store.state.docId).toBeNull();
    expect(tab.session.getMarkdown()).toBe(BODY);
    expect(tab.store.state.modified).toBe(true);
    expect(s.fx.infoMessages()).toContain(t.recovery.restoredPmdAsMarkdown("rapport.pmd"));
  });
});
