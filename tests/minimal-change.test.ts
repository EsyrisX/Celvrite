import { describe, expect, it } from "vitest";
import { minimalChange } from "../src/editor/raw";

function apply(from: string, to: string): string {
  const c = minimalChange(from, to);
  return c ? from.slice(0, c.from) + c.insert + from.slice(c.to) : from;
}

describe("minimalChange", () => {
  it("null si identique", () => {
    expect(minimalChange("abc", "abc")).toBeNull();
  });

  it("ne remplace que la partie modifiée", () => {
    expect(minimalChange("aXc", "aYc")).toEqual({ from: 1, to: 2, insert: "Y" });
  });

  it.each([
    ["", "nouveau"],
    ["ancien", ""],
    ["aaa", "aaaa"],
    ["abcabc", "abc"],
    ["# T\n\ntexte\n", "# T\n\ntexte modifié\n\n***\n"],
  ])("%j -> %j donne le bon résultat", (from, to) => {
    expect(apply(from, to)).toBe(to);
  });
});
