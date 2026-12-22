#!/usr/bin/env node
/**
 * P1 : composition du paquet initial, module par module (après `vite build`).
 *
 *   pnpm build && node scripts/measure-bundle.mjs [--top N] [--json]
 *
 * Pour chaque module du paquet initial (point d'entrée et ses imports statiques) :
 * taille minifiée (code du module minifié seul par le minificateur de Vite, rolldown)
 * et taille gzip (niveau 9) de ce code minifié. Regroupé par paquet npm
 * (`node_modules/<paquet>`) ou par fichier de `src/`. Les sommes par module sont un
 * peu différentes de la taille réelle du fichier (le minificateur travaille sur le
 * fichier entier) : la dernière ligne donne la taille réelle, non compressée et gzip.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

// rolldown (le compilateur de Vite) n'est pas une dépendance directe : on le résout
// depuis Vite, pour utiliser le même minificateur que la construction.
const fromVite = createRequire(createRequire(import.meta.url).resolve("vite"));
const { minifySync } = await import(pathToFileURL(fromVite.resolve("rolldown/utils")).href);

const args = process.argv.slice(2);
const top = Number(args[args.indexOf("--top") + 1]) || 30;
const asJson = args.includes("--json");

const report = JSON.parse(readFileSync(join("build-report", "bundle-modules.json"), "utf8"));
const byFile = new Map(report.map((chunk) => [chunk.fileName, chunk]));
const initial = new Set();
const visit = (file) => {
  if (initial.has(file)) return;
  initial.add(file);
  for (const dep of byFile.get(file)?.imports ?? []) visit(dep);
};
for (const chunk of report) if (chunk.isEntry) visit(chunk.fileName);

/** Nom de groupe d'un module : paquet npm, ou chemin dans le dépôt. */
function group(id) {
  const clean = id.replace(/\?.*$/u, "").replace(/^\0/u, "");
  const nm =
    /node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?((?:@[^\\/]+[\\/])?[^\\/]+)/u.exec(
      clean,
    );
  if (nm) return nm[1].replaceAll("\\", "/");
  const src = /[\\/]((?:src|assets)[\\/].*)$/u.exec(clean);
  return src ? src[1].replaceAll("\\", "/") : clean;
}

const groups = new Map();
let fileTotal = 0;
let fileGzip = 0;
for (const file of initial) {
  const chunk = byFile.get(file);
  if (!chunk) continue;
  const code = readFileSync(join("dist", file), "utf8");
  fileTotal += Buffer.byteLength(code);
  fileGzip += gzipSync(code, { level: 9 }).length;
  for (const [id, source] of Object.entries(chunk.moduleCode ?? {})) {
    if (!source) continue;
    let min = source;
    try {
      min = minifySync("module.js", source).code;
    } catch {
      // Code de module qui ne se minifie pas seul : taille du code rendu.
    }
    const g = group(id);
    const entry = groups.get(g) ?? { name: g, size: 0, gzip: 0, modules: 0 };
    entry.size += Buffer.byteLength(min);
    entry.gzip += gzipSync(min, { level: 9 }).length;
    entry.modules += 1;
    groups.set(g, entry);
  }
}

const rows = [...groups.values()].sort((a, b) => b.size - a.size);
const kb = (n) => (n / 1024).toFixed(1);
if (asJson) {
  console.log(JSON.stringify({ fileTotal, fileGzip, groups: rows }, null, 2));
} else {
  console.log("| Module ou paquet | Modules | Ko (minifié) | Ko (gzip) |");
  console.log("| --- | ---: | ---: | ---: |");
  for (const r of rows.slice(0, top)) {
    console.log(`| ${r.name} | ${String(r.modules)} | ${kb(r.size)} | ${kb(r.gzip)} |`);
  }
  const rest = rows.slice(top);
  if (rest.length > 0) {
    const sum = (k) => rest.reduce((s, r) => s + r[k], 0);
    console.log(
      `| (${String(rest.length)} autres) | ${String(sum("modules"))} | ${kb(sum("size"))} | ${kb(sum("gzip"))} |`,
    );
  }
  console.log(
    `| **Fichier réel (paquet initial)** | | **${kb(fileTotal)}** | **${kb(fileGzip)}** |`,
  );
}
