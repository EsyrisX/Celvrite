/**
 * Mesures de performance robustes (P3) : un seuil sur une seule mesure échoue
 * au hasard sur les machines partagées de la CI (5,10 ms pour 5 ms sur Windows).
 *
 * - échauffement non mesuré (compilation JIT, premières analyses) ;
 * - plusieurs mesures, comparaison de la MÉDIANE au seuil ;
 * - seuil strict en local, marge plus large quand `process.env.CI` est défini ;
 * - en cas d'échec, le message donne la médiane, le seuil et toutes les mesures.
 */
import { expect } from "vitest";

export interface Budget {
  /** Seuil de la médiane en local (ms). */
  readonly local: number;
  /** Seuil de la médiane en CI (ms) ; par défaut trois fois le seuil local. */
  readonly ci?: number;
}

export interface MeasureOptions {
  readonly warmup?: number;
  readonly samples?: number;
}

export const onCi = (): boolean => Boolean(process.env.CI);

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] ?? 0)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Temps (ms) de chaque exécution de `run`, après `warmup` exécutions non mesurées. */
export async function measure(
  run: (index: number) => unknown,
  options: MeasureOptions = {},
): Promise<number[]> {
  const warmup = options.warmup ?? 5;
  const samples = options.samples ?? 21;
  for (let i = 0; i < warmup; i++) await run(i);
  const times: number[] = [];
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    await run(warmup + i);
    times.push(performance.now() - start);
  }
  return times;
}

/** Vérifie la médiane de `times` contre le budget ; renvoie la médiane. */
export function expectWithinBudget(
  label: string,
  times: readonly number[],
  budget: Budget,
): number {
  const limit = onCi() ? (budget.ci ?? budget.local * 3) : budget.local;
  const value = median(times);
  const detail = times.map((t) => t.toFixed(2)).join(", ");
  expect(
    value,
    `${label} : médiane ${value.toFixed(2)} ms, seuil ${String(limit)} ms (${onCi() ? "CI" : "local"}) ; mesures (ms) : ${detail}`,
  ).toBeLessThan(limit);
  return value;
}
