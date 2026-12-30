/**
 * Panneau de paramètres (4.14), construit avec le même composant que les
 * dialogues d'insertion (`ui/dialog.ts`) : modal, accessible au clavier, Échap
 * annule, Tab reste dans le dialogue.
 *
 * - Chaque modification valide est appliquée IMMÉDIATEMENT (`apply`) : thème,
 *   police, taille et zoom de tous les onglets (variables CSS de la racine).
 * - « Enregistrer » garde les valeurs et les écrit dans le stockage local ;
 *   « Annuler » (ou Échap) rétablit les valeurs de l'ouverture.
 * - « Réinitialiser » remet les valeurs par défaut dans le formulaire (appliquées
 *   aussitôt, enregistrées seulement avec « Enregistrer »).
 * - Sauvegarde automatique (6.9) : désactivée par défaut ; « Activée » enregistre
 *   les documents qui ont un fichier après quelques secondes sans frappe.
 * - Langue (L3) : la seule valeur qui n'est PAS appliquée en direct ; elle vaut au
 *   prochain démarrage. Choisir une langue différente de la langue active l'annonce
 *   aussitôt dans le panneau, et après l'enregistrement, dans la langue choisie.
 * - Mises à jour au lancement (UF2, 0.5.1) : mêmes trois choix et même texte que la
 *   question du premier lancement. Tant qu'aucun choix n'est fait, une quatrième valeur
 *   « Pas encore choisi » le garde tel quel. Le choix ne compte qu'à « Enregistrer »
 *   (main.ts le transmet alors au contrôleur des mises à jour), et « Réinitialiser » ne
 *   le change pas : c'est un accord, pas une apparence.
 */
import { createAboutSection } from "./brand";
import { activeLanguage, currentSystemLanguage, loadMessages, t } from "../i18n";
import {
  LANGUAGE_CHOICES,
  isLanguageChoice,
  resolveLanguage,
  type Language,
} from "../i18n/language";
import {
  DEFAULT_SETTINGS,
  EDITOR_FONTS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  isEditorFont,
  isFontSize,
  isMode,
  isPdfPageSize,
  isZoom,
  PDF_PAGE_SIZES,
  UPDATE_CHOICES,
  isUpdateChoice,
  type Settings,
} from "../settings";
import { THEME_CHOICES, isThemeChoice } from "./theme";
import { ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "./zoom";
import { openDialog, type DialogField, type DialogResult } from "./dialog";

type Values = Readonly<Record<string, string>>;

/** Lit le formulaire ; message et champ en cause si une valeur est refusée. */
export function parseSettings(values: Values): DialogResult<Settings> {
  const fontSize = Number(values.fontSize);
  if (!isFontSize(fontSize)) {
    return {
      ok: false,
      message: t.settings.fontSizeInvalid(FONT_SIZE_MIN, FONT_SIZE_MAX),
      field: "fontSize",
    };
  }
  const zoom = Number(values.zoom);
  if (!isZoom(zoom)) {
    return {
      ok: false,
      message: t.settings.zoomInvalid(ZOOM_MIN, ZOOM_MAX, ZOOM_STEP),
      field: "zoom",
    };
  }
  const { defaultMode, theme, font, autoSave, language, pdfPage, updates } = values;
  if (
    (updates !== UPDATES_NOT_CHOSEN && !isUpdateChoice(updates)) ||
    !isLanguageChoice(language) ||
    !isPdfPageSize(pdfPage) ||
    !isMode(defaultMode) ||
    !isThemeChoice(theme) ||
    !isEditorFont(font) ||
    (autoSave !== "on" && autoSave !== "off")
  ) {
    return { ok: false, message: t.settings.invalid };
  }
  return {
    ok: true,
    value: {
      defaultMode,
      theme,
      font,
      fontSize,
      zoom,
      autoSave: autoSave === "on",
      language,
      pdfPage,
      updates: isUpdateChoice(updates) ? updates : null,
    },
  };
}

/** UF2 : valeur du champ « Mises à jour » tant qu'aucun choix n'a été fait. */
const UPDATES_NOT_CHOSEN = "ask";

function fields(current: Settings): DialogField[] {
  const s = t.settings;
  return [
    {
      name: "language",
      label: s.language,
      type: "select",
      value: current.language,
      hint: s.languageHint,
      options: LANGUAGE_CHOICES.map((value) => ({ value, label: s.languages[value] })),
    },
    {
      name: "theme",
      label: s.theme,
      type: "select",
      value: current.theme,
      options: THEME_CHOICES.map((value) => ({ value, label: s.themes[value] })),
    },
    {
      name: "font",
      label: s.font,
      type: "select",
      value: current.font,
      hint: s.fontHint,
      options: EDITOR_FONTS.map((value) => ({ value, label: s.fonts[value] })),
    },
    {
      name: "fontSize",
      label: s.fontSize,
      type: "number",
      min: FONT_SIZE_MIN,
      max: FONT_SIZE_MAX,
      step: 1,
      value: String(current.fontSize),
      hint: s.fontSizeHint(FONT_SIZE_MIN, FONT_SIZE_MAX),
    },
    {
      name: "zoom",
      label: s.zoom,
      type: "number",
      min: ZOOM_MIN,
      max: ZOOM_MAX,
      step: ZOOM_STEP,
      value: String(current.zoom),
      hint: s.zoomHint(ZOOM_MIN, ZOOM_MAX),
    },
    {
      name: "defaultMode",
      label: s.defaultMode,
      type: "select",
      value: current.defaultMode,
      hint: s.defaultModeHint,
      options: [
        { value: "raw", label: s.modes.raw },
        { value: "rich", label: s.modes.rich },
      ],
    },
    {
      name: "autoSave",
      label: s.autoSave,
      type: "select",
      value: current.autoSave ? "on" : "off",
      hint: s.autoSaveHint,
      options: [
        { value: "off", label: s.autoSaveOff },
        { value: "on", label: s.autoSaveOn },
      ],
    },
    // I3 (0.5.0, D4) : page du nouvel export PDF, appliquée au prochain export.
    {
      name: "pdfPage",
      label: s.pdfPage,
      type: "select",
      value: current.pdfPage,
      hint: s.pdfPageHint,
      options: PDF_PAGE_SIZES.map((value) => ({ value, label: s.pdfPages[value] })),
    },
    // UF2 (0.5.1, U1) : mêmes choix et même texte que la question du premier lancement.
    {
      name: "updates",
      label: s.updates,
      type: "select",
      value: current.updates ?? UPDATES_NOT_CHOSEN,
      hint: `${t.updates.explanation} ${t.updates.notifyOnlyNote}`,
      options: [
        ...(current.updates === null
          ? [{ value: UPDATES_NOT_CHOSEN, label: s.updatesNotChosen }]
          : []),
        ...UPDATE_CHOICES.map((value) => ({ value, label: t.updates.choices[value] })),
      ],
    },
  ];
}

export interface SettingsPanelDeps {
  current(): Settings;
  /** Applique des réglages à toute l'interface (en direct, sans les enregistrer). */
  apply(settings: Settings): void;
  /** Enregistre ; `false` si le stockage est indisponible ou plein. */
  save(settings: Settings): boolean;
  notifyError(message: string): void;
  /** L3 : message d'information après l'enregistrement (changement de langue). */
  notifyInfo?(message: string): void;
  /** L3 : langue de l'interface en cours et langue du système (tests). */
  readonly languages?: { readonly active: Language; readonly system: Language };
  restoreFocus(): void;
  /** Parent du dialogue (tests). */
  readonly parent?: HTMLElement;
}

/** Ouvre le panneau ; résout avec les réglages enregistrés, ou `null` si annulé. */
export async function openSettingsPanel(deps: SettingsPanelDeps): Promise<Settings | null> {
  const initial = deps.current();
  let applied = initial;
  const languages = deps.languages ?? {
    active: activeLanguage,
    system: currentSystemLanguage(),
  };
  /**
   * Message « au prochain démarrage », dans la langue choisie ; `null` si rien ne
   * change. X4 (0.4.0) : l'autre dictionnaire est chargé à la demande ; s'il ne peut
   * pas l'être, le message est dit dans la langue active.
   */
  const restartMessage = async (choice: string | undefined): Promise<string | null> => {
    if (!isLanguageChoice(choice)) return null;
    const next = resolveLanguage(choice, languages.system);
    if (next === languages.active) return null;
    const messages = await loadMessages(next).catch(() => t);
    return messages.settings.languageRestart;
  };
  let languageShown: string | undefined = initial.language;
  const applyIfValid = (values: Values): void => {
    const parsed = parseSettings(values);
    // Valeur en cours de saisie (« 1 » avant « 18 ») : rien n'est appliqué.
    if (!parsed.ok) return;
    applied = parsed.value;
    deps.apply(applied);
  };
  const result = await openDialog<Settings>(
    {
      title: t.settings.title,
      fields: fields(initial),
      // 7.3 : « À propos de Celvrite », après les réglages.
      content: createAboutSection(),
      okLabel: t.settings.save,
      cancelLabel: t.settings.cancel,
      extra: {
        label: t.settings.reset,
        run: (form) => {
          form.setValue("language", DEFAULT_SETTINGS.language);
          form.setValue("theme", DEFAULT_SETTINGS.theme);
          form.setValue("font", DEFAULT_SETTINGS.font);
          form.setValue("fontSize", String(DEFAULT_SETTINGS.fontSize));
          form.setValue("zoom", String(DEFAULT_SETTINGS.zoom));
          form.setValue("defaultMode", DEFAULT_SETTINGS.defaultMode);
          form.setValue("autoSave", DEFAULT_SETTINGS.autoSave ? "on" : "off");
          form.setValue("pdfPage", DEFAULT_SETTINGS.pdfPage);
          // UF2 : le choix des mises à jour n'est pas réinitialisé (accord, pas apparence).
          form.setMessage(t.settings.resetDone, "info");
          return Promise.resolve();
        },
      },
      onChange: (values, form) => {
        applyIfValid(values);
        if (values.language !== languageShown) {
          const choice = values.language;
          languageShown = choice;
          // Retour à la langue active : le message ne vaut plus, il est effacé. Un
          // choix plus récent l'emporte sur un chargement plus lent.
          void restartMessage(choice).then((message) => {
            if (languageShown === choice) form.setMessage(message ?? "", "info");
          });
        }
      },
      validate: parseSettings,
    },
    {
      restoreFocus: () => {
        deps.restoreFocus();
      },
      ...(deps.parent ? { parent: deps.parent } : {}),
    },
  );
  if (result === null) {
    // Annulé : retour aux valeurs de l'ouverture, si quelque chose a été appliqué.
    if (applied !== initial) deps.apply(initial);
    return null;
  }
  deps.apply(result);
  if (!deps.save(result)) deps.notifyError(t.settings.saveFailed);
  else {
    const message = await restartMessage(result.language);
    if (message !== null) deps.notifyInfo?.(message);
  }
  return result;
}
