// Types de scripts/release-files.mjs (utilisés par les tests).
export const SUMS_FILE: string;
export const STABLE_FILES: readonly string[];
export function expectedFiles(signed?: boolean): string[];
export function updaterSigned(): string[];
export interface TauriFile {
  tauri: string;
  stable: string;
  os: "Windows" | "Linux" | "macOS";
}
export function tauriFiles(version: string, signed?: boolean): TauriFile[];
export function stablePlan(
  version: string,
  os: string,
  paths: readonly string[],
  signed?: boolean,
): { moves: { from: string; to: string }[]; ignored: string[]; errors: string[] };
export const UNSIGNED_IGNORED: Readonly<Record<string, readonly string[]>>;
export function checkFiles(names: string[], signed?: boolean): string[];
export function sums(dir: string, signed?: boolean): string;
