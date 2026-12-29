// Types de scripts/release-files.mjs (utilisés par les tests).
export const SUMS_FILE: string;
export const STABLE_FILES: readonly string[];
export function expectedFiles(): string[];
export interface TauriFile {
  tauri: string;
  stable: string;
  os: "Windows" | "Linux" | "macOS";
}
export function tauriFiles(version: string): TauriFile[];
export function stablePlan(
  version: string,
  os: string,
  paths: readonly string[],
): { moves: { from: string; to: string }[]; errors: string[] };
export function checkFiles(names: string[]): string[];
export function sums(dir: string): string;
