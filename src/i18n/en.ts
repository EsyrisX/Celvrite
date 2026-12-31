/**
 * English interface texts (L2). Same shape as `fr.ts` (type `Messages`): the
 * compiler reports any missing or extra key, and any function whose parameters
 * differ. Tests check that no string is empty and that each function uses the
 * same parameters as its French counterpart.
 *
 * Terms: "Source mode" for the raw Markdown editor (CodeMirror) and "Formatted
 * mode" for the WYSIWYG editor (Milkdown), as in most Markdown editors.
 */
import type { Messages } from "./fr";

const MB = 1024 * 1024;
const mb = (size: number): string =>
  (size / MB).toLocaleString("en-US", { maximumFractionDigits: 1 });
const n = (value: number): string => value.toLocaleString("en-US");
const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

// N3 (0.4.2): headings of the losses question (PMD saved as Markdown), written once.
const PMD_LOSS_HEADINGS = {
  lost: "Lost:",
  kept: "Kept as text, with no effect:",
} as const;

export const en: Messages = {
  appName: "Celvrite",
  untitled: "Untitled",

  toolbar: {
    label: "File",
    newFile: "New",
    open: "Open",
    save: "Save",
    saveAs: "Save As",
    richMode: "Formatted mode",
    richModeTitle: "Switch between source mode and formatted mode (Ctrl+E)",
    fileGroup: "File",
    viewGroup: "Tools and view",
  },

  brand: {
    aboutTitle: "About Celvrite",
    logoAlt: "Celvrite",
    version: "Version",
    license: "License",
    licenseName: "MIT",
    repository: "Repository",
    thirdParty: "Third-party licenses: THIRD-PARTY-NOTICES.md file, installed with Celvrite.",
  },

  settings: {
    button: "Settings",
    icon: "⚙",
    buttonTitle: "Settings: language, theme, font, size, zoom, default mode",
    title: "Settings",
    language: "Language",
    languageHint: "Applied the next time Celvrite starts.",
    languages: { system: "Same as the system", fr: "Français", en: "English" },
    languageRestart: "The new language will be applied the next time Celvrite starts.",
    theme: "Theme",
    themes: { system: "Same as the system", light: "Light", dark: "Dark" },
    font: "Editor font",
    fontHint: "Fonts installed on this computer; code stays monospaced.",
    fonts: {
      system: "Sans serif (system font)",
      serif: "Serif",
      mono: "Monospace",
    },
    fontSize: "Text size (px)",
    fontSizeHint: (min: number, max: number) => `From ${String(min)} to ${String(max)} px.`,
    fontSizeInvalid: (min: number, max: number) =>
      `The text size must be a whole number from ${String(min)} to ${String(max)}.`,
    zoom: "Default zoom (%)",
    zoomHint: (min: number, max: number) =>
      `From ${String(min)} to ${String(max)}%, applied at startup and by Ctrl+0.`,
    zoomInvalid: (min: number, max: number, step: number) =>
      `The zoom must be a multiple of ${String(step)} from ${String(min)} to ${String(max)}.`,
    defaultMode: "Mode for new documents",
    defaultModeHint:
      "A large file, or one that formatted mode would not preserve faithfully, still opens in source mode.",
    modes: { raw: "Source (Markdown)", rich: "Formatted" },
    autoSave: "Auto save",
    autoSaveOff: "Off",
    autoSaveOn: "On",
    autoSaveHint:
      "Saves to the file 5 seconds after the last keystroke. Never for an untitled document, " +
      "nor when the file was changed or deleted by another program.",
    // I3 (0.5.0, D4): page size of the new PDF export.
    pdfPage: "PDF page",
    pdfPageHint: "Page size of “Export as PDF…”, applied to the next export.",
    pdfPages: { a4: "A4 (210 × 297 mm)", letter: "Letter (8.5 × 11 in)" },
    // UF2 (0.5.1, U1): same choice and same text as the first-launch question.
    updates: "Updates at startup",
    updatesNotChosen: "Not chosen yet (question at next startup)",
    invalid: "Unrecognized value.",
    save: "Save",
    cancel: "Cancel",
    reset: "Reset",
    resetDone: "Default values restored; click “Save” to keep them.",
    saveFailed:
      "Settings applied, but they could not be saved: they will be lost when Celvrite closes.",
  },

  /** UF2 and UF3 (0.5.1): updates at startup. */
  updates: {
    /** Decision 9: text approved on 30/12/2026, in the question AND in Settings. */
    explanation:
      "Celvrite can look for a new version each time it starts. It then contacts GitHub, " +
      "which sees your IP address; nothing else is sent. With automatic updates, the new " +
      "version is downloaded from GitHub and its signature is checked.",
    notifyOnlyNote:
      "When installed from a system package (.deb, .rpm, AUR) or from the MSI, Celvrite only notifies you.",
    questionTitle: "Celvrite updates",
    choiceLabel: "Each time Celvrite starts",
    choicePlaceholder: "Choose…",
    choices: {
      auto: "Update automatically",
      notify: "Only notify me",
      never: "Never check",
    },
    choose: "OK",
    later: "Later",
    chooseRequired: "Choose one of the three answers, or “Later” to decide at next startup.",
    bannerLabel: "Celvrite update",
    available: (version: string) => `Celvrite ${version} is available.`,
    reasons: {
      systemPackage: "Install it with your system's package manager.",
      msi: "Installed from the MSI, Celvrite does not update itself: download the new installer from its page.",
      unknown: "This Celvrite cannot update itself: download the new version from its page.",
    },
    ready: (version: string) => `Celvrite ${version} is downloaded and its signature checked.`,
    installRestart: "Update and restart",
    installing: "Installing…",
    openPage: "View release",
    openPageTitle: (page: string) => `Open ${page} in the browser`,
    ignore: "Skip this version",
    dismiss: "Close this message",
    installFailed: (version: string, detail: string) =>
      `Celvrite ${version} could not be installed (${detail}). Celvrite keeps running; the new ` +
      "version can be downloaded from its page.",
    installNotReady: (version: string) =>
      `Celvrite ${version} is no longer ready to install. Celvrite keeps running; the new ` +
      "version can be downloaded from its page.",
    failedShort: (version: string) => `Celvrite ${version} could not be installed.`,
    openFailed: (page: string) => `The browser could not be opened. Page address: ${page}`,
  },

  math: {
    editHintInline: "Formula: click or press Enter to edit the source",
    editHintBlock: "Block formula: click or press Enter to edit the source",
    sourceInline: "Formula source (Enter to confirm, Esc to cancel)",
    sourceBlock: "Block formula source (Ctrl+Enter to confirm, Esc to cancel)",
    empty: "Empty formula",
  },

  largeFile: {
    title: "Large file",
    message: (name: string, size: number) =>
      `“${name}” is ${mb(size)} MB. ` +
      "Opening it may take a while (about 15 seconds for 100 MB) and use a lot of memory. " +
      "Celvrite will stay in source mode. Open it anyway?",
    confirm: "Open",
    cancel: "Cancel",
  },

  watch: {
    reloaded: (name: string) =>
      `“${name}” was changed by another program: reloaded (your version had no changes).`,
    reloadedOnRequest: (name: string) =>
      `“${name}” reloaded from the file; your changes were discarded.`,
    conflictTitle: "File changed by another program",
    conflictMessage: (name: string) =>
      `The file “${name}” was changed by another program, ` +
      "and you have unsaved changes in Celvrite.",
    keep: "Keep my version",
    reload: "Reload (lose my changes)",
    later: "Decide later",
    deferred: (name: string) =>
      `“${name}”: decision postponed; you will be asked again when you return to this tab. ` +
      "No auto save until then.",
    kept: (name: string) =>
      `“${name}”: your version is kept. “Save” will replace the file changed by the other program.`,
    notReloaded: (name: string, reason: string) =>
      `“${name}” was changed by another program but could not be reloaded; ` +
      `your text is kept (marked as modified). ${reason}`,
    largeTitle: "Large file",
    largeMessage: (name: string, size: number) =>
      `“${name}” was changed by another program and is now ${mb(size)} MB. ` +
      "Reloading it may take a while and use a lot of memory. Reload it?",
    largeConfirm: "Reload",
    largeCancel: "Keep the displayed text",
    largeDeclined: (name: string) =>
      `“${name}” was not reloaded; your text is kept (marked as modified compared with the file).`,
    missing: (name: string) =>
      `The file “${name}” was deleted or renamed by another program. The text is kept; ` +
      "“Save” will create it again at its original location.",
    reappeared: (name: string) => `The file “${name}” is back, unchanged: nothing to save.`,
  },

  autoSave: {
    suspended: (name: string, reason: string) =>
      `Auto save of “${name}” failed: ${reason} ` +
      "It is suspended for this document until the next successful manual save (Ctrl+S).",
  },

  recovery: {
    title: "Recovery after an unexpected shutdown",
    message: (
      name: string,
      savedAt: number,
      state: { readonly fileChanged: boolean; readonly fileMissing: boolean },
    ) =>
      `Celvrite stopped before it could save “${name}”. ` +
      `A copy from ${new Date(savedAt).toLocaleString("en-US")} was kept.` +
      (state.fileChanged ? " Warning: the file has changed since this copy." : "") +
      (state.fileMissing ? " The file no longer exists: the copy will open as untitled." : "") +
      " Recover this copy? “Ignore” deletes it permanently; “Later” keeps it for the next startup.",
    restore: "Recover",
    ignore: "Ignore",
    later: "Later",
    postponed: (name: string) =>
      `“${name}”: copy kept; it will be offered the next time Celvrite starts.`,
    restored: (name: string) =>
      `“${name}” recovered: not saved (marked as modified). Check it, then save it.`,
    restoredChanged: (name: string) =>
      `“${name}” recovered, but the file has changed since the copy: “Save” would replace it with the copy.`,
    // E3 (0.4.0): body of a PMD file whose file has changed or disappeared.
    restoredPmdAsMarkdown: (name: string) =>
      `Body of “${name}” recovered as an untitled document: the PMD file has changed and was not touched.`,
  },

  loading: {
    failed: (what: string) =>
      `Could not load ${what}. Your documents are not affected; try again, or restart Celvrite.`,
    rawLanguage: "source mode highlighting",
    settings: "the settings panel",
    find: "search",
    insert: "the insert dialog",
    export: "export",
    pmd: "the PMD file preview",
  },

  appMenu: {
    quit: "Quit Celvrite",
  },

  drop: {
    ignored: (names: readonly string[]) =>
      `Ignored (only images and Markdown files are accepted): ${names.join(", ")}`,
    absoluteUnsaved:
      "This document has never been saved: the image is inserted with its absolute path (file:///…). Save the document first to get a relative path.",
  },

  image: {
    loading: "Loading image…",
    frame: (alt: string, reason: string) => (alt === "" ? reason : `${alt}: ${reason}`),
    reasons: {
      remote: "remote image not loaded (no network access)",
      notSaved: "save the document to display images with a relative path",
      notFound: "image not found",
      tooLarge: "image too large (over 20 MB)",
      notAnImage: "this file is not a recognized image",
      network: "network path refused",
      denied: "access denied",
      notLocal: "unsupported address",
      decode: "image format not displayed on this system",
      other: "image cannot be read",
    },
  },

  diagram: {
    editHint: "Diagram: click or press Enter to edit the source",
    source: "Diagram source (Ctrl+Enter to confirm, Esc to cancel)",
    loading: "Rendering diagram…",
    empty: "Empty diagram",
    alt: (type: string) => `${type} diagram`,
    types: {
      "flowchart-v2": "Flowchart",
      flowchart: "Flowchart",
      sequence: "Sequence",
      classDiagram: "Class",
      stateDiagram: "State",
      er: "Entity relationship",
      gantt: "Gantt",
      pie: "Pie",
      mindmap: "Mind map",
      gitGraph: "Git",
      journey: "User journey",
      timeline: "Timeline",
      quadrantChart: "Quadrant",
      xychart: "XY",
      requirement: "Requirement",
      sankey: "Sankey",
      block: "Block",
      architecture: "Architecture",
      kanban: "Kanban",
      c4: "C4",
    },
    error: {
      syntax: (line: number | null, column: number | null) =>
        line === null
          ? "Invalid diagram: syntax error."
          : `Invalid diagram: syntax error on line ${line}${column === null ? "" : `, column ${column}`}.`,
      limit: "Diagram too large to display.",
      unsupported: "Unknown diagram type.",
      other: "The diagram cannot be displayed.",
      load: "Could not load the diagram renderer.",
    },
  },

  // 0.6.0 (step 2): "Copy" button on code blocks (formatted mode, HTML export).
  codeCopy: {
    button: "Copy",
    label: "Copy code block",
    title: "Copy code block (Ctrl+Shift+C)",
    done: "Copied",
    announce: "Code block copied to the clipboard.",
    failed: "Could not copy: the clipboard is not available. Select the code and press Ctrl+C.",
    noBlock: "Copy code block: put the cursor in a code block, in formatted mode.",
    exportLabel: "Copy code",
  },

  focus: {
    button: "Focus",
    title: "Focus mode: only the text stays visible (Ctrl+Shift+F; Esc to exit)",
    entered: "Focus mode. To exit: Esc or Ctrl+Shift+F.",
  },

  find: {
    label: "Find and replace",
    open: "Find",
    openTitle: "Find (Ctrl+F); replace: Ctrl+H",
    find: "Find",
    findPlaceholder: "Find",
    replace: "Replace with",
    replacePlaceholder: "Replace with",
    caseSensitive: "Match case",
    wholeWord: "Whole word",
    wholeWordGlyph: "Word",
    regex: "Regular expression (search on Enter)",
    regexUnavailable: "Regular expressions: source mode only",
    previous: "Previous (Shift+Enter)",
    next: "Next (Enter)",
    close: "Close search (Esc)",
    replaceOne: "Replace",
    replaceAll: "Replace all",
    replaceAllTitle: "Replace all (a single undo)",
    noResult: "No results",
    pressEnter: "Press Enter to search",
    unavailable: "Search unavailable",
    invalidRegex: (detail: string) => `Invalid regular expression: ${detail}`,
    count: (current: number | null, total: number, capped: boolean) => {
      const all = capped ? `${n(total)}+` : n(total);
      if (current !== null) return `${n(current)} of ${all}`;
      return `${all} ${total === 1 && !capped ? "result" : "results"}`;
    },
    replaced: (count: number) =>
      count === 0
        ? "No replacements"
        : `${n(count)} ${plural(count, "replacement", "replacements")}`,
  },

  status: {
    label: "Status bar",
    counts: (words: number, characters: number) =>
      `${n(words)} ${plural(words, "word", "words")}, ${n(characters)} ${plural(characters, "character", "characters")}`,
    position: (line: number, column: number) => `Line ${n(line)}, column ${n(column)}`,
    utf8: "UTF-8",
    utf8Bom: "UTF-8 with BOM",
    eolLf: "LF",
    eolCrlf: "CRLF",
    eolMixed: "mixed",
    eolMixedTitle:
      "The file mixes LF and CRLF: it will be made consistent (most common style) on the next save.",
    modeRaw: "Source",
    modeRich: "Formatted",
    loneCr: "Lone CRs: converted to LF on the next save",
  },

  recent: {
    button: "Recent",
    title: "Recent files",
    empty: "No recent files",
  },

  tabs: {
    label: "Open documents",
    new: "New tab",
    close: (name: string) => `Close ${name}`,
    modified: (name: string) => `${name}, modified`,
  },

  format: {
    label: "Formatting",
    undo: "Undo",
    redo: "Redo",
    headingMenu: "Paragraph style",
    paragraph: "Paragraph",
    heading: (level: number) => `Heading ${level}`,
    bold: "Bold",
    italic: "Italic",
    strikethrough: "Strikethrough",
    inlineCode: "Inline code",
    bulletList: "Bulleted list",
    orderedList: "Numbered list",
    taskList: "Task list",
    blockquote: "Quote",
    codeBlock: "Code block",
    horizontalRule: "Horizontal rule",
    link: "Link",
    image: "Image",
    table: "Table",
    tableAddRow: "Add a row below the current row",
    tableAddColumn: "Add a column to the right of the current column",
    tableDeleteRow: "Delete the current row",
    tableDeleteColumn: "Delete the current column",
    tableAlignLeft: "Align column left",
    tableAlignCenter: "Center column",
    tableAlignRight: "Align column right",
    mathInline: "Inline formula",
    mathBlock: "Block formula",
    mermaid: "Mermaid diagram",
    groups: {
      history: "Undo and redo",
      headings: "Headings",
      text: "Text formatting",
      blocks: "Lists and blocks",
      insert: "Insert",
      table: "Table commands",
      math: "Formula and diagram",
    },
    unavailable: {
      onlyRich: "Available in formatted mode",
      onlyRaw: "Available in source mode",
      nothingToUndo: "Nothing to undo",
      nothingToRedo: "Nothing to redo",
      notInTable: "Place the cursor in a table",
      readOnlyPmd: "This PMD file is read-only (comments or signature)",
      imageInPmd: "Images cannot be added to a PMD file",
      pmdPreview: "Preview: switch to source mode (Ctrl+E) to edit the body",
      richOnlyPmd: "Available in formatted mode, not yet for a PMD file",
    },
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
    shortcuts: {
      undo: "Ctrl+Z",
      redo: "Ctrl+Y",
      bold: "Ctrl+B",
      italic: "Ctrl+I",
      link: "Ctrl+K",
      tableAddRow: "Ctrl+Shift+Enter",
      tableDeleteRow: "Ctrl+Shift+Backspace",
      tableAddColumn: "Ctrl+Alt+Enter",
      tableDeleteColumn: "Ctrl+Alt+Backspace",
    },
  },

  export: {
    button: "Export",
    buttonTitle: "Export the document (HTML, PDF, PMD)",
    menuLabel: "Export the document",
    html: "Export as HTML…",
    // I1 (0.5.0, D1): new PDF (pmd-layout), on the three systems.
    pdf: "Export as PDF…",
    /** I1 (0.5.0, D1): former printing, Windows only. */
    print: "Print…",
    // X1 (0.4.0): faithful PDF of a PMD file (written directly, no printing).
    pdfPmd: "Export as PDF…",
    pdfPmdDialogTitle: "Export as PDF",
    pmd: "Export as PMD 0.1 (draft)…",
    pmdDialogTitle: "Export as PMD 0.1 (draft)",
    pmdFilter: "PMD 0.1 (draft)",
    htmlDialogTitle: "Export as HTML",
    htmlFilter: "Web page (HTML)",
    pdfFilter: "PDF document",
    preparing: "Preparing the export…",
    done: (path: string) => `Exported: ${path}`,
    // I1 (0.5.0): printing only exists on Windows now.
    printOpened: "Print window opened: choose a printer, or “Microsoft Print to PDF” to get a PDF.",
    printFailed:
      "The print window cannot be opened on this system. Export as HTML, then print the page from a web browser.",
    failed: (detail: string) => `Export failed: ${detail}`,
    /** I1 (0.5.0): new PDF export refused by the layout (code and message of the tool). */
    pdfLayoutRefused: (code: string, message: string) =>
      `PDF export refused, nothing was written: the layout of the document failed (${code}: ${message}).`,
    /** I4 (0.5.0, D3): new PDF export refused, characters missing from the fonts. */
    pdfMissingGlyphs: (list: string, others: number) =>
      `PDF export refused, nothing was written: these characters are missing from the fonts of the PDF: ${list}${others > 0 ? ` and ${others} other${others > 1 ? "s" : ""}` : ""}.`,
    /** I4 (0.5.0, D3): right-to-left text (`list` empty: characters unknown). */
    pdfRightToLeft: (list: string, others: number) =>
      `PDF export refused, nothing was written: right-to-left text (Hebrew, Arabic…) is not supported by the PDF layout yet${list === "" ? "" : ` (${list}${others > 0 ? ` and ${others} other${others > 1 ? "s" : ""}` : ""})`}.`,
    /** I4 (0.5.0): nesting beyond the limit of the layout. */
    pdfTooDeep: (depth: number, limit: number) =>
      `PDF export refused, nothing was written: the document nests ${depth} levels of quotes or lists, and the PDF layout accepts at most ${limit}. Reduce the nesting to export.`,
    /** I4 (0.5.0, D3): refusal on Windows, with “Print…”. */
    pdfRefusedTitle: "PDF export refused",
    pdfRefusedPrint:
      "“Print…” can still produce this document through the print window (choose “Microsoft Print to PDF”).",
    close: "Close",
    pmdTooDeep: (depth: number, limit: number) =>
      `PMD export refused: the document nests ${depth} levels of quotes or lists, and the PMD format allows at most ${limit} levels. Reduce the nesting to export.`,
    pmdMissingGlyphs: (list: string, others: number) =>
      `PMD export refused: these characters are missing from the fonts embedded in the file, which would be unreadable: ${list}${others > 0 ? ` and ${others} other${others > 1 ? "s" : ""}` : ""}.`,
    lossesTitle: "Export: elements lost or changed",
    /** I2 (0.5.0, D2): losses question of the new PDF export (same list as PMD). */
    pdfLossesTitle: "PDF export: elements lost or changed",
    /** Complement of step 4 (0.5.0): on Windows, what “Print…” keeps. */
    pdfLossesPrintKeeps:
      "“Print…” keeps formulas, diagrams and code colors (print window, “Microsoft Print to PDF”).",
    lossesIntro: "In this format, these elements will be lost or changed:",
    lossesConfirm: "Export anyway",
    lossesCancel: "Cancel",
    losses: {
      rawHtml: (count: number) => `Raw HTML (${count}): shown as text, never interpreted`,
      frontMatter: "Metadata header (front matter): shown as text",
      wikiLinks: (count: number) => `Wiki links [[…]] (${count}): plain text, without a link`,
      remoteImage: (count: number) =>
        `Remote images (${count}): replaced by their alternative text (no remote resources)`,
      unsavedImage: (count: number) =>
        `Images with a relative path (${count}): the document was never saved, replaced by their alternative text`,
      unreadableImage: (count: number) =>
        `Unreadable images (${count}): missing, too large, refused or not images; replaced by their alternative text`,
      unsupportedImage: (count: number) =>
        `Images with an unsupported kind of address (${count}): replaced by their alternative text`,
      diagramError: (count: number) => `Invalid diagrams (${count}): exported as source code`,
      unsafeLink: (count: number) =>
        `Refused links (${count}): address not allowed (javascript:, data:…), text kept without the link`,
      relativeLink: (count: number) =>
        `Relative links (${count}): no destination in the exported file`,
      frontMatterDropped: (count: number) =>
        `Metadata header entries not kept (${count}): only title, author, date and keywords go into the file`,
      unknownAnchor: (count: number) =>
        `Links to an anchor missing from the document (${count}): text kept without the link`,
      imageFormat: (count: number) =>
        `Images in a format that is not accepted (${count}): GIF, WebP, BMP, ICO, AVIF or SVG without dimensions; replaced by their alternative text`,
      svgNotDrawn: (count: number) =>
        `SVG images with text, a gradient, a pattern or an effect (${count}): replaced by their alternative text`,
      math: (count: number) => `Formulas (${count}): kept as source text, not rendered`,
      diagram: (count: number) => `Diagrams (${count}): kept as source code, not rendered`,
      codeColors: (count: number) =>
        `Code highlighting (${count} blocks): the code is kept, without colors`,
      footnotes: (count: number) =>
        `Footnotes (${count}): written at the end of the document, [1] references linked to their note`,
      // X2 (0.4.0): HTML export of a PMD file.
      pmdAssetImages: "Images embedded in the PMD file: not exported",
      pmdDirectives: "Directives and form fields: kept as text",
      pmdAttributes: "Attributes ({#id .class}): kept as text",
      pmdStyle: "Style of the PMD file: replaced by the HTML page style",
      pmdFonts: "Fonts of the PMD file: not embedded",
      pmdForm: "Form values: not exported",
      pmdComments: "Comments: not exported",
      pmdSignature: "Signature: not exported",
    },
    imageNoAlt: "image",
    missingImage: (alt: string) => `[${alt}]`,
    diagramAlt: (type: string) => `Diagram (${type})`,
    footnotes: "Notes",
    footnoteBack: "Back to the text",
    untitled: "Untitled",
  },

  insert: {
    ok: "Insert",
    cancel: "Cancel",
    linkTitle: "Insert a link",
    linkUrl: "Address",
    linkUrlHint: "https://…, mailto:…, relative path (notes/page.md) or anchor (#heading)",
    linkText: "Displayed text",
    linkTextHint: "Optional: if empty, the selected text (or the address) is used",
    imageTitle: "Insert an image",
    imageUrl: "Image address or path",
    imageAlt: "Alternative text",
    imageAltHint: "Describes the image for screen readers",
    imageChoose: "Choose a file…",
    imageAbsolute:
      "The image is on another drive: its absolute path (file:///…) is used. The document cannot be moved to another computer without breaking this link.",
    imageLocalNote:
      "In formatted mode, local images are displayed if the document is saved (relative paths); remote images are never loaded.",
    codeTitle: "Insert a code block",
    codeLanguage: "Language",
    codeLanguageHint: "Optional: pick from the list or type a name (letters, digits, + # . _ -)",
    tableTitle: "Insert a table",
    tableRows: "Rows (below the header)",
    tableColumns: "Columns",
    errors: {
      empty: "Enter an address.",
      forbiddenScheme:
        "Address refused: javascript:, vbscript: and data: links can run code once the document is converted to HTML.",
      unknownScheme:
        "Address refused: only http:, https:, mailto:, relative paths and anchors (#…) are accepted. For a local image, use “Choose a file…”.",
      invalidCharacters: "The address contains forbidden characters (< > or a line break).",
      unverifiableEncoding:
        "Address refused: before the scheme, it contains an HTML entity (&name;) that Celvrite cannot check. Write the address in plain text.",
      invalidLanguage:
        "Invalid language name: only letters, digits and + # . _ - are allowed (a backtick or a space would break the block).",
      rows: (min: number, max: number) => `Number of rows: a whole number from ${min} to ${max}.`,
      columns: (min: number, max: number) =>
        `Number of columns: a whole number from ${min} to ${max}.`,
    },
  },

  zoom: {
    level: (percent: number) => `Zoom: ${percent}%`,
  },

  mode: {
    loading: "Loading formatted mode…",
    loadFailed: "Could not load formatted mode. The document stays in source mode.",
    warningTitle: "Switch to formatted mode?",
    warningIntro:
      "This document contains elements that formatted mode does not preserve faithfully if you edit it:",
    warningOutro:
      "As long as you change nothing in formatted mode, the file stays exactly the same.",
    continue: "Switch to formatted mode",
    stayRaw: "Stay in source mode",
    openedInRaw:
      "Document opened in source mode, because formatted mode is not recommended for it:",
    tooLarge: (sizeKb: number) =>
      `the document is large (${n(sizeKb)} KB of text): formatted mode may be slow above 100 KB of text (102,400 characters; the size on disk may be a little larger)`,
    risks: {
      frontMatter: "the metadata header (front matter) would be destroyed",
      referenceLinks:
        "reference links would be converted to regular links and their definitions removed",
      wikiLinks:
        "wiki links [[...]] (Obsidian, etc.) would be escaped as \\[\\[...]] and would no longer work",
      rawHtml: "raw HTML is kept but shown as code, without formatting",
    },
  },

  editor: {
    rawLabel: "Markdown editor (source mode)",
    richLabel: "Markdown editor (formatted mode)",
  },

  dialogs: {
    openTitle: "Open a document (Markdown or PMD)",
    saveAsTitle: "Save As",
    markdownFilter: "Markdown files",
    documentsFilter: "Documents (Markdown, PMD)",
    pmdFilter: "Portable Markdown (PMD)",
    unsavedTitle: "Unsaved changes",
    unsavedMessage: (fileName: string) => `Do you want to save the changes made to “${fileName}”?`,
    unsavedSave: "Save",
    unsavedDiscard: "Don't save",
    unsavedCancel: "Cancel",
    unsavedManyMessage: (fileNames: readonly string[]) =>
      `${String(fileNames.length)} documents have unsaved changes:\n${fileNames.map((name) => `• ${name}`).join("\n")}\n\nSave them before closing?`,
    unsavedSaveAll: "Save all",
    unsavedDiscardAll: "Don't save any",
    chooseImageTitle: "Choose an image",
    imageFilter: "Images",
  },

  // 0.4.0 (V2): Portable Markdown files opened in Celvrite.
  pmd: {
    badge: "PMD",
    badgeTitle: "Portable Markdown document",
    statusPreview: "PMD, preview",
    statusRaw: "PMD, source mode",
    previewButton: "Preview",
    previewButtonTitle: "Back to the page preview (Ctrl+E)",
    rawButton: "Source",
    rawButtonTitle: "Show the body of the file in source mode (Ctrl+E)",
    previewLabel: "Page preview",
    pageAlt: (page: number, count: number) => `Page ${String(page)} of ${String(count)}`,
    pageNumber: (page: number, count: number) => `${String(page)} / ${String(count)}`,
    previewUnsaved: "Unsaved changes.",
    notInteractive: "Faithful preview, page by page: links and form fields are not clickable.",
    pageFailed: (page: number) => `Page ${String(page)} could not be displayed.`,
    readOnlyComments:
      "Read-only: this file has comments attached to lines of the body; editing it would move them.",
    readOnlySignature: "Read-only: this file is signed; editing it would break the signature.",
    errorsTitle: "This PMD file is not valid:",
    problem: (line: number | null, message: string, code: string) =>
      line === null
        ? `outside the body: ${message} (${code})`
        : `line ${String(line)}: ${message} (${code})`,
    more: (count: number) => (count === 1 ? "and 1 more" : `and ${String(count)} more`),
    previewUnavailable: {
      invalid: "No preview: the file is not valid.",
      layout: "No preview: this file cannot be laid out.",
      staleLayout: "No preview: the layout recorded in the file no longer matches its content.",
      refused: "No preview: the file cannot be read.",
    },
    noImages: "Images cannot be added to a PMD file.",
    exportDisabled: "This document is already a PMD file",
    // I1 (0.5.0): “Print…” (Windows) would print the body as Markdown.
    printDisabled: "For a PMD file, use “Export as PDF…” (faithful rendering of the file)",
    // E1 (0.4.0): saving a PMD file.
    saveReadOnly: "Save: read-only PMD file",
    refused: {
      dialogTitle: "Save refused",
      title: "Save refused, nothing written: the PMD file would not be valid.",
      readOnly: "Save refused, nothing written: read-only PMD file.",
      layoutNotRecorded: "Save refused, nothing written: the layout could not be recorded again.",
      diskNotPmd:
        "Save refused, nothing written: on disk, the file is no longer readable PMD. Use “Save as”.",
      line: (line: number, text: string) => `Line ${String(line)}: ${text}`,
      outside: (text: string) => `Outside the body: ${text}`,
      unknownCode: (code: string, message: string) => `error “${code}” (${message}).`,
      offer: "Save the body as Markdown (.md)?",
      saveAsMarkdown: "Save as… (.md)",
      close: "Close",
    },
    /** One message per error code of the reference tool (fallback: `refused.unknownCode`). */
    codes: {
      "marker-line": "a line cannot start with “%PMD:”; write “\\%PMD:”.",
      "raw-html": "HTML not allowed; to show “<”, write “\\<”.",
      "relative-link": "relative link; use a full address (https://…) or an anchor (#heading).",
      "unknown-id": "anchor not found in the document.",
      "duplicate-id": "identifier used twice.",
      "duplicate-definition": "duplicate link definition.",
      "unused-definition": "unused link definition.",
      "unknown-asset": "embedded image not found (“asset:”).",
      "external-image": "external image: only embedded images are allowed.",
      "bad-attribute": "badly written attribute ({#id .class key=value}).",
      "unclosed-directive": "unclosed directive.",
      "unclosed-fence": "unclosed code block.",
      "bad-table": "badly formed table.",
      "too-deep": "more than 32 nested levels.",
      "missing-glyph": "character missing from the file's fonts.",
      "no-font": "no font for this style (bold, italic…).",
    },
    // E2 (0.4.0): “Save as” Markdown. M1 (0.4.1): what is lost, and what stays in
    // the body as text.
    losses: {
      title: "Save as Markdown",
      lostHeading: PMD_LOSS_HEADINGS.lost,
      keptHeading: PMD_LOSS_HEADINGS.kept,
      message: (name: string, lost: readonly string[], kept: readonly string[]) =>
        [
          `“${name}” will keep only the body.`,
          ...(lost.length > 0 ? [PMD_LOSS_HEADINGS.lost, ...lost] : []),
          ...(kept.length > 0 ? [PMD_LOSS_HEADINGS.kept, ...kept] : []),
        ].join("\n"),
      confirm: "Save",
      cancel: "Cancel",
      items: {
        assetImages: "embedded images",
        directives: "directives and form fields",
        attributes: "attributes ({#id .class key=value})",
        style: "style",
        fonts: "fonts",
        form: "form values",
        comments: "comments",
        signature: "signature",
      },
    },
    // E3 (0.4.0): auto save refused (status bar, no dialog).
    autoSaveRefused: (text: string) => `Auto save stopped: ${text}`,
    autoSaveRefusedShort: "PMD file not valid",
  },

  errors: {
    notFound: (path: string) => `File not found: ${path}`,
    permissionDenied: (path: string) => `Access denied: ${path}`,
    invalidEncoding: (path: string) =>
      `This file is not UTF-8 encoded and cannot be opened without risking corrupting it: ${path}`,
    invalidPath: (path: string) => `Invalid path: ${path}`,
    unknownDocument:
      "This document is no longer linked to a file. Use “Save As” to choose where to save it.",
    recentMissing: (path: string) =>
      path === ""
        ? "This recent file is no longer in the list. Open the “Recent” menu again."
        : `The file no longer exists: ${path}\nIt was removed from the recent files.`,
    openInAnotherTab: (path: string) =>
      `This file is already open in another tab: ${path}\nClose that tab, or choose another name.`,
    appendedNameExists: (path: string) =>
      `Nothing was written: with the extension added, the name is that of a file that already exists: ${path}\nChoose another name, or type this full name to replace that file.`,
    documentNotSaved: "Save the document first: the image path is written relative to its folder.",
    imageTooLarge: (path: string) => `Image too large (over 20 MB): ${path}`,
    notAnImage: (path: string) => `This file is not a recognized image: ${path}`,
    networkPathRefused: (path: string) =>
      `Network path refused (an image must not cause network access): ${path}`,
    imageNotLocal: (path: string) => `This is not a local image: ${path}`,
    invalidExportContent: (format: string) =>
      `Export canceled: the content produced is not a valid ${format.toUpperCase()} file. Nothing was written.`,
    unknownDrop: "This dropped item is no longer available. Drop it again.",
    unknownPendingOpen: "This open request is no longer available. Open the file again.",
    io: (path: string, detail: string) => `Read/write error on ${path} (${detail})`,
    pmdNotPmd: (path: string) =>
      `This .pmd file is not Portable Markdown (it does not start with “%PMD-”): ${path}`,
    pmdUnsupportedVersion: (path: string, version: string) =>
      `Unsupported Portable Markdown version (${version}): Celvrite reads PMD 0.1. ${path}`,
    pmdUnreadable: (path: string, detail: string) => {
      const [code = "", line = ""] = detail.split(":");
      const reason =
        code === "bom"
          ? "it starts with a byte order mark (BOM)"
          : code === "carriage-return"
            ? `it contains a carriage return, line ${line}`
            : `unreadable structure (${code}, line ${line})`;
      return `This PMD file cannot be read: ${reason}. ${path}`;
    },
    pmdNotSavable: (path: string) =>
      `This PMD file is not saved this way (the body alone would replace the file): nothing was written. ${path}`,
    pmdPageMissing: "This preview page is no longer available.",
    unknown: (detail: string) => `Unexpected error: ${detail}`,
    dismiss: "Close the message",
  },
};
