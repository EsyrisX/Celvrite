/**
 * X4 (0.4.0, décision 14) : règle de `check-bundle` « aucun dictionnaire dans le
 * paquet initial », vérifiée sur des rapports fabriqués : le bon découpage passe ;
 * la faute (dictionnaire importé statiquement par le point d'entrée) est trouvée ;
 * un dictionnaire absent des fichiers chargés à la demande aussi.
 */
import { describe, expect, it } from "vitest";
import {
  dictionaryCheck,
  initialFiles,
  type ReportChunk as Chunk,
} from "../scripts/bundle-rules.mjs";

const chunk = (fileName: string, over: Partial<Chunk> = {}): Chunk => ({
  fileName,
  isEntry: false,
  imports: [],
  modules: [],
  size: 1,
  ...over,
});

const GOOD: Chunk[] = [
  chunk("index.js", {
    isEntry: true,
    imports: ["shared.js"],
    modules: ["/app/src/main.ts", "/app/src/i18n/index.ts"],
  }),
  chunk("shared.js", { modules: ["/app/src/ui/title.ts"] }),
  chunk("fr.js", { modules: ["/app/src/i18n/fr.ts"] }),
  chunk("en.js", { modules: ["/app/src/i18n/en.ts"] }),
];

describe("X4 (0.4.0) : dictionnaires hors du paquet initial", () => {
  it("paquet initial : entrée et imports statiques", () => {
    expect([...initialFiles(GOOD)].sort()).toEqual(["index.js", "shared.js"]);
  });

  it("bon découpage : aucune faute", () => {
    expect(dictionaryCheck(GOOD)).toEqual({ leaks: [], missing: [] });
  });

  it("faute introduite : dictionnaire dans un fichier importé statiquement", () => {
    const bad = GOOD.map((c) =>
      c.fileName === "shared.js" ? { ...c, modules: [...c.modules, "/app/src/i18n/en.ts"] } : c,
    ).filter((c) => c.fileName !== "en.js");
    const result = dictionaryCheck(bad);
    expect(result.leaks).toEqual(["shared.js: /app/src/i18n/en.ts"]);
    expect(result.missing).toEqual(["en"]);
  });

  it("chemins Windows reconnus", () => {
    const windows = GOOD.map((c) =>
      c.fileName === "index.js"
        ? { ...c, modules: [...c.modules, "C:\\app\\src\\i18n\\fr.ts"] }
        : c,
    );
    expect(dictionaryCheck(windows).leaks).toHaveLength(1);
  });
});
