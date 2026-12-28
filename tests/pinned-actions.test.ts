// N2 (0.4.2) : toute action des workflows est épinglée par l'empreinte complète
// d'un commit (scripts/check-pinned-actions.mjs, lancé par `pnpm check`).
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkWorkflows, unpinnedActions } from "../scripts/check-pinned-actions.mjs";

const root = join(__dirname, "..");
const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const temps: string[] = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("N2 (0.4.2) : actions épinglées", () => {
  it("les workflows du dépôt passent le contrôle", () => {
    expect(checkWorkflows(root)).toEqual([]);
  });

  it("refuse une étiquette, une branche, une empreinte courte, sans commentaire", () => {
    const text = [
      "steps:",
      "  - uses: actions/checkout@v7",
      "  - uses: actions/setup-node@main",
      `  - uses: actions/cache@${SHA.slice(0, 7)} # v6.1.0`,
      `  - uses: actions/upload-artifact@${SHA}`,
      `  - name: x`,
      `    uses: "pnpm/action-setup@v6"`,
      `  - uses: docker://alpine:3`,
    ].join("\n");
    expect(unpinnedActions(text)).toEqual([
      { line: 2, ref: "actions/checkout@v7", reason: "sha" },
      { line: 3, ref: "actions/setup-node@main", reason: "sha" },
      { line: 4, ref: `actions/cache@${SHA.slice(0, 7)}`, reason: "sha" },
      { line: 5, ref: `actions/upload-artifact@${SHA}`, reason: "comment" },
      { line: 7, ref: "pnpm/action-setup@v6", reason: "sha" },
      { line: 8, ref: "docker://alpine:3", reason: "sha" },
    ]);
  });

  it("accepte une empreinte complète avec sa version, et une action locale", () => {
    const text = [
      `  - uses: actions/checkout@${SHA} # v7.0.1`,
      `      uses: owner/repo/sub/path@${SHA} # v1`,
      "  - uses: ./.github/actions/local",
    ].join("\n");
    expect(unpinnedActions(text)).toEqual([]);
  });

  it("faute introduite dans une copie de ci.yml : signalée avec le fichier et la ligne", () => {
    const copy = mkdtempSync(join(tmpdir(), "celvrite-actions-"));
    temps.push(copy);
    cpSync(join(root, ".github/workflows"), join(copy, ".github/workflows"), { recursive: true });
    const ci = join(copy, ".github/workflows/ci.yml");
    const text = readFileSync(ci, "utf8");
    const pinned = `actions/checkout@${SHA} # v7.0.1`;
    expect(text).toContain(pinned);
    writeFileSync(ci, text.replace(pinned, "actions/checkout@v7"));
    const line = text.slice(0, text.indexOf(pinned)).split("\n").length;
    expect(checkWorkflows(copy)).toEqual([
      { file: ".github/workflows/ci.yml", line, ref: "actions/checkout@v7", reason: "sha" },
    ]);
  });
});
