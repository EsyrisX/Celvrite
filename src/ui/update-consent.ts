/**
 * UF2 (0.5.1, U1) : question des mises à jour, posée au lancement tant que
 * l'utilisateur n'a pas répondu. Trois réponses (mise à jour automatique, prévenir
 * seulement, ne jamais vérifier), aucune présélectionnée : l'accord est un choix
 * explicite. « Plus tard », Échap ou un clic à côté : pas de réponse, rien n'est
 * vérifié et la question revient au lancement suivant.
 *
 * Dialogue HTML de l'application (`ui/dialog.ts`) et non dialogue natif : celui-ci
 * n'a que trois boutons, et Échap y choisit l'un d'eux (voir `ask_choice`), ce qui
 * enregistrerait une réponse que l'utilisateur n'a pas donnée.
 */
import { t } from "../i18n";
import { UPDATE_CHOICES, isUpdateChoice, type UpdateChoice } from "../settings";
import { openDialog, type DialogOptions } from "./dialog";

/** Résout avec la réponse, ou `null` sans réponse (y compris si un autre dialogue est ouvert). */
export function askUpdateChoice(options: DialogOptions = {}): Promise<UpdateChoice | null> {
  const u = t.updates;
  return openDialog<UpdateChoice>(
    {
      title: u.questionTitle,
      intro: u.explanation,
      fields: [
        {
          name: "updates",
          label: u.choiceLabel,
          type: "select",
          value: "",
          hint: u.notifyOnlyNote,
          options: [
            { value: "", label: u.choicePlaceholder },
            ...UPDATE_CHOICES.map((value) => ({ value, label: u.choices[value] })),
          ],
        },
      ],
      okLabel: u.choose,
      cancelLabel: u.later,
      validate: (values) =>
        isUpdateChoice(values.updates)
          ? { ok: true, value: values.updates }
          : { ok: false, message: u.chooseRequired, field: "updates" },
    },
    options,
  );
}
