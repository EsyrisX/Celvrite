// @vitest-environment jsdom
// UF2 (0.5.1, U1) : question des mises à jour au premier lancement.
import { afterEach, describe, expect, it } from "vitest";
import { askUpdateChoice } from "../src/ui/update-consent";
import { isDialogOpen } from "../src/ui/dialog";
import { t } from "../src/i18n";

const choiceField = (): HTMLSelectElement => {
  const el = document.querySelector('[name="updates"]');
  if (!(el instanceof HTMLSelectElement)) throw new Error("champ introuvable");
  return el;
};

function buttonNamed(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  if (!found) throw new Error(`bouton « ${label} » introuvable`);
  return found;
}

function choose(value: string): void {
  choiceField().value = value;
  choiceField().dispatchEvent(new Event("change", { bubbles: true }));
}

afterEach(() => {
  document.body.innerHTML = "";
});

const answers = ["auto", "notify", "never"] as const;

describe("UF2 : question des mises à jour", () => {
  it("texte validé avant les choix, aucun choix présélectionné, trois réponses", async () => {
    const result = askUpdateChoice();
    const dialog = document.querySelector('[role="dialog"]');
    const intro = document.getElementById(dialog?.getAttribute("aria-describedby") ?? "");
    expect(intro?.textContent).toBe(t.updates.explanation);
    expect(document.querySelector("h2")?.textContent).toBe(t.updates.questionTitle);
    expect(choiceField().value).toBe("");
    expect([...choiceField().options].map((o) => o.value)).toEqual(["", ...answers]);
    // U5 et décision 5 : la question dit que les paquets du système et le MSI préviennent.
    expect(document.body.textContent).toContain(t.updates.notifyOnlyNote);
    buttonNamed(t.updates.later).click();
    expect(await result).toBeNull();
  });

  it.each(answers)("réponse « %s » : rendue telle quelle", async (answer) => {
    const result = askUpdateChoice();
    choose(answer);
    buttonNamed(t.updates.choose).click();
    expect(await result).toBe(answer);
    expect(isDialogOpen()).toBe(false);
  });

  it("valider sans choisir : refusé avec un message, le dialogue reste ouvert", async () => {
    const result = askUpdateChoice();
    buttonNamed(t.updates.choose).click();
    expect(isDialogOpen()).toBe(true);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(t.updates.chooseRequired);
    choose("notify");
    buttonNamed(t.updates.choose).click();
    expect(await result).toBe("notify");
  });

  it("Échap ou clic à côté : pas de réponse (rien n'est enregistré, question au prochain lancement)", async () => {
    const first = askUpdateChoice();
    choose("auto"); // choisi mais pas validé : ne compte pas
    choiceField().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    expect(await first).toBeNull();
    const second = askUpdateChoice();
    const backdrop = document.querySelector(".ml-dialog-backdrop");
    backdrop?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    expect(await second).toBeNull();
  });
});
