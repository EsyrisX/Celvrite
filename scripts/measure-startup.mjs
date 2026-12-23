#!/usr/bin/env node
/**
 * P1 : temps de démarrage et mémoire au repos de l'application compilée (Linux).
 *
 *   node scripts/measure-startup.mjs <binaire> [--runs 10] [--file doc.md]
 *
 * Prérequis : un serveur X (Xvfb suffit : DISPLAY=:99), `xdotool`, un bus D-Bus de
 * session (`dbus-run-session -- node ...`). Chaque lancement utilise le même dossier
 * personnel vide (HOME temporaire) : réglages par défaut, aucune récupération.
 *
 * - « Fenêtre utilisable » : du lancement du processus jusqu'à ce que sa fenêtre soit
 *   visible. Celvrite crée sa fenêtre masquée et ne l'affiche qu'après le premier rendu
 *   de l'interface (barres, onglet, éditeur prêts à recevoir la frappe) : c'est le
 *   moment où l'on peut taper. Sondage toutes les 5 ms.
 * - « Mémoire au repos » : 5 s après l'affichage, somme des PSS (`smaps_rollup`) du
 *   processus et de ses descendants (processus WebKit compris), en Mo.
 * - Un premier lancement d'échauffement est écarté (caches du système) ; médiane, min
 *   et max des suivants.
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const binary = args[0];
if (!binary) {
  console.error("usage : node scripts/measure-startup.mjs <binaire> [--runs N] [--file doc.md]");
  process.exit(2);
}
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const runs = Number(option("--runs", "10"));
const file = option("--file", null);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Number(process.hrtime.bigint() / 1000n) / 1000; // ms

function visibleWindow(pid) {
  try {
    return execFileSync("xdotool", ["search", "--onlyvisible", "--pid", String(pid)], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/** Processus et tous ses descendants. */
function tree(pid) {
  const children = new Map();
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/u.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      const list = children.get(ppid) ?? [];
      list.push(Number(entry));
      children.set(ppid, list);
    } catch {
      // processus terminé entre-temps
    }
  }
  const out = [pid];
  // Parcours en largeur : l'itérateur voit les éléments ajoutés pendant la boucle.
  for (const p of out) out.push(...(children.get(p) ?? []));
  return out;
}

function pssMb(pid) {
  let kb = 0;
  for (const p of tree(pid)) {
    try {
      const m = /^Pss:\s+(\d+) kB/mu.exec(readFileSync(`/proc/${p}/smaps_rollup`, "utf8"));
      if (m) kb += Number(m[1]);
    } catch {
      // processus terminé
    }
  }
  return kb / 1024;
}

async function once(home) {
  const start = now();
  const child = spawn(binary, file ? [file] : [], {
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: "", XDG_DATA_HOME: "", XDG_CACHE_HOME: "" },
    stdio: "ignore",
  });
  let shown = null;
  while (now() - start < 20_000) {
    if (visibleWindow(child.pid)) {
      shown = now() - start;
      break;
    }
    await sleep(5);
  }
  await sleep(5000);
  const memory = pssMb(child.pid);
  for (const p of tree(child.pid).reverse()) {
    try {
      process.kill(p, "SIGKILL");
    } catch {
      // déjà terminé
    }
  }
  await sleep(500);
  return { shown, memory };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const home = mkdtempSync(join(tmpdir(), "celvrite-measure-"));
try {
  await once(home); // échauffement
  const results = [];
  for (let i = 0; i < runs; i++) results.push(await once(home));
  const shown = results.map((r) => r.shown).filter((v) => v !== null);
  const memory = results.map((r) => r.memory);
  const fmt = (xs, d = 0) =>
    `médiane ${median(xs).toFixed(d)} (min ${Math.min(...xs).toFixed(d)}, max ${Math.max(...xs).toFixed(d)})`;
  console.log(
    `Lancements mesurés : ${String(results.length)} (${String(shown.length)} fenêtres vues)`,
  );
  console.log(`Fenêtre utilisable (ms) : ${fmt(shown)}`);
  console.log(`Mémoire au repos, PSS (Mo) : ${fmt(memory, 1)}`);
} finally {
  rmSync(home, { recursive: true, force: true });
}
