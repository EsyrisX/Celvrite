// @vitest-environment jsdom
/**
 * 3.5 et 3.6 : dialogues d'insertion (accessibilité clavier, validation, choix
 * d'une image par le dialogue natif simulé).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { isDialogOpen, openDialog } from "../src/ui/dialog";
import { createInsertDialogs, type InsertDialogsDeps } from "../src/ui/insert-dialogs";
import type { ChosenImage } from "../src/ipc";

const dialog = (): HTMLElement => {
  const el = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!el) throw new Error("aucun dialogue");
  return el;
};
const input = (name: string): HTMLInputElement => {
  const el = dialog().querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (!el) throw new Error(`champ ${name} introuvable`);
  return el;
};
const press = (k: string, init: KeyboardEventInit = {}) => {
  const target = document.activeElement ?? dialog();
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }),
  );
};
const type = (name: string, value: string) => {
  input(name).value = value;
};
const message = () => dialog().querySelector(".ml-dialog__message");
const button = (label: string): HTMLButtonElement => {
  const b = [...dialog().querySelectorAll("button")].find((x) => x.textContent === label);
  if (!b) throw new Error(`bouton ${label} introuvable`);
  return b;
};

function deps(chooseImage: () => Promise<ChosenImage | null> = () => Promise.resolve(null)) {
  const restoreFocus = vi.fn();
  const d: InsertDialogsDeps = { chooseImage, restoreFocus };
  return { dialogs: createInsertDialogs(d), restoreFocus };
}

afterEach(() => {
  // Ferme un dialogue resté ouvert par un test en échec.
  if (isDialogOpen()) press("Escape");
});

describe("dialogue : accessibilité", () => {
  it("rôle, titre relié, focus initial sur le premier champ", () => {
    const { dialogs } = deps();
    void dialogs.link();
    const d = dialog();
    expect(d.getAttribute("aria-modal")).toBe("true");
    const title = document.getElementById(d.getAttribute("aria-labelledby") ?? "");
    expect(title?.textContent).toBe("Insérer un lien");
    expect(document.activeElement).toBe(input("href"));
    // Chaque champ a une étiquette reliée et une aide (aria-describedby).
    for (const el of d.querySelectorAll("input")) {
      expect(d.querySelector(`label[for="${el.id}"]`)).not.toBeNull();
      expect(el.getAttribute("aria-describedby")).toBeTruthy();
    }
    press("Escape");
  });

  it("Échap annule : rien n'est renvoyé, le focus revient à l'éditeur", async () => {
    const { dialogs, restoreFocus } = deps();
    const result = dialogs.link();
    type("href", "https://ex.org");
    press("Escape");
    await expect(result).resolves.toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(restoreFocus).toHaveBeenCalledTimes(1);
  });

  it("Entrée valide ; le focus revient à l'éditeur", async () => {
    const { dialogs, restoreFocus } = deps();
    const result = dialogs.link();
    type("href", " https://ex.org/a b ");
    type("text", "Exemple");
    press("Enter");
    await expect(result).resolves.toEqual({
      id: "link",
      href: "https://ex.org/a%20b",
      text: "Exemple",
    });
    expect(restoreFocus).toHaveBeenCalledTimes(1);
  });

  it("Tab reste dans le dialogue (dernier élément -> premier, et inversement)", () => {
    const { dialogs } = deps();
    void dialogs.link();
    button("Insérer").focus();
    press("Tab");
    expect(document.activeElement).toBe(input("href"));
    press("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(button("Insérer"));
    press("Escape");
  });

  it("un seul dialogue à la fois", async () => {
    const { dialogs } = deps();
    void dialogs.link();
    await expect(dialogs.table()).resolves.toBeNull();
    expect(document.querySelectorAll('[role="dialog"]').length).toBe(1);
    press("Escape");
  });

  it("le bouton Annuler ferme sans rien renvoyer", async () => {
    const result = openDialog({
      title: "x",
      fields: [{ name: "a", label: "A" }],
      validate: () => ({ ok: true, value: 1 }),
    });
    button("Annuler").click();
    await expect(result).resolves.toBeNull();
  });
});

describe("dialogue de lien : sécurité des URL", () => {
  it.each(["javascript:alert(1)", " JaVaScRiPt:alert(1)", "vbscript:x", "data:text/html,x"])(
    "%j est refusé avec un message clair, le dialogue reste ouvert",
    (url) => {
      const { dialogs } = deps();
      void dialogs.link();
      type("href", url);
      press("Enter");
      expect(isDialogOpen()).toBe(true);
      expect(message()?.getAttribute("role")).toBe("alert");
      expect(message()?.textContent).toContain("javascript:");
      expect(input("href").getAttribute("aria-invalid")).toBe("true");
      expect(document.activeElement).toBe(input("href"));
      press("Escape");
    },
  );

  it("adresse vide refusée", () => {
    const { dialogs } = deps();
    void dialogs.link();
    press("Enter");
    expect(message()?.textContent).toBe("Indiquez une adresse.");
    press("Escape");
  });
});

describe("dialogue d'image", () => {
  it("« Choisir un fichier… » remplit le chemin relatif renvoyé par Rust", async () => {
    const { dialogs } = deps(() =>
      Promise.resolve({ markdownPath: "images/a%20b.png", absolute: false }),
    );
    const result = dialogs.image();
    button("Choisir un fichier…").click();
    await vi.waitFor(() => {
      expect(input("src").value).toBe("images/a%20b.png");
    });
    type("alt", "Photo");
    press("Enter");
    await expect(result).resolves.toEqual({ id: "image", src: "images/a%20b.png", alt: "Photo" });
  });

  it("autre lecteur : URI file:/// acceptée avec un message d'information", async () => {
    const uri = "file:///D:/Photos/a.png";
    const { dialogs } = deps(() => Promise.resolve({ markdownPath: uri, absolute: true }));
    const result = dialogs.image();
    button("Choisir un fichier…").click();
    await vi.waitFor(() => {
      expect(message()?.textContent).toContain("autre lecteur");
    });
    expect(message()?.getAttribute("role")).toBeNull(); // information, pas une erreur
    press("Enter");
    await expect(result).resolves.toEqual({ id: "image", src: uri, alt: "" });
  });

  it("une URI file: saisie à la main est refusée", () => {
    const { dialogs } = deps();
    void dialogs.image();
    type("src", "file:///C:/Windows/x.png");
    press("Enter");
    expect(isDialogOpen()).toBe(true);
    expect(message()?.getAttribute("role")).toBe("alert");
    press("Escape");
  });

  it("document jamais enregistré : message invitant à enregistrer, rien inséré", async () => {
    // Tauri rejette avec l'objet AppError sérialisé, pas avec une Error.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    const { dialogs } = deps(() => Promise.reject({ kind: "documentNotSaved", path: "" }));
    void dialogs.image();
    button("Choisir un fichier…").click();
    await vi.waitFor(() => {
      expect(message()?.textContent).toContain("Enregistrez d'abord le document");
    });
    expect(input("src").value).toBe("");
    press("Escape");
  });

  it("dialogue natif annulé : rien ne change, pas d'erreur", async () => {
    const choose = vi.fn(() => Promise.resolve(null));
    const { dialogs } = deps(choose);
    void dialogs.image();
    button("Choisir un fichier…").click();
    await vi.waitFor(() => {
      expect(choose).toHaveBeenCalled();
    });
    expect(input("src").value).toBe("");
    expect(message()?.getAttribute("role")).toBeNull();
    press("Escape");
  });
});

describe("dialogues de bloc de code et de tableau", () => {
  it("langage : liste proposée, saisie libre validée", async () => {
    const { dialogs } = deps();
    let result = dialogs.codeBlock();
    const list = document.getElementById(input("language").getAttribute("list") ?? "");
    expect(list?.querySelectorAll("option").length).toBeGreaterThan(10);
    type("language", "py`");
    press("Enter");
    expect(message()?.textContent).toContain("Nom de langage invalide");
    type("language", "c++");
    press("Enter");
    await expect(result).resolves.toEqual({ id: "codeBlock", language: "c++" });
    result = dialogs.codeBlock();
    press("Enter");
    await expect(result).resolves.toEqual({ id: "codeBlock", language: "" });
  });

  it("tableau : valeurs par défaut, bornes", async () => {
    const { dialogs } = deps();
    const result = dialogs.table();
    expect(input("rows").value).toBe("2");
    expect(input("columns").value).toBe("3");
    type("columns", "21");
    press("Enter");
    expect(message()?.textContent).toBe("Nombre de colonnes : un entier de 1 à 20.");
    expect(document.activeElement).toBe(input("columns"));
    type("columns", "20");
    type("rows", "50");
    press("Enter");
    await expect(result).resolves.toEqual({ id: "table", rows: 50, columns: 20 });
  });
});

describe("4.1 : formes encodées refusées dans le dialogue", () => {
  it.each(["javascript&colon;alert(1)", "&#106;avascript:alert(1)", "javascript\\:alert(1)"])(
    "%j",
    (url) => {
      const { dialogs } = deps();
      void dialogs.link();
      type("href", url);
      press("Enter");
      expect(isDialogOpen()).toBe(true);
      expect(message()?.getAttribute("role")).toBe("alert");
      press("Escape");
    },
  );
});
