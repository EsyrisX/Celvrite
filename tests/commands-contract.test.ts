/**
 * 3.1 : contrat commun des commandes d'édition (faux éditeurs, sans DOM).
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  EMPTY_ACTIVE_STATE,
  isCommandActive,
  type ActiveState,
  type EditCommand,
} from "../src/editor/types";
import { DocumentSession } from "../src/state/session";
import { FakeAdapter } from "./helpers/fake-adapter";

const state = (partial: Partial<ActiveState>): ActiveState => ({
  ...EMPTY_ACTIVE_STATE,
  ...partial,
});

describe("isCommandActive", () => {
  it("titres : seul le niveau courant est actif", () => {
    const s = state({ headingLevel: 2 });
    expect(isCommandActive(s, { id: "heading", level: 2 })).toBe(true);
    expect(isCommandActive(s, { id: "heading", level: 1 })).toBe(false);
    expect(isCommandActive(s, { id: "paragraph" })).toBe(false);
  });

  it("paragraphe : actif hors titre et hors bloc de code", () => {
    expect(isCommandActive(state({}), { id: "paragraph" })).toBe(true);
    expect(isCommandActive(state({ active: new Set(["codeBlock"]) }), { id: "paragraph" })).toBe(
      false,
    );
  });

  it("mises en forme et conteneurs : lus dans l'ensemble `active`", () => {
    const s = state({ active: new Set(["bold", "taskList", "codeBlock"]) });
    expect(isCommandActive(s, { id: "bold" })).toBe(true);
    expect(isCommandActive(s, { id: "italic" })).toBe(false);
    expect(isCommandActive(s, { id: "taskList" })).toBe(true);
    expect(isCommandActive(s, { id: "codeBlock", language: "" })).toBe(true);
  });

  it("les commandes d'action ne sont jamais « actives »", () => {
    const s = state({ active: new Set(["bold"]), canUndo: true });
    const actions: EditCommand[] = [
      { id: "undo" },
      { id: "redo" },
      { id: "horizontalRule" },
      { id: "table", rows: 2, columns: 2 },
      { id: "mermaid" },
    ];
    for (const command of actions) expect(isCommandActive(s, command)).toBe(false);
  });
});

describe("DocumentSession comme cible des commandes", () => {
  let raw: FakeAdapter;
  let rich: FakeAdapter;
  let session: DocumentSession;

  beforeEach(() => {
    raw = new FakeAdapter("raw");
    rich = new FakeAdapter("rich");
    rich.commands = new Set(["bold", "italic"]);
    session = new DocumentSession(raw, () => Promise.resolve(rich));
  });

  it("exécute dans l'éditeur actif, et suit les bascules", async () => {
    expect(session.execute({ id: "bold" })).toBe(true);
    expect(raw.executed).toEqual([{ id: "bold" }]);
    await session.setMode("rich");
    expect(session.execute({ id: "italic" })).toBe(true);
    expect(rich.executed).toEqual([{ id: "italic" }]);
    expect(raw.executed).toHaveLength(1);
  });

  it("une commande non implémentée par l'éditeur actif n'est ni exposée ni exécutée", async () => {
    expect(session.supports("italic")).toBe(false);
    expect(session.execute({ id: "italic" })).toBe(false);
    expect(session.supports("heading")).toBe(true);
    await session.setMode("rich");
    expect(session.supports("heading")).toBe(false);
    expect(session.execute({ id: "heading", level: 1 })).toBe(false);
    expect(rich.executed).toEqual([]);
  });

  it("l'état actif vient de l'éditeur actif", async () => {
    raw.activeState = state({ headingLevel: 3 });
    rich.activeState = state({ active: new Set(["bold"]) });
    expect(session.getActiveState().headingLevel).toBe(3);
    await session.setMode("rich");
    expect(session.getActiveState().active.has("bold")).toBe(true);
  });

  it("relaie les changements de sélection de l'éditeur actif seulement", async () => {
    let count = 0;
    const off = session.onSelectionChange(() => (count += 1));
    raw.moveCursor();
    expect(count).toBe(1);
    await session.setMode("rich"); // la bascule elle-même notifie (nouvel éditeur actif)
    expect(count).toBe(2);
    raw.moveCursor(); // éditeur masqué : ignoré
    expect(count).toBe(2);
    rich.moveCursor();
    expect(count).toBe(3);
    session.load("nouveau"); // un chargement notifie une fois
    expect(count).toBe(4);
    off();
    rich.moveCursor();
    expect(count).toBe(4);
  });
});
