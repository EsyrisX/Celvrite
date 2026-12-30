// Types de scripts/update-manifest.mjs (utilisés par les tests).
import type { KeyObject } from "node:crypto";

export const MANIFEST_FILE: string;
export const UPDATER_ARCHIVE: string;
export const DEFAULT_REPO: string;
export const PLATFORMS: Readonly<Record<string, string>>;
export interface PublicKey {
  id: string;
  keyId: Buffer;
  key: KeyObject;
}
export interface Manifest {
  version: string;
  notes: string;
  pub_date: string;
  platforms: Record<string, { signature: string; url: string }>;
}
export function signedFiles(): string[];
export function assetUrl(repo: string, version: string, name: string): string;
export function parsePublicKey(base64: string): PublicKey;
export function checkSignature(
  signature: string,
  data: Buffer,
  publicKey: PublicKey,
  version: string,
  name: string,
): string[];
export function buildManifest(input: {
  version: string;
  repo: string;
  files: ReadonlyMap<string, Buffer>;
  signatures: ReadonlyMap<string, string>;
  publicKey: PublicKey;
  date: string;
}): { manifest: Manifest; errors: string[] };
export function checkManifest(
  manifest: unknown,
  context: {
    version: string;
    repo: string;
    files: ReadonlyMap<string, Buffer>;
    publicKey: PublicKey;
  },
): string[];
export function now(): string;
export function configuredPublicKey(root?: string): string;
