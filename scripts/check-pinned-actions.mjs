#!/usr/bin/env node
/**
 * N2 (0.4.2) : sécurité de la CI. Toute action utilisée par un workflow
 * (`.github/workflows/*.yml`) doit être épinglée par l'empreinte complète d'un commit
 * (40 caractères hexadécimaux), avec sa version en commentaire :
 *
 *   uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
 *
 * Une étiquette (`@v7`) ou une branche peut être déplacée par le dépôt de l'action ;
 * une empreinte, non. Seules exceptions : une action locale (`./chemin`), qui vient du
 * dépôt lui-même. Lancé par `pnpm check` :
 *
 *   node scripts/check-pinned-actions.mjs     échec (code 1) si une action n'est pas épinglée
 *
 * Mettre à jour une action : voir ARCHITECTURE.md (« Mettre à jour une action »).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const WORKFLOWS = ".github/workflows";
const USES = /^\s*(?:-\s+)?uses:\s*(["']?)([^\s"'#]+)\1\s*(#.*)?$/u;
const PINNED = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/u;
const VERSION_COMMENT = /^#\s*v\d/u;

/** Lignes `uses:` d'un workflow qui ne sont pas épinglées (numéros de ligne à partir de 1). */
export function unpinnedActions(text) {
  const found = [];
  text.split(/\r?\n/u).forEach((line, index) => {
    const match = USES.exec(line);
    if (match === null) return;
    const ref = match[2] ?? "";
    const comment = (match[3] ?? "").trim();
    if (ref.startsWith("./")) return;
    if (!PINNED.test(ref)) {
      found.push({ line: index + 1, ref, reason: "sha" });
    } else if (!VERSION_COMMENT.test(comment)) {
      found.push({ line: index + 1, ref, reason: "comment" });
    }
  });
  return found;
}

/** Actions non épinglées de tous les workflows sous `root`. */
export function checkWorkflows(root) {
  const dir = join(root, WORKFLOWS);
  return readdirSync(dir)
    .filter((name) => /\.ya?ml$/u.test(name))
    .sort()
    .flatMap((name) =>
      unpinnedActions(readFileSync(join(dir, name), "utf8")).map((f) => ({
        file: `${WORKFLOWS}/${name}`,
        ...f,
      })),
    );
}

// Lancé en ligne de commande ? Comparaison portable (F1 de la 0.2.0).
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = checkWorkflows(process.cwd());
  if (found.length === 0) {
    console.log("OK : actions des workflows épinglées par empreinte de commit.");
  } else {
    for (const f of found) {
      const why =
        f.reason === "sha"
          ? "doit être épinglée par l'empreinte complète d'un commit (40 caractères)"
          : "épinglée, mais sans sa version en commentaire (# vX.Y.Z)";
      console.log(`::error file=${f.file},line=${f.line}::${f.file}:${f.line} : ${f.ref} ${why}.`);
    }
    process.exit(1);
  }
}
