// UF3 (0.5.1) : contrôleur des mises à jour (`src/state/updates.ts`), par injection :
// sans Tauri ni DOM. Règles U1 à U5 et décisions 8, 11, 12, 13 de
// docs/MISES-A-JOUR-ETUDE.md.
import { describe, expect, it } from "vitest";
import type { UpdateApi, UpdateInstallOutcome, UpdateMode, UpdateStatus } from "../src/ipc";
import { t } from "../src/i18n";
import type { UpdateChoice } from "../src/settings";
import { UPDATE_CHECK_DELAY_MS, UpdateController, type UpdateNotice } from "../src/state/updates";

const PAGE = "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2";
const AVAILABLE: UpdateStatus = {
  kind: "available",
  version: "0.5.2",
  page: PAGE,
  notifyReason: null,
};
const READY: UpdateStatus = { kind: "ready", version: "0.5.2", page: PAGE };

/** Promesse résolue à la main. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

interface LaunchOptions {
  choice?: UpdateChoice | null;
  answer?: UpdateChoice | null;
  status?: UpdateStatus;
  /** L'appel `update_check` lui-même échoue (IPC). */
  checkError?: boolean;
  quit?: boolean;
  install?: UpdateInstallOutcome | Error;
  opened?: boolean;
  ignored?: string | null;
}

/** Un lancement de Celvrite : stockage partagé entre lancements (`store`). */
function launch(
  store: { choice: UpdateChoice | null; ignored: string | null },
  o: LaunchOptions = {},
) {
  const calls = { check: [] as UpdateMode[], install: 0, openPage: 0, asked: 0, quits: 0 };
  /** Ordre des questions de fermeture et des installations. */
  const events: string[] = [];
  const shown: (UpdateNotice | null)[] = [];
  const busy: boolean[] = [];
  const errors: string[] = [];
  const logs: string[] = [];
  let reopened = 0;
  const delays: number[] = [];
  const delay = deferred();
  const api: UpdateApi = {
    check: (mode) => {
      calls.check.push(mode);
      if (o.checkError) return Promise.reject(new Error("ipc"));
      return Promise.resolve(o.status ?? AVAILABLE);
    },
    install: () => {
      calls.install++;
      events.push("installation");
      const outcome = o.install ?? { kind: "failed", detail: "permission denied" };
      return outcome instanceof Error ? Promise.reject(outcome) : Promise.resolve(outcome);
    },
    openPage: () => {
      calls.openPage++;
      return Promise.resolve(o.opened ?? true);
    },
  };
  const controller = new UpdateController({
    api,
    choice: store.choice,
    ask: () => {
      calls.asked++;
      return Promise.resolve(o.answer === undefined ? null : o.answer);
    },
    saveChoice: (choice) => {
      store.choice = choice;
    },
    ignored: () => store.ignored,
    saveIgnored: (version) => {
      store.ignored = version;
    },
    view: {
      show: (notice) => shown.push(notice),
      hide: () => shown.push(null),
      setBusy: (b) => busy.push(b),
    },
    confirmQuit: () => {
      calls.quits++;
      events.push("questions de fermeture");
      return Promise.resolve(o.quit ?? true);
    },
    cancelQuit: () => {
      reopened++;
    },
    notifyError: (m) => errors.push(m),
    wait: (ms) => {
      delays.push(ms);
      return delay.promise;
    },
    log: (event) => logs.push(event),
  });
  return {
    controller,
    calls,
    events,
    shown,
    busy,
    errors,
    logs,
    delays,
    reopened: () => reopened,
    /** Fenêtre affichée, questions de récupération finies, 5 s écoulées. */
    async run(): Promise<void> {
      const started = controller.start(Promise.resolve());
      delay.resolve();
      await started;
      await flush();
    },
    delay,
  };
}

describe("UF3 : accord d'abord (U1)", () => {
  it("aucun appel sans choix : question fermée sans réponse, rien n'est vérifié", async () => {
    const store = { choice: null, ignored: null };
    const first = launch(store, { answer: null });
    await first.run();
    expect(first.calls.asked).toBe(1);
    expect(first.calls.check).toEqual([]);
    expect(store.choice).toBeNull();
    // La question revient au lancement suivant.
    const second = launch(store, { answer: null });
    await second.run();
    expect(second.calls.asked).toBe(1);
    expect(second.calls.check).toEqual([]);
  });

  it("« Ne jamais vérifier » n'appelle rien, ni à la réponse ni aux lancements suivants", async () => {
    const store = { choice: null as UpdateChoice | null, ignored: null };
    const first = launch(store, { answer: "never" });
    await first.run();
    expect(store.choice).toBe("never");
    expect(first.calls.check).toEqual([]);
    const second = launch(store);
    await second.run();
    expect(second.calls.asked).toBe(0);
    expect(second.calls.check).toEqual([]);
    expect(second.calls.openPage + second.calls.install).toBe(0);
  });

  it("réponse enregistrée, puis vérification avec ce choix", async () => {
    const store = { choice: null as UpdateChoice | null, ignored: null };
    const l = launch(store, { answer: "notify" });
    await l.run();
    expect(store.choice).toBe("notify");
    expect(l.calls.check).toEqual(["notify"]);
  });

  it("la question attend la fin des questions déjà posées (récupération)", async () => {
    const store = { choice: null, ignored: null };
    const l = launch(store, { answer: "auto" });
    const recovery = deferred();
    const started = l.controller.start(recovery.promise);
    await flush();
    expect(l.calls.asked).toBe(0);
    recovery.resolve();
    l.delay.resolve();
    await started;
    expect(l.calls.asked).toBe(1);
    expect(l.calls.check).toEqual(["auto"]);
  });
});

describe("UF3 : une vérification par lancement (U2, décision 8)", () => {
  it("5 s après l'affichage de la fenêtre, pas avant", async () => {
    const l = launch({ choice: "auto", ignored: null });
    const started = l.controller.start(Promise.resolve());
    await flush();
    expect(l.delays).toEqual([UPDATE_CHECK_DELAY_MS]);
    expect(UPDATE_CHECK_DELAY_MS).toBe(5000);
    expect(l.calls.check).toEqual([]);
    l.delay.resolve();
    await started;
    expect(l.calls.check).toEqual(["auto"]);
  });

  it("deux lancements : deux vérifications, mais un seul appel par lancement", async () => {
    const store = { choice: "auto" as UpdateChoice | null, ignored: null };
    for (let i = 0; i < 2; i++) {
      const l = launch(store);
      await l.run();
      // Autres occasions dans le même lancement : aucun second appel.
      await l.controller.start(Promise.resolve());
      l.controller.choiceChanged("notify");
      l.controller.choiceChanged("auto");
      await flush();
      expect(l.calls.check).toEqual(["auto"]);
    }
  });

  it("accord donné dans les Paramètres après le lancement : la vérification de ce lancement", async () => {
    const store = { choice: null as UpdateChoice | null, ignored: null };
    const l = launch(store, { answer: null });
    await l.run();
    expect(l.calls.check).toEqual([]);
    l.controller.choiceChanged("notify");
    await flush();
    expect(l.calls.check).toEqual(["notify"]);
  });

  it("choix passé à « Ne jamais vérifier » pendant le délai : aucun appel", async () => {
    const l = launch({ choice: "auto", ignored: null });
    const started = l.controller.start(Promise.resolve());
    await flush();
    l.controller.choiceChanged("never");
    l.delay.resolve();
    await started;
    await flush();
    expect(l.calls.check).toEqual([]);
  });

  it.each([{ kind: "failed" } as const, { kind: "upToDate" } as const])(
    "statut « $kind » : rien d'affiché, journal seulement",
    async (status) => {
      const l = launch({ choice: "auto", ignored: null }, { status });
      await l.run();
      expect(l.shown).toEqual([]);
      expect(l.errors).toEqual([]);
      expect(l.logs).toContain("maj.statut");
    },
  );

  it("erreur de l'appel lui-même : rien d'affiché, journal seulement", async () => {
    const l = launch({ choice: "auto", ignored: null }, { checkError: true });
    await l.run();
    expect(l.calls.check).toEqual(["auto"]);
    expect(l.shown).toEqual([]);
    expect(l.errors).toEqual([]);
    expect(l.logs).toContain("maj.vérification.échec");
  });
});

describe("UF3 : bandeaux (U3, U4, U5, décision 12)", () => {
  it("disponible, avec la raison du format qui prévient seulement", async () => {
    const l = launch(
      { choice: "auto", ignored: null },
      { status: { ...AVAILABLE, notifyReason: "msi" } },
    );
    await l.run();
    expect(l.shown).toEqual([{ kind: "available", version: "0.5.2", page: PAGE, reason: "msi" }]);
  });

  it("prête : bandeau « prête »", async () => {
    const l = launch({ choice: "auto", ignored: null }, { status: READY });
    await l.run();
    expect(l.shown).toEqual([{ kind: "ready", version: "0.5.2", page: PAGE }]);
  });

  it("« Ignorer cette version » : plus annoncée ; une autre version l'est de nouveau", async () => {
    const store = { choice: "notify" as UpdateChoice | null, ignored: null as string | null };
    const first = launch(store);
    await first.run();
    first.controller.ignore();
    expect(store.ignored).toBe("0.5.2");
    expect(first.shown.at(-1)).toBeNull();
    const second = launch(store);
    await second.run();
    expect(second.shown).toEqual([]);
    const third = launch(store, { status: { ...AVAILABLE, version: "0.5.3" } });
    await third.run();
    expect(third.shown).toHaveLength(1);
  });

  it("« Voir la version » : ouverte par Rust ; sinon, l'adresse est donnée", async () => {
    const ok = launch({ choice: "notify", ignored: null });
    await ok.run();
    await ok.controller.openPage();
    expect(ok.calls.openPage).toBe(1);
    expect(ok.errors).toEqual([]);
    const ko = launch({ choice: "notify", ignored: null }, { opened: false });
    await ko.run();
    await ko.controller.openPage();
    expect(ko.errors).toEqual([t.updates.openFailed(PAGE)]);
  });

  it("choix passé à « Ne jamais vérifier » : le bandeau disparaît", async () => {
    const l = launch({ choice: "notify", ignored: null });
    await l.run();
    l.controller.choiceChanged("never");
    expect(l.shown.at(-1)).toBeNull();
  });
});

describe("UF3 : « Mettre à jour et redémarrer » (décisions 11 et 13, règle 5)", () => {
  it("question de fermeture annulée : l'installation n'est jamais lancée", async () => {
    const l = launch({ choice: "auto", ignored: null }, { status: READY, quit: false });
    await l.run();
    await l.controller.install();
    expect(l.calls.quits).toBe(1);
    expect(l.events).toEqual(["questions de fermeture"]);
    expect(l.reopened()).toBe(0);
    expect(l.errors).toEqual([]);
    expect(l.busy).toEqual([true, false]);
  });

  it("questions de fermeture d'abord, puis l'installation", async () => {
    const l = launch({ choice: "auto", ignored: null }, { status: READY });
    await l.run();
    await l.controller.install();
    expect(l.events).toEqual(["questions de fermeture", "installation"]);
  });

  it("échec : message clair, fenêtre rouverte, Celvrite continue (réessai possible)", async () => {
    const l = launch({ choice: "auto", ignored: null }, { status: READY });
    await l.run();
    await l.controller.install();
    expect(l.reopened()).toBe(1);
    expect(l.errors).toEqual([t.updates.installFailed("0.5.2", "permission denied")]);
    // Rust garde la mise à jour prête : le bandeau « prête » reste.
    expect(l.shown.at(-1)?.kind).toBe("ready");
  });

  it("plus rien de prêt : message, bandeau avec la page de la release seulement", async () => {
    const l = launch(
      { choice: "auto", ignored: null },
      { status: READY, install: { kind: "notReady" } },
    );
    await l.run();
    await l.controller.install();
    expect(l.reopened()).toBe(1);
    expect(l.errors).toEqual([t.updates.installNotReady("0.5.2")]);
    expect(l.shown.at(-1)).toEqual({ kind: "installFailed", version: "0.5.2", page: PAGE });
  });

  it("erreur de l'appel : traitée comme un échec, fenêtre rouverte", async () => {
    const l = launch({ choice: "auto", ignored: null }, { status: READY, install: new Error("x") });
    await l.run();
    await l.controller.install();
    expect(l.reopened()).toBe(1);
    expect(l.errors).toHaveLength(1);
  });

  it("deux clics : une seule question et une seule installation", async () => {
    const l = launch({ choice: "auto", ignored: null }, { status: READY });
    await l.run();
    await Promise.all([l.controller.install(), l.controller.install()]);
    expect(l.calls.quits).toBe(1);
    expect(l.calls.install).toBe(1);
  });

  it("rien à installer en « prévenir seulement »", async () => {
    const l = launch({ choice: "notify", ignored: null });
    await l.run();
    await l.controller.install();
    expect(l.calls.quits + l.calls.install).toBe(0);
  });
});
