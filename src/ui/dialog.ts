/**
 * Petit dialogue modal HTML de l'application (3.5), utilisé pour insérer un
 * lien, une image, un bloc de code ou un tableau, et pour les paramètres (4.14 :
 * listes de choix, application en direct par `onChange`). Pas de `window.prompt` : il ne
 * permet ni plusieurs champs, ni message d'erreur, ni texte d'aide.
 *
 * Accessibilité (modèle « dialog » de l'ARIA APG) :
 * - `role="dialog"`, `aria-modal="true"`, titre relié par `aria-labelledby` ;
 * - focus initial sur le premier champ (contenu sélectionné) ;
 * - Entrée valide, Échap annule ; Tab et Maj+Tab restent dans le dialogue ;
 * - un refus de validation s'affiche dans une zone `role="alert"` et remet le
 *   focus sur le champ en cause ; rien n'est inséré ;
 * - à la fermeture, `restoreFocus` rend le focus à l'éditeur.
 *
 * Un seul dialogue à la fois : une seconde ouverture pendant qu'un dialogue est
 * affiché renvoie `null` sans rien afficher.
 */
import { t } from "../i18n";

export interface DialogField {
  readonly name: string;
  readonly label: string;
  readonly value?: string;
  readonly hint?: string;
  readonly type?: "text" | "number" | "select";
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  /** Choix d'une liste (`type: "select"`) : valeur enregistrée et libellé affiché. */
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  /** Suggestions proposées sous le champ (saisie libre toujours possible). */
  readonly suggestions?: readonly string[];
}

/** Accès au formulaire ouvert, pour un bouton supplémentaire (« Choisir un fichier… »). */
export interface DialogForm {
  value(name: string): string;
  setValue(name: string, value: string): void;
  /** Message sous les champs : erreur (`alert`) ou information. Vide : effacé. */
  setMessage(text: string, kind?: "error" | "info"): void;
}

type FieldElement = HTMLInputElement | HTMLSelectElement;

export type DialogResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly message: string; readonly field?: string };

export interface DialogSpec<T> {
  readonly title: string;
  readonly fields: readonly DialogField[];
  /**
   * UF2 (0.5.1) : texte placé entre le titre et les champs (question des mises à
   * jour), relié au dialogue par `aria-describedby`.
   */
  readonly intro?: string;
  /** Texte d'information affiché dès l'ouverture. */
  readonly note?: string;
  /** Contenu affiché après les champs (« À propos de Celvrite », 7.3), sans saisie. */
  readonly content?: HTMLElement;
  readonly extra?: { readonly label: string; run(form: DialogForm): Promise<void> };
  /** Libellés des boutons (par défaut « Insérer » et « Annuler »). */
  readonly okLabel?: string;
  readonly cancelLabel?: string;
  /**
   * Appelé à chaque modification d'un champ (saisie, choix, ou `setValue`) :
   * application en direct des paramètres (4.14). `form` permet d'afficher un
   * message (L3 : langue appliquée au prochain démarrage).
   */
  onChange?(values: Readonly<Record<string, string>>, form: DialogForm): void;
  validate(values: Readonly<Record<string, string>>): DialogResult<T>;
}

export interface DialogOptions {
  /** Élément où placer le dialogue (par défaut `document.body`). */
  readonly parent?: HTMLElement;
  /** Appelé à la fermeture (validation ou annulation) : rend le focus à l'éditeur. */
  readonly restoreFocus?: () => void;
}

let open = false;
let counter = 0;

/** Vrai pendant qu'un dialogue est affiché (les raccourcis globaux l'ignorent alors). */
export function isDialogOpen(): boolean {
  return open;
}

export function openDialog<T>(spec: DialogSpec<T>, options: DialogOptions = {}): Promise<T | null> {
  if (open) return Promise.resolve(null);
  open = true;
  const id = `ml-dialog-${String(++counter)}`;

  const backdrop = document.createElement("div");
  backdrop.className = "ml-dialog-backdrop";

  const form = document.createElement("form");
  form.className = "ml-dialog";
  form.noValidate = true; // validation faite par `spec.validate`, messages en français
  form.setAttribute("role", "dialog");
  form.setAttribute("aria-modal", "true");
  form.setAttribute("aria-labelledby", `${id}-title`);

  const title = document.createElement("h2");
  title.id = `${id}-title`;
  title.className = "ml-dialog__title";
  title.textContent = spec.title;
  form.append(title);
  if (spec.intro !== undefined) {
    const intro = document.createElement("p");
    intro.id = `${id}-intro`;
    intro.className = "ml-dialog__intro";
    intro.textContent = spec.intro;
    form.setAttribute("aria-describedby", intro.id);
    form.append(intro);
  }

  const inputs = new Map<string, FieldElement>();
  const values = (): Record<string, string> => {
    const result: Record<string, string> = {};
    for (const [name, input] of inputs) result[name] = input.value;
    return result;
  };
  const changed = (): void => {
    spec.onChange?.(values(), formApi);
  };
  for (const field of spec.fields) {
    const row = document.createElement("div");
    row.className = "ml-dialog__field";
    const input = field.type === "select" ? createSelect(field) : createInput(field);
    input.id = `${id}-${field.name}`;
    input.name = field.name;
    input.value = field.value ?? "";
    input.addEventListener(field.type === "select" ? "change" : "input", changed);
    const label = document.createElement("label");
    label.htmlFor = input.id;
    label.textContent = field.label;
    row.append(label, input);
    if (field.hint) {
      const hint = document.createElement("p");
      hint.id = `${input.id}-hint`;
      hint.className = "ml-dialog__hint";
      hint.textContent = field.hint;
      input.setAttribute("aria-describedby", hint.id);
      row.append(hint);
    }
    if (field.suggestions && input instanceof HTMLInputElement) {
      const list = document.createElement("datalist");
      list.id = `${input.id}-list`;
      for (const suggestion of field.suggestions) {
        const option = document.createElement("option");
        option.value = suggestion;
        list.append(option);
      }
      input.setAttribute("list", list.id);
      row.append(list);
    }
    inputs.set(field.name, input);
    form.append(row);
  }

  if (spec.content) form.append(spec.content);

  const message = document.createElement("p");
  message.className = "ml-dialog__message";
  message.setAttribute("aria-live", "polite");
  form.append(message);

  const formApi: DialogForm = {
    value: (name) => inputs.get(name)?.value ?? "",
    setValue: (name, value) => {
      const input = inputs.get(name);
      if (!input || input.value === value) return;
      input.value = value;
      changed();
    },
    setMessage: (text, kind = "error") => {
      message.textContent = text;
      message.dataset.kind = kind;
      // Une erreur est annoncée tout de suite ; une information, poliment.
      if (kind === "error" && text !== "") message.setAttribute("role", "alert");
      else message.removeAttribute("role");
    },
  };
  if (spec.note) formApi.setMessage(spec.note, "info");

  const actions = document.createElement("div");
  actions.className = "ml-dialog__actions";
  if (spec.extra) {
    const extra = spec.extra;
    const extraButton = document.createElement("button");
    extraButton.type = "button";
    extraButton.className = "ml-btn ml-dialog__extra";
    extraButton.textContent = extra.label;
    extraButton.addEventListener("click", () => {
      void extra.run(formApi);
    });
    actions.append(extraButton);
  }
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "ml-btn";
  cancel.textContent = spec.cancelLabel ?? t.insert.cancel;
  const ok = document.createElement("button");
  ok.type = "submit";
  ok.className = "ml-btn ml-btn--primary";
  ok.textContent = spec.okLabel ?? t.insert.ok;
  actions.append(cancel, ok);
  form.append(actions);

  backdrop.append(form);
  (options.parent ?? document.body).append(backdrop);

  return new Promise<T | null>((resolve) => {
    const close = (value: T | null) => {
      backdrop.remove();
      open = false;
      options.restoreFocus?.();
      resolve(value);
    };

    const submit = () => {
      const result = spec.validate(values());
      if (result.ok) {
        close(result.value);
        return;
      }
      formApi.setMessage(result.message, "error");
      const target = result.field !== undefined ? inputs.get(result.field) : undefined;
      for (const input of inputs.values()) input.removeAttribute("aria-invalid");
      if (target) {
        target.setAttribute("aria-invalid", "true");
        target.focus();
        if (target instanceof HTMLInputElement) target.select();
      }
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submit();
    });
    cancel.addEventListener("click", () => {
      close(null);
    });
    form.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(null);
      } else if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
        // Entrée dans un champ valide le dialogue (même là où `submit` implicite manque).
        event.preventDefault();
        submit();
      } else if (event.key === "Tab") {
        trapFocus(form, event);
      }
    });
    // Clic sur le fond : annulation, comme Échap.
    backdrop.addEventListener("mousedown", (event) => {
      if (event.target === backdrop) {
        event.preventDefault();
        close(null);
      }
    });

    const first = inputs.values().next().value;
    if (first) {
      first.focus();
      if (first instanceof HTMLInputElement) first.select();
    }
  });
}

/** Garde le focus dans le dialogue : Tab sur le dernier élément revient au premier. */
function trapFocus(form: HTMLElement, event: KeyboardEvent): void {
  const focusable = Array.from(
    form.querySelectorAll<HTMLElement>("input, select, button:not([disabled])"),
  ).filter((el) => !el.hidden);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!first || !last) return;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function createInput(field: DialogField): HTMLInputElement {
  const input = document.createElement("input");
  input.type = field.type === "number" ? "number" : "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  if (field.min !== undefined) input.min = String(field.min);
  if (field.max !== undefined) input.max = String(field.max);
  if (field.step !== undefined) input.step = String(field.step);
  return input;
}

function createSelect(field: DialogField): HTMLSelectElement {
  const select = document.createElement("select");
  for (const choice of field.options ?? []) {
    const option = document.createElement("option");
    option.value = choice.value;
    option.textContent = choice.label;
    select.append(option);
  }
  return select;
}
