/**
 * Dialogues d'insertion (3.5, 3.6) : chacun renvoie la commande d'édition à
 * exécuter, ou `null` si l'utilisateur annule. Les valeurs saisies passent par
 * les validations pures de `markdown/validate.ts` : une adresse refusée
 * (`javascript:`...) n'atteint jamais l'éditeur.
 */
import { t } from "../i18n";
import type { EditCommand } from "../editor/types";
import type { ChosenImage } from "../ipc";
import {
  COMMON_LANGUAGES,
  TABLE_LIMITS,
  validateLanguage,
  validateTableSize,
  validateUrl,
  type UrlRefusal,
} from "../markdown/validate";
import { openDialog, type DialogOptions, type DialogResult } from "./dialog";
import { errorMessage } from "./errors";

export interface InsertDialogs {
  link(): Promise<EditCommand | null>;
  image(): Promise<EditCommand | null>;
  codeBlock(): Promise<EditCommand | null>;
  table(): Promise<EditCommand | null>;
}

export interface InsertDialogsDeps {
  /** Dialogue natif de choix d'image (voir `ImageApi`), pour le document courant. */
  chooseImage(): Promise<ChosenImage | null>;
  /** Rend le focus à l'éditeur à la fermeture d'un dialogue. */
  restoreFocus(): void;
  parent?: HTMLElement;
}

const e = () => t.insert.errors;

function urlError(reason: UrlRefusal): string {
  return e()[reason];
}

export function createInsertDialogs(deps: InsertDialogsDeps): InsertDialogs {
  const options: DialogOptions = {
    restoreFocus: () => {
      deps.restoreFocus();
    },
    ...(deps.parent ? { parent: deps.parent } : {}),
  };
  const i = t.insert;

  return {
    link: () =>
      openDialog<EditCommand>(
        {
          title: i.linkTitle,
          fields: [
            { name: "href", label: i.linkUrl, hint: i.linkUrlHint },
            { name: "text", label: i.linkText, hint: i.linkTextHint },
          ],
          validate: (v): DialogResult<EditCommand> => {
            const url = validateUrl(v.href ?? "");
            if (!url.ok) return { ok: false, message: urlError(url.reason), field: "href" };
            return {
              ok: true,
              value: { id: "link", href: url.value, text: (v.text ?? "").trim() },
            };
          },
        },
        options,
      ),

    image: () => {
      // Chaîne exacte renvoyée par le dialogue natif pour un autre lecteur : seule
      // une URI `file:` produite par Rust est acceptée, jamais une saisie.
      let chosenAbsolute: string | null = null;
      return openDialog<EditCommand>(
        {
          title: i.imageTitle,
          note: i.imageLocalNote,
          fields: [
            { name: "src", label: i.imageUrl, hint: i.linkUrlHint },
            { name: "alt", label: i.imageAlt, hint: i.imageAltHint },
          ],
          extra: {
            label: i.imageChoose,
            async run(form) {
              try {
                const chosen = await deps.chooseImage();
                if (!chosen) return; // annulé : rien ne change
                form.setValue("src", chosen.markdownPath);
                chosenAbsolute = chosen.absolute ? chosen.markdownPath : null;
                form.setMessage(chosen.absolute ? i.imageAbsolute : i.imageLocalNote, "info");
              } catch (err) {
                form.setMessage(errorMessage(err), "error");
              }
            },
          },
          validate: (v): DialogResult<EditCommand> => {
            const raw = v.src ?? "";
            const url = validateUrl(raw, { allowFile: raw.trim() === chosenAbsolute });
            if (!url.ok) return { ok: false, message: urlError(url.reason), field: "src" };
            return { ok: true, value: { id: "image", src: url.value, alt: (v.alt ?? "").trim() } };
          },
        },
        options,
      );
    },

    codeBlock: () =>
      openDialog<EditCommand>(
        {
          title: i.codeTitle,
          fields: [
            {
              name: "language",
              label: i.codeLanguage,
              hint: i.codeLanguageHint,
              suggestions: COMMON_LANGUAGES,
            },
          ],
          validate: (v): DialogResult<EditCommand> => {
            const lang = validateLanguage(v.language ?? "");
            if (!lang.ok) return { ok: false, message: e().invalidLanguage, field: "language" };
            return { ok: true, value: { id: "codeBlock", language: lang.value } };
          },
        },
        options,
      ),

    table: () =>
      openDialog<EditCommand>(
        {
          title: i.tableTitle,
          fields: [
            {
              name: "rows",
              label: i.tableRows,
              type: "number",
              value: "2",
              min: TABLE_LIMITS.minRows,
              max: TABLE_LIMITS.maxRows,
            },
            {
              name: "columns",
              label: i.tableColumns,
              type: "number",
              value: "3",
              min: TABLE_LIMITS.minColumns,
              max: TABLE_LIMITS.maxColumns,
            },
          ],
          validate: (v): DialogResult<EditCommand> => {
            const size = validateTableSize(v.rows ?? "", v.columns ?? "");
            if (size.ok) return { ok: true, value: { id: "table", ...size.value } };
            return size.reason === "rows"
              ? {
                  ok: false,
                  message: e().rows(TABLE_LIMITS.minRows, TABLE_LIMITS.maxRows),
                  field: "rows",
                }
              : {
                  ok: false,
                  message: e().columns(TABLE_LIMITS.minColumns, TABLE_LIMITS.maxColumns),
                  field: "columns",
                };
          },
        },
        options,
      ),
  };
}
