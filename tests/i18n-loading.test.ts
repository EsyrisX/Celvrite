/**
 * X4 (0.4.0, décision 14) : chargement du dictionnaire actif par `import()`. Un échec
 * ne laisse pas l'interface sans textes : repli sur l'anglais (sur le français si
 * c'est l'anglais qui manque), et une ligne dans le journal.
 */
import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { fr } from "../src/i18n/fr";
import { loadDictionary, type DictionaryLoaders } from "../src/i18n";
import type { LogFields } from "../src/ipc/log";

const loaders = (failing: "fr" | "en" | null): DictionaryLoaders => ({
  fr: () => (failing === "fr" ? Promise.reject(new Error("fr absent")) : Promise.resolve(fr)),
  en: () => (failing === "en" ? Promise.reject(new Error("en absent")) : Promise.resolve(en)),
});

describe("X4 (0.4.0) : chargement du dictionnaire actif", () => {
  it("chargé : la langue demandée, rien dans le journal", async () => {
    const lines: string[] = [];
    const loaded = await loadDictionary("fr", loaders(null), (event) => lines.push(event));
    expect(loaded).toEqual({ language: "fr", messages: fr });
    expect(lines).toEqual([]);
  });

  it("le français ne se charge pas : anglais, et une ligne dans le journal", async () => {
    const lines: [string, LogFields | undefined][] = [];
    const loaded = await loadDictionary("fr", loaders("fr"), (event, fields) =>
      lines.push([event, fields]),
    );
    expect(loaded.language).toBe("en");
    expect(loaded.messages).toBe(en);
    expect(lines).toEqual([["langue.échec", { langue: "fr", repli: "en" }]]);
  });

  it("l'anglais ne se charge pas : français", async () => {
    const loaded = await loadDictionary("en", loaders("en"), () => undefined);
    expect(loaded).toEqual({ language: "fr", messages: fr });
  });
});
