/** 4.8 : compteurs de la barre d'état (pur) et leur coût sur 1 Mo. */
import { describe, expect, it } from "vitest";
import { countText } from "../src/markdown/stats";
import { expectWithinBudget, measure } from "./helpers/perf";

describe("4.8 : countText", () => {
  it.each<[string, number, number]>([
    ["", 0, 0],
    ["Bonjour le monde", 3, 16],
    ["aujourd'hui l’été, porte-clés", 3, 29],
    ["# Titre\n\n- un\n- deux 42", 4, 20],
    ["émoji 😀 ici", 2, 11],
    ["  \n\n  ", 0, 4],
  ])("%j : %i mots, %i caractères", (text, words, characters) => {
    expect(countText(text)).toEqual({ words, characters });
  });

  it("1 Mo : moins de 30 ms (médiane ; 90 ms en CI)", async () => {
    const para =
      "Un paragraphe de texte avec des mots accentués, aujourd'hui l'été, et du **gras** 123.\n\n";
    const text = para.repeat(Math.ceil(1_000_000 / para.length));
    const times = await measure(() => countText(text), { warmup: 3, samples: 11 });
    expectWithinBudget("comptage sur 1 Mo", times, { local: 30 });
  });
});
