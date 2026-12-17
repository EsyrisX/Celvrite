import { describe, expect, it } from "vitest";
import { createSerialLogger, formatLog } from "../src/ipc/log";

describe("G1 : format du journal", () => {
  it("une ligne « événement clé=valeur », valeurs avec espaces entre guillemets", () => {
    expect(
      formatLog("mode.switchTo", { tab: "onglet-1", target: "rich", busy: false, size: 12 }),
    ).toBe("mode.switchTo tab=onglet-1 target=rich busy=false size=12");
    expect(
      formatLog("ouvrir", { path: "C:\\Mes documents\\a.md", risks: ["frontMatter", "math"] }),
    ).toBe('ouvrir path="C:\\\\Mes documents\\\\a.md" risks=[frontMatter,math]');
    expect(formatLog("fenêtre.affichée")).toBe("fenêtre.affichée");
    expect(formatLog("x", { running: null })).toBe("x running=null");
  });
});

describe("H4 : forme du journal", () => {
  it("lettres accentuées sans guillemets ; espaces et caractères spéciaux entre guillemets", () => {
    expect(formatLog("d", { decision: "formaté", état: "déjà-ouvert" })).toBe(
      "d decision=formaté état=déjà-ouvert",
    );
    expect(formatLog("d", { a: "deux mots", b: 'gu"illemet', c: "x=y", d: "" })).toBe(
      'd a="deux mots" b="gu\\"illemet" c="x=y" d=',
    );
  });

  it("les lignes sont écrites dans l'ordre, une écriture après l'autre", async () => {
    const written: string[] = [];
    const pending: (() => void)[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    // Écriture simulée : se termine quand on la libère (dans le désordre ci-dessous).
    const log = createSerialLogger(
      (line) =>
        new Promise<void>((resolve) => {
          inFlight++;
          maxInFlight = Math.max(maxInFlight, inFlight);
          pending.push(() => {
            written.push(line);
            inFlight--;
            resolve();
          });
        }),
    );
    log("mode.prepareForContent", { size: 38 });
    log("mode.prepareForContent.décision", { decision: "brut" });
    log("mode.documentLoaded");
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 0));
      pending.pop()?.(); // la plus récente d'abord, s'il y en a plusieurs
    }
    await new Promise((r) => setTimeout(r, 0));
    expect(maxInFlight).toBe(1);
    expect(written).toEqual([
      "mode.prepareForContent size=38",
      "mode.prepareForContent.décision decision=brut",
      "mode.documentLoaded",
    ]);
  });

  it("un échec d'écriture n'arrête pas les lignes suivantes", async () => {
    const written: string[] = [];
    const log = createSerialLogger((line) =>
      line.startsWith("panne")
        ? Promise.reject(new Error("non"))
        : (written.push(line), Promise.resolve()),
    );
    log("panne");
    log("suite");
    await new Promise((r) => setTimeout(r, 0));
    expect(written).toEqual(["suite"]);
  });
});
