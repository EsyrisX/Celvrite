// Types de scripts/subset-pmd-fonts.mjs (utilisés par les tests).
export const FONTS_DIR: string;
export const SUMS_FILE: string;
export interface FontSource {
  output: string;
  archive: string;
  archiveSha256: string;
  member: string;
  sha256: string;
}
export const SOURCES: readonly FontSource[];
export function sha256(bytes: Uint8Array): string;
export function sumsText(hashes: Record<string, string>): string;
