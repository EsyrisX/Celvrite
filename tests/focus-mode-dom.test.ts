// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FOCUS_CLASS,
  createFocusMode,
  escapeAction,
  installEscapeHandler,
} from "../src/ui/focus-mode";
import { isDialogOpen, openDialog } from "../src/ui/dialog";

const escape = (target: EventTarget, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
};

describe("4.13 : mode concentration", () => {
  it("entre, sort, bascule ; la classe porte l'état ; rien d'autre n'est touché", () => {
    const root = document.createElement("div");
    root.innerHTML = '<div class="ml-toolbar"></div><main class="ml-editor">texte</main>';
    const changes: boolean[] = [];
    const focus = createFocusMode(root, (on) => changes.push(on));
    const before = root.innerHTML;
    focus.enter();
    expect(root.classList.contains(FOCUS_CLASS)).toBe(true);
    expect(root.innerHTML).toBe(before); // barres masquées par CSS, pas retirées
    focus.enter(); // déjà actif : pas de second appel
    focus.toggle();
    expect(focus.active).toBe(false);
    focus.toggle();
    focus.exit();
    expect(changes).toEqual([true, false, true, false]);
  });

  it("Échap : dialogue d'abord, puis recherche, puis mode concentration", () => {
    expect(escapeAction({ dialogOpen: true, findOpen: true, focusActive: true })).toBe("none");
    expect(escapeAction({ dialogOpen: false, findOpen: true, focusActive: true })).toBe(
      "closeFind",
    );
    expect(escapeAction({ dialogOpen: false, findOpen: false, focusActive: true })).toBe(
      "exitFocus",
    );
    expect(escapeAction({ dialogOpen: false, findOpen: false, focusActive: false })).toBe("none");
  });
});

describe("4.13 : priorité d'Échap, de bout en bout (vrai dialogue)", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  let dispose = (): void => undefined;
  afterEach(() => {
    dispose();
  });

  const setup = () => {
    const root = document.createElement("div");
    document.body.append(root);
    const focus = createFocusMode(root);
    const find = { isOpen: false, close: vi.fn(() => (find.isOpen = false)) };
    const focusEditor = vi.fn();
    // Comme dans main.ts : sur la fenêtre, en phase de propagation.
    dispose = installEscapeHandler(window, { dialogOpen: isDialogOpen, find, focus, focusEditor });
    return { focus, find, focusEditor };
  };

  it("un dialogue ouvert se ferme seul ; ensuite la recherche ; ensuite le mode concentration", async () => {
    const { focus, find, focusEditor } = setup();
    focus.enter();
    find.isOpen = true;
    const result = openDialog({
      title: "Paramètres",
      fields: [{ name: "x", label: "X" }],
      validate: () => ({ ok: true, value: 1 }),
    });
    const input = document.querySelector("input");
    if (!input) throw new Error("champ absent");

    escape(input); // 1 : le dialogue
    await expect(result).resolves.toBeNull();
    expect(isDialogOpen()).toBe(false);
    expect(find.isOpen).toBe(true);
    expect(focus.active).toBe(true);

    escape(document.body); // 2 : la recherche
    expect(find.close).toHaveBeenCalledTimes(1);
    expect(focus.active).toBe(true);

    escape(document.body); // 3 : le mode concentration
    expect(focus.active).toBe(false);
    expect(focusEditor).toHaveBeenCalledTimes(2);

    escape(document.body); // 4 : plus rien à fermer
    expect(focusEditor).toHaveBeenCalledTimes(2);
  });

  it("Échap déjà traité par l'éditeur, ou avec un modificateur : ignoré", () => {
    const { focus } = setup();
    focus.enter();
    const target = document.createElement("div");
    document.body.append(target);
    target.addEventListener("keydown", (e) => {
      e.preventDefault();
    });
    escape(target);
    expect(focus.active).toBe(true);
    escape(document.body, { shiftKey: true });
    expect(focus.active).toBe(true);
  });
});

describe("4.13 : raccourcis et titre en mode concentration", () => {
  const main = readFileSync(join(import.meta.dirname, "..", "src", "main.ts"), "utf8");

  it("l'écouteur global des raccourcis ne dépend pas du mode concentration", () => {
    const start = main.indexOf('window.addEventListener(\n    "keydown"');
    const listener = main.slice(start, main.indexOf("{ capture: true }", start));
    expect(start).toBeGreaterThan(0);
    expect(listener).not.toMatch(/focusMode|is-focus/);
  });

  it("le titre de la fenêtre (indicateur ●) n'est pas masqué : seules les barres le sont", () => {
    const css = readFileSync(join(import.meta.dirname, "..", "src", "styles", "main.css"), "utf8");
    const rules = css.slice(css.indexOf("Mode concentration (4.13)"));
    const hidden = [...rules.matchAll(/#app\.is-focus (\.[a-z-]+)/g)].map((m) => m[1]);
    expect(hidden.sort()).toEqual([".ml-statusbar", ".ml-tabs", ".ml-toolbar"]);
  });
});
