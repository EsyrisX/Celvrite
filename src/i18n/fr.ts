/**
 * Tous les textes de l'interface, en un seul endroit (dictionnaire de référence).
 *
 * Les autres langues (`en.ts`) sont des objets du type `Messages`, déduit de
 * celui-ci : le compilateur signale toute clé manquante ou en trop, et toute
 * fonction dont les paramètres diffèrent. Le dictionnaire actif est choisi au
 * démarrage dans `index.ts`.
 */
// N3 (0.4.2) : intitulés de la question des pertes d'un PMD enregistré en Markdown,
// écrits une seule fois : repris par `pmd.losses.lostHeading`, `keptHeading` et
// `message`.
const PMD_LOSS_HEADINGS = {
  lost: "Perdus :",
  kept: "Gardés comme texte, sans effet :",
} as const;

export const fr = {
  appName: "Celvrite",
  untitled: "Sans titre",

  toolbar: {
    label: "Fichier",
    newFile: "Nouveau",
    open: "Ouvrir",
    save: "Enregistrer",
    saveAs: "Enregistrer sous",
    richMode: "Mode formaté",
    richModeTitle: "Basculer entre le mode brut et le mode formaté (Ctrl+E)",
    /** 6.14 : groupes de la barre (noms annoncés par les lecteurs d'écran). */
    fileGroup: "Fichier",
    viewGroup: "Outils et affichage",
  },

  /** 7.3 : identité dans l'interface. */
  brand: {
    aboutTitle: "À propos de Celvrite",
    logoAlt: "Celvrite",
    version: "Version",
    license: "Licence",
    licenseName: "MIT",
    repository: "Dépôt",
    /** D4 : licences des composants tiers (fichier installé avec l'application). */
    thirdParty:
      "Licences des composants tiers : fichier THIRD-PARTY-NOTICES.md, installé avec Celvrite.",
  },

  settings: {
    button: "Paramètres",
    icon: "⚙",
    buttonTitle: "Paramètres : langue, thème, police, taille, zoom, mode par défaut",
    title: "Paramètres",
    /** L3 : langue de l'interface, appliquée au démarrage suivant. */
    language: "Langue",
    languageHint: "Appliquée au prochain démarrage de Celvrite.",
    /** Noms des langues écrits dans leur propre langue (identiques dans `en.ts`). */
    languages: { system: "Comme le système", fr: "Français", en: "English" },
    languageRestart: "La nouvelle langue sera appliquée au prochain démarrage de Celvrite.",
    theme: "Thème",
    themes: { system: "Comme le système", light: "Clair", dark: "Sombre" },
    font: "Police des éditeurs",
    fontHint: "Polices installées sur l'ordinateur ; le code reste en chasse fixe.",
    fonts: {
      system: "Sans empattement (police du système)",
      serif: "Avec empattement",
      mono: "Chasse fixe",
    },
    fontSize: "Taille du texte (px)",
    fontSizeHint: (min: number, max: number) => `De ${String(min)} à ${String(max)} px.`,
    fontSizeInvalid: (min: number, max: number) =>
      `La taille du texte doit être un nombre entier de ${String(min)} à ${String(max)}.`,
    zoom: "Zoom par défaut (%)",
    zoomHint: (min: number, max: number) =>
      `De ${String(min)} à ${String(max)} %, appliqué au démarrage et par Ctrl+0.`,
    zoomInvalid: (min: number, max: number, step: number) =>
      `Le zoom doit être un multiple de ${String(step)} de ${String(min)} à ${String(max)}.`,
    defaultMode: "Mode des nouveaux documents",
    defaultModeHint:
      "Un fichier volumineux ou mal restitué par le mode formaté s'ouvre quand même en mode brut.",
    modes: { raw: "Brut (Markdown)", rich: "Formaté" },
    autoSave: "Sauvegarde automatique",
    autoSaveOff: "Désactivée",
    autoSaveOn: "Activée",
    autoSaveHint:
      "Enregistre dans le fichier 5 secondes après la dernière frappe. Jamais pour un document " +
      "sans titre, ni quand le fichier a été modifié ou supprimé par un autre programme.",
    // I3 (0.5.0, D4) : format de page du nouvel export PDF.
    pdfPage: "Page du PDF",
    pdfPageHint: "Format des pages de « Exporter en PDF… », appliqué au prochain export.",
    pdfPages: { a4: "A4 (210 × 297 mm)", letter: "Letter (8,5 × 11 pouces)" },
    // UF2 (0.5.1, U1) : même choix et même texte que la question du premier lancement.
    updates: "Mises à jour au lancement",
    updatesNotChosen: "Pas encore choisi (question au prochain lancement)",
    invalid: "Valeur non reconnue.",
    save: "Enregistrer",
    cancel: "Annuler",
    reset: "Réinitialiser",
    resetDone: "Valeurs par défaut rétablies ; « Enregistrer » pour les garder.",
    saveFailed:
      "Paramètres appliqués, mais impossible de les enregistrer : ils seront perdus à la fermeture.",
  },

  /**
   * UF2 et UF3 (0.5.1) : mises à jour au lancement (U1 à U5, décisions 1 à 13 de
   * `docs/MISES-A-JOUR-ETUDE.md`).
   */
  updates: {
    /** Décision 9 : texte validé le 30/12/2026, dans la question ET dans les Paramètres. */
    explanation:
      "Celvrite peut chercher une nouvelle version à chaque lancement. Il interroge alors " +
      "GitHub, qui voit votre adresse IP ; rien d'autre n'est envoyé. En mise à jour " +
      "automatique, la nouvelle version est téléchargée depuis GitHub et sa signature est vérifiée.",
    /** U5 et décision 5 : la question le dit. */
    notifyOnlyNote:
      "Installé par un paquet du système (.deb, .rpm, AUR) ou par le MSI, Celvrite ne fait que prévenir.",
    questionTitle: "Mises à jour de Celvrite",
    choiceLabel: "À chaque lancement",
    choicePlaceholder: "Choisissez…",
    choices: {
      auto: "Mettre à jour automatiquement",
      notify: "Me prévenir seulement",
      never: "Ne jamais vérifier",
    },
    choose: "Valider",
    later: "Plus tard",
    chooseRequired:
      "Choisissez une des trois réponses, ou « Plus tard » pour décider au prochain lancement.",
    bannerLabel: "Mise à jour de Celvrite",
    available: (version: string) => `Celvrite ${version} est disponible.`,
    /** U5, décision 5 : pourquoi ce Celvrite ne se met pas à jour lui-même. */
    reasons: {
      systemPackage: "Installez-la avec le gestionnaire de paquets de votre système.",
      msi: "Installé par le MSI, Celvrite ne se met pas à jour lui-même : téléchargez le nouvel installateur depuis sa page.",
      unknown:
        "Ce Celvrite ne peut pas se mettre à jour lui-même : téléchargez la nouvelle version depuis sa page.",
    },
    ready: (version: string) => `Celvrite ${version} est téléchargée et sa signature vérifiée.`,
    installRestart: "Mettre à jour et redémarrer",
    installing: "Installation…",
    openPage: "Voir la version",
    openPageTitle: (page: string) => `Ouvrir ${page} dans le navigateur`,
    ignore: "Ignorer cette version",
    dismiss: "Fermer ce message",
    /** Décision 11 : message clair, page de la release, Celvrite continue. */
    installFailed: (version: string, detail: string) =>
      `Celvrite ${version} n'a pas pu être installée (${detail}). Celvrite continue ; la nouvelle ` +
      "version peut être téléchargée depuis sa page.",
    installNotReady: (version: string) =>
      `Celvrite ${version} n'est plus prête à être installée. Celvrite continue ; la nouvelle ` +
      "version peut être téléchargée depuis sa page.",
    failedShort: (version: string) => `Celvrite ${version} n'a pas pu être installée.`,
    openFailed: (page: string) => `Impossible d'ouvrir le navigateur. Adresse de la page : ${page}`,
  },

  math: {
    editHintInline: "Formule : clic ou Entrée pour modifier la source",
    editHintBlock: "Formule en bloc : clic ou Entrée pour modifier la source",
    sourceInline: "Source de la formule (Entrée pour valider, Échap pour annuler)",
    sourceBlock: "Source de la formule en bloc (Ctrl+Entrée pour valider, Échap pour annuler)",
    empty: "Formule vide",
  },

  /** 6.3 : confirmation avant d'ouvrir un gros fichier. */
  largeFile: {
    title: "Fichier volumineux",
    /** `size` en octets ; affichée en Mo (1 Mo = 1 024 × 1 024 octets). */
    message: (name: string, size: number) =>
      `« ${name} » fait ${(size / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo. ` +
      "L'ouvrir peut prendre du temps (environ 15 secondes pour 100 Mo) et beaucoup de mémoire. " +
      "Celvrite restera en mode brut. L'ouvrir quand même ?",
    confirm: "Ouvrir",
    cancel: "Annuler",
  },

  /** 6.7 : fichier modifié, supprimé ou renommé par un autre programme. */
  watch: {
    reloaded: (name: string) =>
      `« ${name} » a été modifié par un autre programme : rechargé (votre version n'avait pas de modification).`,
    reloadedOnRequest: (name: string) =>
      `« ${name} » rechargé depuis le fichier ; vos modifications ont été abandonnées.`,
    conflictTitle: "Fichier modifié par un autre programme",
    conflictMessage: (name: string) =>
      `Le fichier « ${name} » a été modifié par un autre programme, ` +
      "et vous avez des modifications non enregistrées dans Celvrite.",
    keep: "Garder ma version",
    reload: "Recharger (perdre mes modifications)",
    later: "Décider plus tard",
    deferred: (name: string) =>
      `« ${name} » : décision reportée ; la question reviendra quand vous reviendrez à cet onglet. ` +
      "Pas de sauvegarde automatique d'ici là.",
    kept: (name: string) =>
      `« ${name} » : votre version est gardée. « Enregistrer » remplacera le fichier modifié par l'autre programme.`,
    notReloaded: (name: string, reason: string) =>
      `« ${name} » a été modifié par un autre programme mais n'a pas pu être rechargé ; ` +
      `votre texte est gardé (marqué comme modifié). ${reason}`,
    largeTitle: "Fichier volumineux",
    largeMessage: (name: string, size: number) =>
      `« ${name} » a été modifié par un autre programme et fait maintenant ` +
      `${(size / (1024 * 1024)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo. ` +
      "Le recharger peut prendre du temps et beaucoup de mémoire. Le recharger ?",
    largeConfirm: "Recharger",
    largeCancel: "Garder le texte affiché",
    largeDeclined: (name: string) =>
      `« ${name} » n'a pas été rechargé ; votre texte est gardé (marqué comme modifié par rapport au fichier).`,
    missing: (name: string) =>
      `Le fichier « ${name} » a été supprimé ou renommé par un autre programme. Le texte est gardé ; ` +
      "« Enregistrer » le recréera à son emplacement d'origine.",
    reappeared: (name: string) =>
      `Le fichier « ${name} » est de nouveau là, identique : rien à enregistrer.`,
  },

  /** 6.9 : sauvegarde automatique dans le fichier. */
  autoSave: {
    suspended: (name: string, reason: string) =>
      `Sauvegarde automatique de « ${name} » impossible : ${reason} ` +
      "Elle est suspendue pour ce document jusqu'au prochain enregistrement manuel réussi (Ctrl+S).",
  },

  /** 6.8 : récupération après plantage. */
  recovery: {
    title: "Récupération après un arrêt inattendu",
    message: (
      name: string,
      savedAt: number,
      state: { readonly fileChanged: boolean; readonly fileMissing: boolean },
    ) =>
      `Celvrite s'est arrêté sans pouvoir enregistrer « ${name} ». ` +
      `Une copie du ${new Date(savedAt).toLocaleString("fr-FR")} a été gardée.` +
      (state.fileChanged ? " Attention : le fichier a changé depuis cette copie." : "") +
      (state.fileMissing ? " Le fichier n'existe plus : la copie s'ouvrira sans titre." : "") +
      " Récupérer cette copie ? « Ignorer » l'efface définitivement ; « Plus tard » la garde pour le prochain démarrage.",
    restore: "Récupérer",
    ignore: "Ignorer",
    later: "Plus tard",
    postponed: (name: string) =>
      `« ${name} » : copie gardée ; elle vous sera proposée au prochain démarrage de Celvrite.`,
    restored: (name: string) =>
      `« ${name} » récupéré : non enregistré (marqué comme modifié). Vérifiez-le puis enregistrez-le.`,
    restoredChanged: (name: string) =>
      `« ${name} » récupéré, mais le fichier a changé depuis la copie : « Enregistrer » le remplacerait par la copie.`,
    // E3 (0.4.0) : corps d'un PMD dont le fichier a changé ou disparu.
    restoredPmdAsMarkdown: (name: string) =>
      `Corps de « ${name} » récupéré en document sans titre : le fichier PMD a changé, il n'a pas été touché.`,
  },

  /** P2, P4 : parties de l'interface chargées à la demande (fichiers à part). */
  loading: {
    failed: (what: string) =>
      `Impossible de charger ${what}. Vos documents ne sont pas touchés ; réessayez, ou redémarrez Celvrite.`,
    rawLanguage: "la coloration du mode brut",
    settings: "le panneau de paramètres",
    find: "la recherche",
    insert: "le dialogue d'insertion",
    export: "l'export",
    pmd: "l'aperçu des fichiers PMD",
  },

  /** 6.4 : menu de l'application (macOS seulement). */
  appMenu: {
    quit: "Quitter Celvrite",
  },

  /** Glisser-déposer (5.6). */
  drop: {
    ignored: (names: readonly string[]) =>
      `Ignoré (seuls les images et les fichiers Markdown sont acceptés) : ${names.join(", ")}`,
    absoluteUnsaved:
      "Document jamais enregistré : l'image est insérée avec son chemin absolu (file:///…). Enregistrez le document d'abord pour un chemin relatif.",
  },

  /** Images affichées en mode formaté (5.5). */
  image: {
    loading: "Image en cours de chargement…",
    /** Cadre d'une image non affichée : texte alternatif et raison. */
    frame: (alt: string, reason: string) => (alt === "" ? reason : `${alt} : ${reason}`),
    reasons: {
      remote: "image distante non chargée (aucune connexion réseau)",
      notSaved: "enregistrez le document pour afficher les images à chemin relatif",
      notFound: "image introuvable",
      tooLarge: "image trop lourde (plus de 20 Mo)",
      notAnImage: "ce fichier n'est pas une image reconnue",
      network: "chemin réseau refusé",
      denied: "accès refusé",
      notLocal: "adresse non prise en charge",
      decode: "format d'image non affiché par ce système",
      other: "image impossible à lire",
    },
  },

  diagram: {
    editHint: "Diagramme : clic ou Entrée pour modifier la source",
    source: "Source du diagramme (Ctrl+Entrée pour valider, Échap pour annuler)",
    loading: "Diagramme en cours d'affichage…",
    empty: "Diagramme vide",
    /** Texte alternatif sans titre : « Diagramme » suivi du type. */
    alt: (type: string) => `Diagramme ${type}`,
    /** Noms des types courants (sinon le nom donné par Mermaid). */
    types: {
      "flowchart-v2": "de flux",
      flowchart: "de flux",
      sequence: "de séquence",
      classDiagram: "de classes",
      stateDiagram: "d'états",
      er: "entité-association",
      gantt: "de Gantt",
      pie: "circulaire",
      mindmap: "en carte mentale",
      gitGraph: "Git",
      journey: "de parcours",
      timeline: "chronologique",
      quadrantChart: "en quadrants",
      xychart: "XY",
      requirement: "d'exigences",
      sankey: "de Sankey",
      block: "en blocs",
      architecture: "d'architecture",
      kanban: "Kanban",
      c4: "C4",
    } as Readonly<Record<string, string>>,
    error: {
      syntax: (line: number | null, column: number | null) =>
        line === null
          ? "Diagramme invalide : erreur de syntaxe."
          : `Diagramme invalide : erreur de syntaxe ligne ${line}${column === null ? "" : `, colonne ${column}`}.`,
      limit: "Diagramme trop grand pour être affiché.",
      unsupported: "Type de diagramme inconnu.",
      other: "Diagramme impossible à afficher.",
      load: "Impossible de charger l'affichage des diagrammes.",
    },
  },

  // 0.6.0 (étape 2) : bouton « Copier » des blocs de code (mode formaté, export HTML).
  codeCopy: {
    button: "Copier",
    /** Nom accessible : contient le texte visible (« Copier »). */
    label: "Copier le bloc de code",
    title: "Copier le bloc de code (Ctrl+Maj+C)",
    done: "Copié",
    announce: "Bloc de code copié dans le presse-papiers.",
    failed:
      "Impossible de copier : le presse-papiers n'est pas accessible. Sélectionnez le code et utilisez Ctrl+C.",
    noBlock: "Copier le bloc de code : placez le curseur dans un bloc de code, en mode formaté.",
    /** Textes du bouton de l'export HTML (langue de l'interface au moment de l'export). */
    exportLabel: "Copier le code",
  },

  focus: {
    button: "Concentration",
    title: "Mode concentration : seul le texte reste visible (Ctrl+Maj+F ; Échap pour quitter)",
    entered: "Mode concentration. Pour quitter : Échap ou Ctrl+Maj+F.",
  },

  find: {
    label: "Rechercher et remplacer",
    open: "Rechercher",
    openTitle: "Rechercher (Ctrl+F) ; remplacer : Ctrl+H",
    find: "Rechercher",
    findPlaceholder: "Rechercher",
    replace: "Remplacer par",
    replacePlaceholder: "Remplacer par",
    caseSensitive: "Respecter la casse",
    wholeWord: "Mot entier",
    wholeWordGlyph: "Mot",
    regex: "Expression régulière (recherche sur Entrée)",
    regexUnavailable: "Expressions régulières : mode brut seulement",
    previous: "Précédent (Maj+Entrée)",
    next: "Suivant (Entrée)",
    close: "Fermer la recherche (Échap)",
    replaceOne: "Remplacer",
    replaceAll: "Tout remplacer",
    replaceAllTitle: "Tout remplacer (une seule annulation)",
    noResult: "Aucun résultat",
    pressEnter: "Entrée pour chercher",
    unavailable: "Recherche indisponible",
    invalidRegex: (detail: string) => `Expression régulière invalide : ${detail}`,
    count: (current: number | null, total: number, capped: boolean) => {
      const n = capped ? `${total.toLocaleString("fr-FR")}+` : total.toLocaleString("fr-FR");
      if (current !== null) return `${current.toLocaleString("fr-FR")} sur ${n}`;
      return `${n} ${total > 1 || capped ? "résultats" : "résultat"}`;
    },
    replaced: (count: number) =>
      count === 0
        ? "Aucun remplacement"
        : `${count.toLocaleString("fr-FR")} ${count > 1 ? "remplacements" : "remplacement"}`,
  },

  status: {
    label: "Barre d'état",
    counts: (words: number, characters: number) =>
      `${words.toLocaleString("fr-FR")} ${words > 1 ? "mots" : "mot"}, ${characters.toLocaleString("fr-FR")} ${characters > 1 ? "caractères" : "caractère"}`,
    position: (line: number, column: number) => `Ligne ${String(line)}, colonne ${String(column)}`,
    utf8: "UTF-8",
    utf8Bom: "UTF-8 avec BOM",
    eolLf: "LF",
    eolCrlf: "CRLF",
    eolMixed: "mixte",
    eolMixedTitle:
      "Le fichier mélange LF et CRLF : il sera uniformisé (style majoritaire) au prochain enregistrement.",
    modeRaw: "Brut",
    modeRich: "Formaté",
    loneCr: "CR isolés : convertis en LF au prochain enregistrement",
  },

  recent: {
    button: "Récents",
    title: "Fichiers récents",
    empty: "Aucun fichier récent",
  },

  tabs: {
    label: "Documents ouverts",
    new: "Nouvel onglet",
    close: (name: string) => `Fermer ${name}`,
    modified: (name: string) => `${name}, modifié`,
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
    link: "Lien",
    image: "Image",
    table: "Tableau",
    tableAddRow: "Ajouter une ligne sous la ligne courante",
    tableAddColumn: "Ajouter une colonne à droite de la colonne courante",
    tableDeleteRow: "Supprimer la ligne courante",
    tableDeleteColumn: "Supprimer la colonne courante",
    tableAlignLeft: "Aligner la colonne à gauche",
    tableAlignCenter: "Centrer la colonne",
    tableAlignRight: "Aligner la colonne à droite",
    mathInline: "Formule en ligne",
    mathBlock: "Formule en bloc",
    mermaid: "Diagramme Mermaid",
    /** 6.14 : groupes de boutons, dans l'ordre de la barre. */
    groups: {
      history: "Annuler et rétablir",
      headings: "Titres",
      text: "Mise en forme du texte",
      blocks: "Listes et blocs",
      insert: "Insertions",
      table: "Commandes de tableau",
      math: "Formule et diagramme",
    },
    /**
     * 6.14 : pourquoi un bouton est désactivé (infobulle et description lue par les
     * lecteurs d'écran). Un bouton n'est jamais masqué selon le mode.
     */
    unavailable: {
      onlyRich: "Disponible en mode formaté",
      onlyRaw: "Disponible en mode brut",
      nothingToUndo: "Rien à annuler",
      nothingToRedo: "Rien à rétablir",
      notInTable: "Placez le curseur dans un tableau",
      readOnlyPmd: "Ce fichier PMD est en lecture seule (commentaires ou signature)",
      imageInPmd: "Les images ne peuvent pas être ajoutées à un fichier PMD",
      pmdPreview: "Aperçu : passez en mode brut (Ctrl+E) pour modifier le corps",
      richOnlyPmd: "Disponible en mode formaté, pas encore pour un fichier PMD",
    },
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
      link: "🔗",
      image: "🖼",
      table: "▦",
      tableAddRow: "+≡",
      tableAddColumn: "+⫴",
      tableDeleteRow: "−≡",
      tableDeleteColumn: "−⫴",
      tableAlignLeft: "⇤",
      tableAlignCenter: "⇔",
      tableAlignRight: "⇥",
      mathInline: "∑",
      mathBlock: "∑¶",
      mermaid: "◇→",
    },
    /** Raccourcis affichés dans les infobulles (identiques dans les deux modes). */
    shortcuts: {
      undo: "Ctrl+Z",
      redo: "Ctrl+Y",
      bold: "Ctrl+B",
      italic: "Ctrl+I",
      link: "Ctrl+K",
      // 5.4 : dans un tableau, en mode formaté.
      tableAddRow: "Ctrl+Maj+Entrée",
      tableDeleteRow: "Ctrl+Maj+Retour arrière",
      tableAddColumn: "Ctrl+Alt+Entrée",
      tableDeleteColumn: "Ctrl+Alt+Retour arrière",
    },
  },

  /** 6.11 à 6.13 : export d'un document (HTML autonome, PDF par impression). */
  export: {
    button: "Exporter",
    buttonTitle: "Exporter le document (HTML, PDF, PMD)",
    menuLabel: "Exporter le document",
    html: "Exporter en HTML…",
    // I1 (0.5.0, D1) : nouveau PDF (mise en page de pmd-layout), sur les trois systèmes.
    pdf: "Exporter en PDF…",
    /** I1 (0.5.0, D1) : ancienne impression, sous Windows seulement. */
    print: "Imprimer…",
    // X1 (0.4.0) : PDF fidèle d'un PMD (écrit directement, sans impression).
    pdfPmd: "Exporter en PDF…",
    pdfPmdDialogTitle: "Exporter en PDF",
    /** R2 (0.3.0) : format en brouillon, d'où la mention dans le libellé (décision 8). */
    pmd: "Exporter en PMD 0.1 (brouillon)…",
    pmdDialogTitle: "Exporter en PMD 0.1 (brouillon)",
    pmdFilter: "PMD 0.1 (brouillon)",
    htmlDialogTitle: "Exporter en HTML",
    htmlFilter: "Page web (HTML)",
    pdfFilter: "Document PDF",
    preparing: "Préparation de l'export…",
    done: (path: string) => `Exporté : ${path}`,
    // I1 (0.5.0) : l'impression n'existe plus que sous Windows.
    printOpened:
      "Fenêtre d'impression ouverte : choisissez une imprimante, ou « Microsoft Print to PDF » pour obtenir un PDF.",
    printFailed:
      "Impossible d'ouvrir la fenêtre d'impression sur ce système. Exportez en HTML, puis imprimez la page depuis un navigateur.",
    failed: (detail: string) => `Export impossible : ${detail}`,
    /** I1 (0.5.0) : nouvel export PDF refusé par la mise en page (code et message de l'outil, en anglais). */
    pdfLayoutRefused: (code: string, message: string) =>
      `Export PDF refusé, rien n'a été écrit : la mise en page du document a échoué (${code} : ${message}).`,
    /**
     * I4 (0.5.0, D3) : nouvel export PDF refusé, caractères absents des polices.
     * `list` : les premiers caractères, `others` : combien d'autres.
     */
    pdfMissingGlyphs: (list: string, others: number) =>
      `Export PDF refusé, rien n'a été écrit : ces caractères n'existent pas dans les polices du PDF : ${list}${others > 0 ? ` et ${others} autre${others > 1 ? "s" : ""}` : ""}.`,
    /** I4 (0.5.0, D3) : écriture de droite à gauche (`list` vide : caractères inconnus). */
    pdfRightToLeft: (list: string, others: number) =>
      `Export PDF refusé, rien n'a été écrit : l'écriture de droite à gauche (hébreu, arabe…) n'est pas encore prise en charge par la mise en page du PDF${list === "" ? "" : ` (${list}${others > 0 ? ` et ${others} autre${others > 1 ? "s" : ""}` : ""})`}.`,
    /** I4 (0.5.0) : imbrication au-delà de la limite de la mise en page. */
    pdfTooDeep: (depth: number, limit: number) =>
      `Export PDF refusé, rien n'a été écrit : le document imbrique ${depth} niveaux de citations ou de listes, et la mise en page du PDF en accepte au plus ${limit}. Réduisez l'imbrication pour exporter.`,
    /** I4 (0.5.0, D3) : refus sous Windows, avec « Imprimer… ». */
    pdfRefusedTitle: "Export PDF refusé",
    pdfRefusedPrint:
      "« Imprimer… » peut encore produire ce document par la fenêtre d'impression (choisissez « Microsoft Print to PDF »).",
    close: "Fermer",
    /** Q2 (0.3.0) : export PMD refusé, imbrication trop profonde (limite du format). */
    pmdTooDeep: (depth: number, limit: number) =>
      `Export PMD refusé : le document imbrique ${depth} niveaux de citations ou de listes, et le format PMD en accepte au plus ${limit}. Réduisez l'imbrication pour exporter.`,
    /**
     * P2 (0.3.0) : export PMD refusé, des caractères n'ont pas de glyphe dans les
     * polices intégrées (le fichier serait illisible). `list` : quelques caractères,
     * `others` : combien d'autres.
     */
    pmdMissingGlyphs: (list: string, others: number) =>
      `Export PMD refusé : ces caractères n'existent pas dans les polices intégrées au fichier, qui serait illisible : ${list}${others > 0 ? ` et ${others} autre${others > 1 ? "s" : ""}` : ""}.`,
    lossesTitle: "Export : éléments perdus ou modifiés",
    /** I2 (0.5.0, D2) : question des pertes du nouvel export PDF (même liste que PMD). */
    pdfLossesTitle: "Export PDF : éléments perdus ou modifiés",
    /** Complément de l'étape 4 (0.5.0) : sous Windows, ce que « Imprimer… » garde. */
    pdfLossesPrintKeeps:
      "« Imprimer… » garde les formules, les diagrammes et les couleurs du code (fenêtre d'impression, « Microsoft Print to PDF »).",
    lossesIntro: "Dans ce format, ces éléments seront perdus ou modifiés :",
    lossesConfirm: "Exporter quand même",
    lossesCancel: "Annuler",
    /** Une ligne par sorte de perte (`count` : nombre d'occurrences). */
    losses: {
      rawHtml: (count: number) =>
        `HTML brut (${count}) : affiché comme du texte, jamais interprété`,
      frontMatter: "Métadonnées en tête (front matter) : affichées comme du texte",
      wikiLinks: (count: number) => `Liens wiki [[…]] (${count}) : texte simple, sans lien`,
      remoteImage: (count: number) =>
        `Images distantes (${count}) : remplacées par leur texte alternatif (aucune ressource distante)`,
      unsavedImage: (count: number) =>
        `Images à chemin relatif (${count}) : document jamais enregistré, remplacées par leur texte alternatif`,
      unreadableImage: (count: number) =>
        `Images illisibles (${count}) : introuvables, trop lourdes, refusées ou pas des images ; remplacées par leur texte alternatif`,
      unsupportedImage: (count: number) =>
        `Images d'un type d'adresse non pris en charge (${count}) : remplacées par leur texte alternatif`,
      diagramError: (count: number) =>
        `Diagrammes invalides (${count}) : exportés comme code source`,
      unsafeLink: (count: number) =>
        `Liens refusés (${count}) : adresse non autorisée (javascript:, data:…), texte gardé sans lien`,
      relativeLink: (count: number) =>
        `Liens relatifs (${count}) : sans destination dans le fichier exporté`,
      frontMatterDropped: (count: number) =>
        `Métadonnées en tête non reprises (${count}) : seuls title, author, date et keywords passent dans le fichier`,
      unknownAnchor: (count: number) =>
        `Liens vers une ancre absente du document (${count}) : texte gardé sans lien`,
      imageFormat: (count: number) =>
        `Images dans un format non accepté (${count}) : GIF, WebP, BMP, ICO, AVIF ou SVG sans dimensions ; remplacées par leur texte alternatif`,
      svgNotDrawn: (count: number) =>
        `Images SVG avec du texte, un dégradé, un motif ou un effet (${count}) : remplacées par leur texte alternatif`,
      math: (count: number) => `Formules (${count}) : gardées comme texte source, sans rendu`,
      diagram: (count: number) => `Diagrammes (${count}) : gardés comme code source, sans rendu`,
      codeColors: (count: number) =>
        `Coloration du code (${count} blocs) : le code est gardé, sans couleurs`,
      footnotes: (count: number) =>
        `Notes de bas de page (${count}) : écrites en fin de document, appels [1] liés à leur note`,
      // X2 (0.4.0) : export HTML d'un fichier PMD.
      pmdAssetImages: "Images intégrées au fichier PMD : non exportées",
      pmdDirectives: "Directives et champs de formulaire : gardés comme texte",
      pmdAttributes: "Attributs ({#id .classe}) : gardés comme texte",
      pmdStyle: "Style du fichier PMD : remplacé par celui de la page HTML",
      pmdFonts: "Polices du fichier PMD : non intégrées",
      pmdForm: "Valeurs du formulaire : non exportées",
      pmdComments: "Commentaires : non exportés",
      pmdSignature: "Signature : non exportée",
    },
    /** Texte d'une image absente du fichier exporté. */
    imageNoAlt: "image",
    missingImage: (alt: string) => `[${alt}]`,
    diagramAlt: (type: string) => `Diagramme (${type})`,
    footnotes: "Notes",
    footnoteBack: "Retour au texte",
    untitled: "Sans titre",
  },

  /** Dialogues d'insertion (lien, image, bloc de code, tableau). */
  insert: {
    ok: "Insérer",
    cancel: "Annuler",
    linkTitle: "Insérer un lien",
    linkUrl: "Adresse",
    linkUrlHint: "https://…, mailto:…, chemin relatif (notes/page.md) ou ancre (#titre)",
    linkText: "Texte affiché",
    linkTextHint: "Facultatif : vide, le texte sélectionné (ou l'adresse) est utilisé",
    imageTitle: "Insérer une image",
    imageUrl: "Adresse ou chemin de l'image",
    imageAlt: "Texte de remplacement",
    imageAltHint: "Décrit l'image pour les lecteurs d'écran",
    imageChoose: "Choisir un fichier…",
    imageAbsolute:
      "L'image est sur un autre lecteur : son chemin absolu (file:///…) est utilisé. Le document ne pourra pas être déplacé sur un autre ordinateur sans casser ce lien.",
    imageLocalNote:
      "En mode formaté, les images locales s'affichent si le document est enregistré (chemins relatifs) ; les images distantes ne sont jamais chargées.",
    codeTitle: "Insérer un bloc de code",
    codeLanguage: "Langage",
    codeLanguageHint:
      "Facultatif : choisissez dans la liste ou saisissez un nom (lettres, chiffres, + # . _ -)",
    tableTitle: "Insérer un tableau",
    tableRows: "Lignes (sous l'en-tête)",
    tableColumns: "Colonnes",
    errors: {
      empty: "Indiquez une adresse.",
      forbiddenScheme:
        "Adresse refusée : les liens javascript:, vbscript: et data: peuvent exécuter du code une fois le document converti en HTML.",
      unknownScheme:
        "Adresse refusée : seuls http:, https:, mailto:, les chemins relatifs et les ancres (#…) sont acceptés. Pour une image locale, utilisez « Choisir un fichier… ».",
      invalidCharacters: "L'adresse contient des caractères interdits (< > ou retour à la ligne).",
      unverifiableEncoding:
        "Adresse refusée : avant le schéma, elle contient une entité HTML (&nom;) que Celvrite ne sait pas vérifier. Écrivez l'adresse en clair.",
      invalidLanguage:
        "Nom de langage invalide : seuls les lettres, chiffres et + # . _ - sont permis (un accent grave ou un espace casserait le bloc).",
      rows: (min: number, max: number) => `Nombre de lignes : un entier de ${min} à ${max}.`,
      columns: (min: number, max: number) => `Nombre de colonnes : un entier de ${min} à ${max}.`,
    },
  },

  zoom: {
    level: (percent: number) => `Zoom : ${percent} %`,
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
      `le document est volumineux (${sizeKb} Ko de texte) : le mode formaté peut être lent au-delà de 100 Ko de texte (102 400 caractères ; la taille sur le disque peut être un peu plus grande)`,
    risks: {
      frontMatter: "l'en-tête de métadonnées (front matter) serait détruit",
      referenceLinks:
        "les liens de référence seraient convertis en liens classiques et leurs définitions supprimées",
      wikiLinks:
        "les liens wiki [[...]] (Obsidian, etc.) seraient échappés en \\[\\[...]] et ne fonctionneraient plus",
      rawHtml: "le HTML brut est conservé mais affiché comme du code, sans mise en forme",
    },
  },

  editor: {
    rawLabel: "Éditeur Markdown (mode brut)",
    richLabel: "Éditeur Markdown (mode formaté)",
  },

  dialogs: {
    openTitle: "Ouvrir un document (Markdown ou PMD)",
    saveAsTitle: "Enregistrer sous",
    markdownFilter: "Fichiers Markdown",
    documentsFilter: "Documents (Markdown, PMD)",
    pmdFilter: "Portable Markdown (PMD)",
    unsavedTitle: "Modifications non enregistrées",
    unsavedMessage: (fileName: string) =>
      `Voulez-vous enregistrer les modifications apportées à « ${fileName} » ?`,
    unsavedSave: "Enregistrer",
    unsavedDiscard: "Ne pas enregistrer",
    unsavedCancel: "Annuler",
    unsavedManyMessage: (fileNames: readonly string[]) =>
      `${String(fileNames.length)} documents ont des modifications non enregistrées :\n${fileNames.map((n) => `• ${n}`).join("\n")}\n\nLes enregistrer avant de fermer ?`,
    unsavedSaveAll: "Tout enregistrer",
    unsavedDiscardAll: "Ne rien enregistrer",
    chooseImageTitle: "Choisir une image",
    imageFilter: "Images",
  },

  // 0.4.0 (V2) : fichiers Portable Markdown ouverts dans Celvrite.
  pmd: {
    badge: "PMD",
    badgeTitle: "Document Portable Markdown",
    statusPreview: "PMD, aperçu",
    statusRaw: "PMD, mode brut",
    previewButton: "Aperçu",
    previewButtonTitle: "Revenir à l'aperçu des pages (Ctrl+E)",
    rawButton: "Brut",
    rawButtonTitle: "Afficher le corps du fichier en mode brut (Ctrl+E)",
    previewLabel: "Aperçu des pages",
    pageAlt: (page: number, count: number) => `Page ${String(page)} sur ${String(count)}`,
    pageNumber: (page: number, count: number) => `${String(page)} / ${String(count)}`,
    previewUnsaved: "Modifications non enregistrées.",
    notInteractive:
      "Aperçu fidèle, page par page : les liens et les champs de formulaire ne sont pas cliquables.",
    pageFailed: (page: number) => `La page ${String(page)} n'a pas pu être affichée.`,
    readOnlyComments:
      "Lecture seule : ce fichier contient des commentaires rattachés à des lignes du corps ; le modifier les déplacerait.",
    readOnlySignature:
      "Lecture seule : ce fichier est signé ; le modifier rendrait la signature fausse.",
    errorsTitle: "Ce fichier PMD n'est pas valide :",
    problem: (line: number | null, message: string, code: string) =>
      line === null
        ? `hors du corps : ${message} (${code})`
        : `ligne ${String(line)} : ${message} (${code})`,
    more: (count: number) => (count === 1 ? "et 1 autre" : `et ${String(count)} autres`),
    previewUnavailable: {
      invalid: "Pas d'aperçu : le fichier n'est pas valide.",
      layout: "Pas d'aperçu : la mise en page de ce fichier est impossible.",
      staleLayout:
        "Pas d'aperçu : la mise en page enregistrée dans le fichier ne correspond plus à son contenu.",
      refused: "Pas d'aperçu : le fichier ne peut pas être lu.",
    },
    noImages: "Les images ne peuvent pas être ajoutées à un fichier PMD.",
    exportDisabled: "Ce document est déjà un fichier PMD",
    // I1 (0.5.0) : « Imprimer… » (Windows) imprimerait le corps comme du Markdown.
    printDisabled: "Pour un fichier PMD, utilisez « Exporter en PDF… » (rendu fidèle du fichier)",
    // E1 (0.4.0) : enregistrer un PMD.
    saveReadOnly: "Enregistrer : fichier PMD en lecture seule",
    refused: {
      dialogTitle: "Enregistrement refusé",
      title: "Enregistrement refusé, rien n'a été écrit : le fichier PMD ne serait pas valide.",
      readOnly: "Enregistrement refusé, rien n'a été écrit : fichier PMD en lecture seule.",
      layoutNotRecorded:
        "Enregistrement refusé, rien n'a été écrit : la mise en page n'a pas pu être réenregistrée.",
      diskNotPmd:
        "Enregistrement refusé, rien n'a été écrit : sur le disque, le fichier n'est plus du PMD lisible. Utilisez « Enregistrer sous ».",
      line: (line: number, text: string) => `Ligne ${String(line)} : ${text}`,
      outside: (text: string) => `Hors du corps : ${text}`,
      unknownCode: (code: string, message: string) => `erreur « ${code} » (${message}).`,
      offer: "Enregistrer le corps en Markdown (.md) ?",
      saveAsMarkdown: "Enregistrer sous… (.md)",
      close: "Fermer",
    },
    /** Un message par code d'erreur de l'outil de référence (repli : `refused.unknownCode`). */
    codes: {
      "marker-line": "une ligne ne peut pas commencer par « %PMD: » ; écrivez « \\%PMD: ».",
      "raw-html": "HTML interdit ; pour afficher « < », écrivez « \\< ».",
      "relative-link":
        "lien relatif ; mettez une adresse complète (https://…) ou une ancre (#titre).",
      "unknown-id": "ancre introuvable dans le document.",
      "duplicate-id": "identifiant utilisé deux fois.",
      "duplicate-definition": "définition de lien en double.",
      "unused-definition": "définition de lien inutilisée.",
      "unknown-asset": "image intégrée introuvable (« asset: »).",
      "external-image": "image externe : seules les images intégrées sont permises.",
      "bad-attribute": "attribut mal écrit ({#id .classe clé=valeur}).",
      "unclosed-directive": "directive non fermée.",
      "unclosed-fence": "bloc de code non fermé.",
      "bad-table": "tableau mal formé.",
      "too-deep": "plus de 32 niveaux imbriqués.",
      "missing-glyph": "caractère absent des polices du fichier.",
      "no-font": "pas de police pour ce style (gras, italique…).",
    },
    // E2 (0.4.0) : « Enregistrer sous » en Markdown. M1 (0.4.1) : deux listes, ce
    // qui est perdu et ce qui reste dans le corps comme texte (une liste vide n'est
    // pas affichée ; intitulés : `PMD_LOSS_HEADINGS`, N3 de la 0.4.2).
    losses: {
      title: "Enregistrer en Markdown",
      lostHeading: PMD_LOSS_HEADINGS.lost,
      keptHeading: PMD_LOSS_HEADINGS.kept,
      message: (name: string, lost: readonly string[], kept: readonly string[]) =>
        [
          `« ${name} » ne gardera que le corps.`,
          ...(lost.length > 0 ? [PMD_LOSS_HEADINGS.lost, ...lost] : []),
          ...(kept.length > 0 ? [PMD_LOSS_HEADINGS.kept, ...kept] : []),
        ].join("\n"),
      confirm: "Enregistrer",
      cancel: "Annuler",
      items: {
        assetImages: "images intégrées",
        directives: "directives et champs de formulaire",
        attributes: "attributs ({#id .classe clé=valeur})",
        style: "style",
        fonts: "polices",
        form: "valeurs du formulaire",
        comments: "commentaires",
        signature: "signature",
      },
    },
    // E3 (0.4.0) : sauvegarde automatique refusée (barre d'état, sans fenêtre).
    autoSaveRefused: (text: string) => `Sauvegarde automatique arrêtée : ${text}`,
    autoSaveRefusedShort: "fichier PMD non valide",
  },

  errors: {
    notFound: (path: string) => `Fichier introuvable : ${path}`,
    permissionDenied: (path: string) => `Accès refusé : ${path}`,
    invalidEncoding: (path: string) =>
      `Ce fichier n'est pas encodé en UTF-8 et ne peut pas être ouvert sans risque de le corrompre : ${path}`,
    invalidPath: (path: string) => `Chemin invalide : ${path}`,
    unknownDocument:
      "Ce document n'est plus associé à un fichier. Utilisez « Enregistrer sous » pour choisir où l'enregistrer.",
    recentMissing: (path: string) =>
      path === ""
        ? "Ce fichier récent n'est plus dans la liste. Rouvrez le menu « Récents »."
        : `Le fichier n'existe plus : ${path}\nIl a été retiré des fichiers récents.`,
    openInAnotherTab: (path: string) =>
      `Ce fichier est déjà ouvert dans un autre onglet : ${path}\nFermez cet onglet, ou choisissez un autre nom.`,
    appendedNameExists: (path: string) =>
      `Rien n'a été écrit : avec l'extension ajoutée, le nom devient celui d'un fichier qui existe déjà : ${path}\nChoisissez un autre nom, ou tapez ce nom complet pour remplacer ce fichier.`,
    documentNotSaved:
      "Enregistrez d'abord le document : le chemin de l'image est écrit relativement à son dossier.",
    imageTooLarge: (path: string) => `Image trop lourde (plus de 20 Mo) : ${path}`,
    notAnImage: (path: string) => `Ce fichier n'est pas une image reconnue : ${path}`,
    networkPathRefused: (path: string) =>
      `Chemin réseau refusé (une image ne doit pas déclencher d'accès réseau) : ${path}`,
    imageNotLocal: (path: string) => `Ce n'est pas une image locale : ${path}`,
    invalidExportContent: (format: string) =>
      `Export annulé : le contenu produit n'a pas la forme d'un fichier ${format.toUpperCase()}. Rien n'a été écrit.`,
    unknownDrop: "Cet élément déposé n'est plus disponible. Déposez-le de nouveau.",
    unknownPendingOpen: "Cette ouverture n'est plus disponible. Ouvrez le fichier de nouveau.",
    pmdNotPmd: (path: string) =>
      `Ce fichier .pmd n'est pas du Portable Markdown (il ne commence pas par « %PMD- ») : ${path}`,
    pmdUnsupportedVersion: (path: string, version: string) =>
      `Version de Portable Markdown non prise en charge (${version}) : Celvrite lit PMD 0.1. ${path}`,
    pmdUnreadable: (path: string, detail: string) => {
      const [code = "", line = ""] = detail.split(":");
      const reason =
        code === "bom"
          ? "il commence par une marque d'ordre des octets (BOM)"
          : code === "carriage-return"
            ? `il contient un retour chariot, ligne ${line}`
            : `structure illisible (${code}, ligne ${line})`;
      return `Ce fichier PMD ne peut pas être lu : ${reason}. ${path}`;
    },
    pmdNotSavable: (path: string) =>
      `Ce fichier PMD ne s'enregistre pas de cette façon (le corps seul remplacerait le fichier) : rien n'a été écrit. ${path}`,
    pmdPageMissing: "Cette page de l'aperçu n'est plus disponible.",
    io: (path: string, detail: string) => `Erreur de lecture/écriture sur ${path} (${detail})`,
    unknown: (detail: string) => `Erreur inattendue : ${detail}`,
    dismiss: "Fermer le message",
  },
} as const;

/**
 * Élargit les chaînes littérales (`as const`) en `string`, récursivement ; les
 * fonctions gardent exactement leurs paramètres.
 */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => R
    : T extends object
      ? { readonly [K in keyof T]: Widen<T[K]> }
      : T;

/** Forme d'un dictionnaire de traduction (mêmes clés, mêmes paramètres que `fr`). */
export type Messages = Widen<typeof fr>;
