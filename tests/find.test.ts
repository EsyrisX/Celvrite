/** 4.9 : recherche pure (requête, correspondances, remplacement). */
import { describe, expect, it } from "vitest";
import {
  MAX_COUNT,
  compileQuery,
  expandReplacement,
  findMatches,
  nextIndex,
  type SearchQuery,
} from "../src/editor/find";

const q = (text: string, opts: Partial<SearchQuery> = {}): SearchQuery => ({
  text,
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  ...opts,
});

function find(text: string, query: SearchQuery, limit?: number) {
  const compiled = compileQuery(query);
  if (!compiled.ok) throw new Error(compiled.error);
  return findMatches(text, query, compiled.regexp, limit);
}

const spans = (text: string, query: SearchQuery) =>
  find(text, query).matches.map((m) => text.slice(m.from, m.to));

describe("4.9 : correspondances", () => {
  it("littéral : casse ignorée par défaut, caractères spéciaux pris tels quels", () => {
    expect(spans("Chat chat CHAT", q("chat"))).toEqual(["Chat", "chat", "CHAT"]);
    expect(spans("Chat chat", q("chat", { caseSensitive: true }))).toEqual(["chat"]);
    expect(spans("a.b axb (x)", q("a.b"))).toEqual(["a.b"]);
    expect(spans("1+1=2 (x)", q("(x)"))).toEqual(["(x)"]);
  });

  it("mot entier, lettres accentuées comprises", () => {
    expect(spans("été étés pré-été", q("été", { wholeWord: true }))).toEqual(["été", "été"]);
    expect(spans("chat chaton chat_x", q("chat", { wholeWord: true }))).toEqual(["chat"]);
  });

  it("expression régulière : groupes, ^ et $ par ligne ; correspondances vides ignorées", () => {
    const text = "a1\nb22\nc333";
    expect(spans(text, q("^[a-z]\\d+$", { regex: true }))).toEqual(["a1", "b22", "c333"]);
    expect(find("xyz", q("a*", { regex: true })).matches).toEqual([]);
    expect(spans("aXbX", q("X|^", { regex: true }))).toEqual(["X", "X"]);
  });

  it("regex invalide : erreur, pas d'exception", () => {
    const compiled = compileQuery(q("(a", { regex: true }));
    expect(compiled.ok).toBe(false);
    if (!compiled.ok) expect(compiled.error).toMatch(/./);
  });

  it("limite de comptage", () => {
    const text = "a ".repeat(MAX_COUNT + 5);
    const list = find(text, q("a"));
    expect(list.matches.length).toBe(MAX_COUNT);
    expect(list.capped).toBe(true);
  });

  it("texte vide : aucune correspondance", () => {
    expect(find("abc", q("")).matches).toEqual([]);
  });
});

describe("4.9 : remplacement", () => {
  const m = (text: string, groups: string[]) => ({ from: 0, to: text.length, text, groups });
  it("groupes $1, $&, $$ en regex ; texte tel quel en littéral", () => {
    const match = m("2026-12-16", ["2026", "12", "16"]);
    expect(expandReplacement("$3/$2/$1", match, true)).toBe("16/12/2026");
    expect(expandReplacement("[$&]", match, true)).toBe("[2026-12-16]");
    expect(expandReplacement("$$1", match, true)).toBe("$1");
    expect(expandReplacement("$9", match, true)).toBe("$9");
    expect(expandReplacement("$12", match, true)).toBe("20262");
    expect(expandReplacement("$1", match, false)).toBe("$1");
  });
});

describe("4.9 : suivant / précédent, en boucle", () => {
  const matches = [0, 10, 20].map((from) => ({ from, to: from + 2, text: "ab", groups: [] }));
  it.each<[number, number, 1 | -1, number]>([
    [0, 0, 1, 0],
    [0, 2, 1, 1],
    [10, 12, 1, 2],
    [20, 22, 1, 0],
    [15, 15, -1, 1],
    [0, 2, -1, 2],
    [10, 12, -1, 0],
  ])("sélection [%i, %i], direction %i -> %i", (from, to, dir, expected) => {
    expect(nextIndex(matches, from, to, dir)).toBe(expected);
  });
});
