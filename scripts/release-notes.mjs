#!/usr/bin/env node
/**
 * R3, puis S3 (0.1.1) : notes de version, depuis le modèle `.github/release-notes.md`,
 * commun à toutes les versions, et la section « What's new » propre à la version,
 * `.github/whats-new/<version>.md` (en anglais, écrite pour chaque version).
 *
 *   node scripts/release-notes.mjs <version> > notes.md
 *
 * Remplace {{WHATS_NEW}} puis {{VERSION}} ; échec si la section de la version manque
 * (pas de publication sans ses nouveautés) ou s'il reste un marqueur {{…}}.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Chemin de la section « What's new » d'une version, depuis la racine du dépôt. */
export function whatsNewPath(version) {
  return join(".github", "whats-new", `${version}.md`);
}

export function renderNotes(template, version, whatsNew) {
  if (whatsNew.trim() === "") throw new Error(`section « What's new » vide pour ${version}`);
  const text = template
    .replace("{{WHATS_NEW}}", () => whatsNew.trim())
    .replaceAll("{{VERSION}}", version);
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
  const root = process.cwd();
  const section = join(root, whatsNewPath(version));
  if (!existsSync(section)) {
    console.error(`::error::${whatsNewPath(version)} manquant : nouveautés de la version à écrire`);
    process.exit(1);
  }
  const template = readFileSync(join(root, ".github", "release-notes.md"), "utf8");
  process.stdout.write(renderNotes(template, version, readFileSync(section, "utf8")));
}
