// Types de scripts/check-pinned-actions.mjs (utilisés par les tests).
export interface Unpinned {
  line: number;
  ref: string;
  reason: "sha" | "comment";
}
export const WORKFLOWS: string;
export function unpinnedActions(text: string): Unpinned[];
export function checkWorkflows(root: string): (Unpinned & { file: string })[];
