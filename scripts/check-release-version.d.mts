// Types de scripts/check-release-version.mjs (utilisés par les tests).
export type Versions = Record<string, string | undefined>;
export function readVersions(root: string): Versions;
export function checkRelease(versions: Versions, tag?: string): string | null;
