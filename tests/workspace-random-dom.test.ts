// @vitest-environment jsdom
/**
 * 4.3 : séquences aléatoires d'opérations sur des onglets réels (CodeMirror par
 * onglet, Milkdown partagé), comparées après CHAQUE opération à un modèle simple
 * tenu à côté :
 * - le texte attendu de chaque onglet ;
 * - son indicateur « modifié » ;
 * - un onglet jamais édité depuis son dernier enregistrement produit exactement
 *   les octets enregistrés (règle de sécurité n° 3, onglet par onglet).
 *
 * Graines fixes, donc rejouables. En cas d'échec, le test affiche la graine et
 * une séquence minimale (réduite en retirant les opérations inutiles à l'échec).
 * Pour explorer d'autres graines : `RANDOM_SEED=123 pnpm vitest run tests/workspace-random-dom.test.ts`.
 */
import { describe, expect, it } from "vitest";
import { richRoundTrip } from "../src/editor/rich";
import type { UnsavedChoice } from "../src/ipc";
import type { Tab } from "../src/state/workspace";
import { createTabsFixture, loadFile, typeAtEnd } from "./helpers/tabs";

/** Documents de départ : le mode formaté les normaliserait s'il les sérialisait. */
const DOCUMENTS = [
  "Titre\n=====\n\n* un\n* deux\n\nFin du texte\n",
  "Sous-titre\n----------\n\n+ trois\n\nParagraphe final\n",
  "Un paragraphe\n\n***\n\nDernier paragraphe\n",
  "# Simple\n\nTexte\n",
];

type Op =
  | { k: "switch"; i: number }
  | { k: "mode" }
  | { k: "type"; s: string }
  | { k: "undo" }
  | { k: "save"; fail: boolean }
  | { k: "close"; i: number; answer: UnsavedChoice; fail: boolean }
  | { k: "open"; doc: number };

interface ModelTab {
  tab: Tab;
  text: string;
  saved: string;
  mode: "raw" | "rich";
  /** Textes à retrouver par Ctrl+Z (frappes depuis le dernier changement d'onglet ou de mode). */
  undo: string[];
  /** Édité depuis le dernier enregistrement (même si annulé ensuite). */
  edited: boolean;
  docId: number;
}

/** Générateur pseudo-aléatoire rejouable (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generate(seed: number, count: number): Op[] {
  const r = rng(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(r() * items.length)] as T;
  const ops: Op[] = [];
  for (let n = 0; n < count; n++) {
    const x = r();
    if (x < 0.2) ops.push({ k: "switch", i: Math.floor(r() * 4) });
    else if (x < 0.32) ops.push({ k: "mode" });
    else if (x < 0.6) ops.push({ k: "type", s: pick(["a", "bc", "def", "z"]) });
    else if (x < 0.72) ops.push({ k: "undo" });
    else if (x < 0.85) ops.push({ k: "save", fail: r() < 0.3 });
    else if (x < 0.93) {
      ops.push({
        k: "close",
        i: Math.floor(r() * 4),
        answer: pick<UnsavedChoice>(["save", "discard", "cancel"]),
        fail: r() < 0.3,
      });
    } else ops.push({ k: "open", doc: Math.floor(r() * DOCUMENTS.length) });
  }
  return ops;
}

const normalized = new Map<string, Promise<string>>();
/** Ce que le mode formaté écrit pour ce Markdown après une édition. */
function normalize(markdown: string): Promise<string> {
  let result = normalized.get(markdown);
  if (!result) {
    result = richRoundTrip(markdown);
    normalized.set(markdown, result);
  }
  return result;
}

/** Joue la séquence ; renvoie la description du premier écart, ou `null`. */
async function run(ops: readonly Op[]): Promise<{ message: string } | null> {
  const fx = createTabsFixture();
  const ws = fx.workspace;
  let nextDoc = 1;
  const model: ModelTab[] = [];
  const open = async (doc: number, tab: Tab) => {
    const content = DOCUMENTS[doc] ?? "";
    const docId = nextDoc++;
    loadFile(tab, docId, content);
    model.push({ tab, text: content, saved: content, mode: "raw", undo: [], edited: false, docId });
    await ws.activate(tab);
  };
  const find = (tab: Tab): ModelTab => {
    const m = model.find((x) => x.tab === tab);
    if (!m) throw new Error("onglet absent du modèle");
    return m;
  };
  const clearUndo = () => {
    for (const m of model) m.undo = [];
  };

  try {
    await open(0, ws.active);
    await open(1, ws.addTab());
    await open(2, ws.addTab());

    for (const op of ops) {
      const active = find(ws.active);
      switch (op.k) {
        case "switch": {
          const target = ws.tabs[op.i % ws.tabs.length];
          if (target && target !== ws.active) {
            await ws.activate(target);
            clearUndo();
          }
          break;
        }
        case "mode": {
          const target = active.mode === "raw" ? "rich" : "raw";
          expect(await active.tab.modes.switchTo(target)).toBe(true);
          active.mode = target;
          clearUndo();
          break;
        }
        case "type": {
          const before = active.text;
          const typed = `${before.slice(0, -1)}${op.s}\n`;
          typeAtEnd(fx, active.tab, op.s);
          active.text = active.mode === "rich" ? await normalize(typed) : typed;
          active.undo.push(before);
          active.edited = true;
          break;
        }
        case "undo": {
          const previous = active.undo.pop();
          if (previous === undefined) break; // rien à annuler selon le modèle
          expect(active.tab.session.execute({ id: "undo" })).toBe(true);
          active.text = previous;
          active.edited = true; // annuler après un enregistrement est une édition
          break;
        }
        case "save": {
          fx.disk.failures = op.fail ? 1 : 0;
          const ok = await active.tab.files.save();
          fx.disk.failures = 0;
          expect(ok).toBe(!op.fail);
          if (ok) {
            active.saved = active.text;
            active.edited = false;
          }
          break;
        }
        case "close": {
          if (ws.tabs.length < 2) break;
          const target = ws.tabs[op.i % ws.tabs.length];
          if (!target) break;
          const m = find(target);
          const modified = m.text !== m.saved;
          fx.disk.answers = [op.answer];
          fx.disk.failures = op.fail ? 1 : 0;
          const closed = await ws.closeTab(target);
          fx.disk.failures = 0;
          fx.disk.answers = [];
          if (modified) clearUndo(); // l'onglet a été activé pour la question
          const expected =
            !modified || op.answer === "discard" || (op.answer === "save" && !op.fail);
          expect(closed).toBe(expected);
          if (modified && op.answer === "save" && !op.fail) {
            m.saved = m.text;
            m.edited = false;
          }
          if (closed) {
            model.splice(model.indexOf(m), 1);
            clearUndo();
          }
          break;
        }
        case "open": {
          if (ws.tabs.length >= 5) break;
          await open(op.doc, ws.addTab());
          clearUndo();
          break;
        }
      }

      // --- Vérifications après chaque opération --------------------------------
      expect(ws.tabs.length).toBe(model.length);
      for (const m of model) {
        const label = `onglet ${String(m.docId)}`;
        expect(m.tab.session.getMarkdown(), `${label} : texte`).toBe(m.text);
        expect(m.tab.session.mode, `${label} : mode`).toBe(m.mode);
        expect(m.tab.store.state.modified, `${label} : modifié`).toBe(m.text !== m.saved);
        if (!m.edited) {
          expect(m.tab.session.snapshot().content, `${label} : octets enregistrés`).toBe(m.saved);
        }
        if (fx.disk.files.has(m.docId)) {
          expect(fx.disk.files.get(m.docId), `${label} : disque`).toBe(m.saved);
        }
      }
    }
    return null;
  } catch (err) {
    return { message: err instanceof Error ? err.message : String(err) };
  } finally {
    fx.destroy();
  }
}

/** Réduit une séquence en échec : retire les opérations dont l'échec ne dépend pas. */
async function shrink(ops: Op[]): Promise<Op[]> {
  let current = ops;
  let changed = true;
  while (changed) {
    changed = false;
    // Morceaux de plus en plus petits, puis opération par opération.
    for (
      let size = Math.max(1, Math.floor(current.length / 2));
      size >= 1;
      size = Math.floor(size / 2)
    ) {
      for (let start = current.length - size; start >= 0; start -= size) {
        const candidate = [...current.slice(0, start), ...current.slice(start + size)];
        if ((await run(candidate)) !== null) {
          current = candidate;
          changed = true;
        }
      }
      if (size === 1) break;
    }
  }
  return current;
}

const SEEDS = process.env.RANDOM_SEED ? [Number(process.env.RANDOM_SEED)] : [1, 2, 3, 4];
const OPS_PER_SEED = Number(process.env.RANDOM_OPS ?? 500);

describe("4.3 : séquences aléatoires sur 3 onglets (modèle de référence)", () => {
  it.each(SEEDS)(
    `graine %i : ${String(OPS_PER_SEED)} opérations`,
    async (seed) => {
      const ops = generate(seed, OPS_PER_SEED);
      const failure = await run(ops);
      if (failure) {
        const minimal = await shrink(ops);
        const again = await run(minimal);
        throw new Error(
          `Échec avec la graine ${String(seed)} : ${failure.message}\n` +
            `Séquence minimale (${String(minimal.length)} opérations) : ${JSON.stringify(minimal)}\n` +
            `Erreur sur la séquence minimale : ${again?.message ?? "?"}`,
        );
      }
    },
    600_000,
  );
});
