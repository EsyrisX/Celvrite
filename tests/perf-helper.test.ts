/** P3 : l'outil de mesure lui-même (médiane, marge en CI, message d'échec). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectWithinBudget, measure, median } from "./helpers/perf";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("P3 : mesures de performance", () => {
  it("médiane : une valeur aberrante isolée ne fait pas échouer", () => {
    expect(median([1, 1, 50, 1, 1])).toBe(1);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(() => {
      expectWithinBudget("essai", [1, 1, 50, 1, 1], { local: 5 });
    }).not.toThrow();
  });

  it("échec : médiane, seuil, environnement et toutes les mesures dans le message", () => {
    vi.stubEnv("CI", "");
    expect(() => {
      expectWithinBudget("essai", [6, 7, 8], { local: 5 });
    }).toThrow(
      /essai : médiane 7\.00 ms, seuil 5 ms \(local\) ; mesures \(ms\) : 6\.00, 7\.00, 8\.00/,
    );
  });

  it("en CI, marge plus large (par défaut trois fois le seuil local)", () => {
    vi.stubEnv("CI", "true");
    expect(() => {
      expectWithinBudget("essai", [6, 7, 8], { local: 5 });
    }).not.toThrow();
    expect(() => {
      expectWithinBudget("essai", [6, 7, 8], { local: 5, ci: 6 });
    }).toThrow(/seuil 6 ms \(CI\)/);
  });

  it("échauffement non mesuré", async () => {
    const calls: number[] = [];
    const times = await measure((i) => calls.push(i), { warmup: 3, samples: 4 });
    expect(times.length).toBe(4);
    expect(calls).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});
