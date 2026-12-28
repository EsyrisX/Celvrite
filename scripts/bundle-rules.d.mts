// Types de scripts/bundle-rules.mjs (utilisés par les tests).
export interface ReportChunk {
  fileName: string;
  isEntry: boolean;
  imports: string[];
  modules: string[];
  size: number;
}
export function initialFiles(report: readonly ReportChunk[]): Set<string>;
export const DICTIONARY: RegExp;
export function dictionaryCheck(report: readonly ReportChunk[]): {
  leaks: string[];
  missing: string[];
};
