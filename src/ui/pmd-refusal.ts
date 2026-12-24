/**
 * E1 (0.4.0) : phrases d'un enregistrement de PMD refusé (rien n'a été écrit) ; le
 * message complet est construit par `src/pmd/save-as.ts`, chargé à la demande.
 *
 * Une phrase par code d'erreur de l'outil de référence (`t.pmd.codes`), avec la ligne
 * du corps (celle de l'éditeur) ; un code sans phrase garde le message de l'outil
 * (`t.pmd.refused.unknownCode`). Pour `raw-html`, `relative-link` et `marker-line`, la
 * phrase dit comment corriger. Au plus `MAX_PROBLEMS` erreurs, puis « et N autres ».
 *
 * Dans le paquet initial (appelé par `FileController`), sans dépendance : quelques
 * lignes ; les textes sont dans `fr.ts` et `en.ts`.
 */
import { t } from "../i18n";
import type { PmdProblem, PmdRefusal } from "../ipc";

/** Erreurs citées dans un message ; au-delà : « et N autres ». */
export const MAX_PROBLEMS = 3;

/** Phrase d'une erreur, sans sa ligne. */
export function problemText(problem: PmdProblem): string {
  const codes: Readonly<Record<string, string | undefined>> = t.pmd.codes;
  return codes[problem.code] ?? t.pmd.refused.unknownCode(problem.code, problem.message);
}

/** Une erreur, avec sa ligne du corps (ou « hors du corps »). */
export function problemSentence(problem: PmdProblem): string {
  const text = problemText(problem);
  return problem.bodyLine === null
    ? t.pmd.refused.outside(text)
    : t.pmd.refused.line(problem.bodyLine, text);
}

/** Version courte, pour la barre d'état (première erreur seulement). */
export function pmdRefusalShort(refusal: PmdRefusal): string {
  const first = refusal.problems[0];
  return first === undefined ? t.pmd.autoSaveRefusedShort : problemSentence(first);
}
