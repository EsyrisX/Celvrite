// Types de scripts/release-files.mjs (utilisés par les tests).
export const SUMS_FILE: string;
export function expectedFiles(version: string): string[];
export function checkFiles(version: string, names: string[]): string[];
export function sums(version: string, dir: string): string;
