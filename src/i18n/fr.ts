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
