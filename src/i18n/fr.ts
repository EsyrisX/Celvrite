/**
 * Tous les textes de l'interface, en un seul endroit.
 *
 * Pour ajouter une langue plus tard : créer `en.ts` exportant un objet du type
 * `Messages` (le compilateur signalera toute clé manquante), puis choisir le
 * dictionnaire au démarrage dans `index.ts`.
 */
export const fr = {
  appName: "MarkLite",
  untitled: "Sans titre",

  toolbar: {
    label: "Fichier",
    newFile: "Nouveau",
    open: "Ouvrir",
    save: "Enregistrer",
    saveAs: "Enregistrer sous",
    richMode: "Mode formaté",
    richModeTitle: "Basculer entre le mode brut et le mode formaté (Ctrl+E)",
  },

  format: {
    label: "Mise en forme",
    undo: "Annuler",
    redo: "Rétablir",
    headingMenu: "Style du paragraphe",
    paragraph: "Paragraphe",
    heading: (level: number) => `Titre ${level}`,
    bold: "Gras",
    italic: "Italique",
    strikethrough: "Barré",
    inlineCode: "Code en ligne",
    bulletList: "Liste à puces",
    orderedList: "Liste numérotée",
    taskList: "Liste de tâches",
    blockquote: "Citation",
    codeBlock: "Bloc de code",
    horizontalRule: "Ligne horizontale",
    /** Symboles affichés sur les boutons (le nom complet est dans `aria-label`). */
    glyphs: {
      undo: "↶",
      redo: "↷",
      bold: "B",
      italic: "I",
      strikethrough: "S",
      inlineCode: "</>",
      bulletList: "•",
      orderedList: "1.",
      taskList: "☑",
      blockquote: "❝",
      codeBlock: "{ }",
      horizontalRule: "―",
    },
    /**
     * Raccourcis affichés dans les infobulles : seulement ceux qui fonctionnent
     * déjà dans les deux modes. Ctrl+B, Ctrl+I, Ctrl+K arrivent en 3.8.
     */
    shortcuts: {
      undo: "Ctrl+Z",
      redo: "Ctrl+Y",
    },
  },

  mode: {
    loading: "Chargement du mode formaté…",
    loadFailed: "Impossible de charger le mode formaté. Le document reste en mode brut.",
    warningTitle: "Passer en mode formaté ?",
    warningIntro:
      "Ce document contient des éléments que le mode formaté ne restitue pas fidèlement si vous le modifiez :",
    warningOutro:
      "Tant que vous ne modifiez rien en mode formaté, le fichier reste strictement identique.",
    continue: "Passer en mode formaté",
    stayRaw: "Rester en mode brut",
    openedInRaw: "Document ouvert en mode brut, car le mode formaté le déconseille :",
    tooLarge: (sizeKb: number) =>
      `le document est volumineux (${sizeKb} Ko) : le mode formaté peut être lent au-delà de 100 Ko`,
    risks: {
      frontMatter: "l'en-tête de métadonnées (front matter) serait détruit",
      referenceLinks:
        "les liens de référence seraient convertis en liens classiques et leurs définitions supprimées",
      wikiLinks:
        "les liens wiki [[...]] (Obsidian, etc.) seraient échappés en \\[\\[...]] et ne fonctionneraient plus",
      math: "les formules mathématiques ne sont pas encore prises en charge et pourraient être altérées",
      rawHtml: "le HTML brut est conservé mais affiché comme du code, sans mise en forme",
    },
  },

  editor: {
    rawLabel: "Éditeur Markdown (mode brut)",
    richLabel: "Éditeur Markdown (mode formaté)",
  },

  dialogs: {
    openTitle: "Ouvrir un fichier Markdown",
    saveAsTitle: "Enregistrer sous",
    markdownFilter: "Fichiers Markdown",
    unsavedTitle: "Modifications non enregistrées",
    unsavedMessage: (fileName: string) =>
      `Voulez-vous enregistrer les modifications apportées à « ${fileName} » ?`,
    unsavedSave: "Enregistrer",
    unsavedDiscard: "Ne pas enregistrer",
    unsavedCancel: "Annuler",
  },

  errors: {
    notFound: (path: string) => `Fichier introuvable : ${path}`,
    permissionDenied: (path: string) => `Accès refusé : ${path}`,
    invalidEncoding: (path: string) =>
      `Ce fichier n'est pas encodé en UTF-8 et ne peut pas être ouvert sans risque de le corrompre : ${path}`,
    invalidPath: (path: string) => `Chemin invalide : ${path}`,
    unknownDocument:
      "Ce document n'est plus associé à un fichier. Utilisez « Enregistrer sous » pour choisir où l'enregistrer.",
    io: (path: string, detail: string) => `Erreur de lecture/écriture sur ${path} (${detail})`,
    unknown: (detail: string) => `Erreur inattendue : ${detail}`,
    dismiss: "Fermer le message",
  },
} as const;

/** Forme d'un dictionnaire de traduction (les fonctions gardent leurs paramètres). */
export type Messages = typeof fr;
