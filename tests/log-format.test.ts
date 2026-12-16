import { describe, expect, it } from "vitest";
import { formatLog } from "../src/ipc/log";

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
