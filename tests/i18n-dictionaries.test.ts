/**
 * L2 : les deux dictionnaires ont les mêmes clés, aucune chaîne vide, et chaque
 * fonction utilise les mêmes paramètres dans les deux langues.
 *
 * Le compilateur vérifie déjà la forme (`en: Messages`) ; ces tests vérifient le
 * contenu, que les types ne voient pas (chaîne vide, paramètre oublié dans le texte).
 */
import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { fr } from "../src/i18n/fr";

type Leaf = string | ((...args: never[]) => unknown);
interface Tree {
  readonly [key: string]: Leaf | Tree;
}

function leaves(tree: Tree, prefix = ""): Map<string, Leaf> {
  const out = new Map<string, Leaf>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    if (typeof value === "string" || typeof value === "function") out.set(path, value);
    else for (const [p, v] of leaves(value, path)) out.set(p, v);
  }
  return out;
}

const frLeaves = leaves(fr);
const enLeaves = leaves(en);

/** Marqueur du paramètre n°i : on le retrouve dans le texte s'il y est utilisé. */
const mark = (i: number): string => `⟦${String(i)}⟧`;

/** Paramètres qui ne sont pas des valeurs simples (tableaux de noms). */
const SPECIAL_ARGS: Readonly<Record<string, readonly unknown[]>> = {
  "drop.ignored": [[mark(0), "⟦0b⟧"]],
  "dialogs.unsavedManyMessage": [[mark(0), "⟦0b⟧"]],
};

function call(path: string, fn: Leaf): string {
  if (typeof fn === "string") return fn;
  const args = SPECIAL_ARGS[path] ?? Array.from({ length: fn.length }, (_, i) => mark(i));
  const result = (fn as (...a: unknown[]) => unknown)(...args);
  expect(typeof result, path).toBe("string");
  return result as string;
}

/** Numéros des paramètres retrouvés dans le texte. */
function usedParams(text: string): number[] {
  return [...text.matchAll(/⟦(\d+)⟧/gu)]
    .map((m) => Number(m[1]))
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort();
}

describe("L2 : dictionnaires français et anglais", () => {
  it("mêmes clés, à toutes les profondeurs", () => {
    expect([...enLeaves.keys()].sort()).toEqual([...frLeaves.keys()].sort());
    expect(frLeaves.size).toBeGreaterThan(300);
  });

  it("même nature pour chaque clé (texte ou fonction), même nombre de paramètres", () => {
    for (const [path, frValue] of frLeaves) {
      const enValue = enLeaves.get(path);
      expect(typeof enValue, path).toBe(typeof frValue);
      if (typeof frValue === "function" && typeof enValue === "function") {
        expect(enValue.length, path).toBe(frValue.length);
      }
    }
  });

  it("aucune chaîne vide (textes, et résultat de chaque fonction)", () => {
    for (const [name, dict] of [
      ["fr", frLeaves],
      ["en", enLeaves],
    ] as const) {
      for (const [path, value] of dict) {
        expect(call(path, value).trim(), `${name}:${path}`).not.toBe("");
      }
    }
  });

  it("mêmes paramètres d'interpolation utilisés dans chaque traduction", () => {
    let checked = 0;
    for (const [path, frValue] of frLeaves) {
      if (typeof frValue !== "function") continue;
      const enValue = enLeaves.get(path);
      if (enValue === undefined) throw new Error(path);
      expect(usedParams(call(path, enValue)), path).toEqual(usedParams(call(path, frValue)));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(60);
  });

  it("le test voit bien un paramètre oublié", () => {
    expect(usedParams("Fermer l'onglet")).toEqual([]);
    expect(usedParams(fr.tabs.close(mark(0)))).toEqual([0]);
  });

  it("quelques traductions de référence (termes de l'interface)", () => {
    expect(en.untitled).toBe("Untitled");
    expect(en.toolbar.richMode).toBe("Formatted mode");
    expect(en.status.modeRaw).toBe("Source");
    expect(en.dialogs.unsavedMessage("a.md")).toBe(
      "Do you want to save the changes made to “a.md”?",
    );
    expect(en.status.counts(1, 2)).toBe("1 word, 2 characters");
    expect(en.status.counts(1234, 1)).toBe("1,234 words, 1 character");
    expect(en.find.count(null, 0, false)).toBe("0 results");
  });
});
