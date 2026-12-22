#!/usr/bin/env node
/**
 * R3 : notes de version, depuis le modèle `.github/release-notes.md`.
 *
 *   node scripts/release-notes.mjs <version> > notes.md
 *
 * Remplace {{VERSION}} ; échec s'il reste un marqueur {{…}} (modèle à corriger).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function renderNotes(template, version) {
  const text = template.replaceAll("{{VERSION}}", version);
  const left = /\{\{[^}]*\}\}/u.exec(text);
  if (left) throw new Error(`marqueur non remplacé dans les notes : ${left[0]}`);
  return text;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const version = process.argv[2];
  if (!version) {
    console.error("usage : node scripts/release-notes.mjs <version>");
    process.exit(2);
  }
  const template = readFileSync(join(process.cwd(), ".github", "release-notes.md"), "utf8");
  process.stdout.write(renderNotes(template, version));
}
