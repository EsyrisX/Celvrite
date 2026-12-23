// Types de scripts/check-tag-identity.mjs (utilisés par les tests).
export const TAGGER_NAME: string;
export const TAGGER_EMAIL: string;
export interface TagInfo {
  /** Type de l'objet visé par l'étiquette : « tag » (annotée) ou « commit » (simple). */
  type: string | undefined;
  name: string | undefined;
  email: string | undefined;
}
export function recreateCommands(tag?: string): string[];
export function checkTagIdentity(info: TagInfo, tag?: string): string | null;
