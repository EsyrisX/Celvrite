/**
 * Point d'entrée : construit l'interface et relie les modules entre eux.
 *
 * Milkdown (mode formaté) n'est PAS importé ici : il est chargé par `import()`
 * au premier passage en mode formaté (voir `loadRichEditor`), pour garder un
 * démarrage rapide. `scripts/check-bundle.mjs` vérifie que le paquet initial ne
 * le contient pas.
 */
// 4.12 : PREMIER import, donc premier module évalué : le thème est posé avant
// que la moindre partie de l'interface n'existe (voir theme-boot.ts).
import { bootSettings, theme } from "./theme-boot";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { createRawEditor } from "./editor/raw";
import { loadRawLanguage } from "./editor/raw-language-loader";
import type { EditorAdapter } from "./editor/types";
import { matchShortcut, type CommandId } from "./commands/shortcuts";
import { installReloadGuard } from "./commands/reload-guard";
import {
  tauriAppMenuApi,
  tauriChoiceApi,
  tauriDialogApi,
  tauriDropApi,
  tauriExportApi,
  tauriFileApi,
  tauriImageApi,
  tauriLargeFileApi,
  tauriLaunchApi,
  tauriPmdApi,
  tauriPmdExportApi,
  tauriMarkdownPdfApi,
  tauriPmdFileApi,
  tauriRecentApi,
  tauriRecoveryApi,
  tauriUpdateApi,
  tauriWatchApi,
} from "./ipc";
import { handleDrop } from "./commands/drop";
import type { ExportController } from "./commands/export";
import type { ExportFormatId } from "./export/types";
import { EXPORT_FORMATS, loadExportFormat } from "./export/formats";
import { currentPlatform } from "./platform";
import { createBrandMark } from "./ui/brand";
import { createExportMenu } from "./ui/export-menu";
import { displayName } from "./ui/title";
import { createLaunchHandler } from "./commands/launch";
import { installDropGuard } from "./commands/drop-guard";
import { DialogQueue, queuedChoiceApi, queuedDialogApi, queuedFileApi } from "./ipc/queue";
import { tauriLogger } from "./ipc/log";
import { ImageCache } from "./state/images";
import { SharedRich } from "./state/session";
import { clearInfoOnTabChange, createTabFactory } from "./state/tab-factory";
import { Workspace, type Tab } from "./state/workspace";
import { FileWatcher } from "./state/file-watch";
import { RecoveryWriter, restoreAfterCrash } from "./state/recovery";
import { AutoSaver } from "./state/auto-save";
import { ActiveTabTarget, followActiveDocument } from "./state/active-tab";
import { t } from "./i18n";
import { windowTitle } from "./ui/title";
import { createNotifier } from "./ui/notify";
import { createFormatToolbar } from "./ui/format-toolbar";
import { isDialogOpen } from "./ui/dialog";
import { createZoom } from "./ui/zoom";
import {
  browserStorage,
  loadIgnoredUpdate,
  saveIgnoredUpdate,
  saveSettings,
  type Settings,
} from "./settings";
import { UpdateController } from "./state/updates";
import { createUpdateBanner } from "./ui/update-banner";
import { askUpdateChoice } from "./ui/update-consent";
import { applyEditorAppearance } from "./ui/appearance";
import { createTabBar } from "./ui/tab-bar";
import { createRecentMenu } from "./ui/recent-menu";
import { createStatusBar } from "./ui/status-bar";
import { createLazyFindPanel, createLazyInsertDialogs } from "./ui/lazy-ui";
import { lazyModule } from "./ui/lazy";
import { revealWindow, syncNativeTheme, type NativeWindow } from "./ui/native-window";
import { createFocusMode, installEscapeHandler } from "./ui/focus-mode";
import { createPmdUi, showBodyForFind } from "./ui/pmd-ui";
import "./styles/main.css";

function button(label: string, title: string, onClick: () => void): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "ml-btn";
  el.textContent = label;
  // Accessibilité : nom explicite + infobulle indiquant le raccourci.
  el.setAttribute("aria-label", label);
  el.title = title;
  el.addEventListener("click", onClick);
  return el;
}

/** Champ de formulaire (hors éditeurs, qui sont des zones `contenteditable`). */
function isFormField(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

function main(): void {
  // R1 : avant tout le reste (voir reload-guard.ts) : F5 / Ctrl+R ne doivent
  // jamais recharger la page et perdre les documents non enregistrés.
  installReloadGuard(window);
  // 5.6 : un dépôt (fichier, lien, texte) ne remplace jamais la page.
  installDropGuard(window);
  // P4 : le langage Markdown du mode brut est dans un fichier à part ; il est chargé
  // avant de créer les éditeurs (fenêtre encore masquée), pour que la coloration et
  // les raccourcis soient ceux d'avant dès la première frappe.
  void startInterface();
}

async function startInterface(): Promise<void> {
  const rawLanguageLoaded = await loadRawLanguage().then(
    () => true,
    (error: unknown) => {
      tauriLogger("chargement.échec", { module: "langage du mode brut", détail: String(error) });
      return false;
    },
  );

  const root = document.getElementById("app");
  if (!root) throw new Error("#app introuvable");

  const toolbar = document.createElement("div");
  toolbar.className = "ml-toolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", t.toolbar.label);

  const editorHost = document.createElement("main");
  editorHost.className = "ml-editor";

  const notices = document.createElement("div");
  notices.className = "ml-notices";

  root.append(toolbar, editorHost, notices);

  const notify = createNotifier(notices);
  if (!rawLanguageLoaded) notify(t.loading.failed(t.loading.rawLanguage), "error");
  // Modifiés par le panneau de paramètres (4.14) ; lus à chaque nouvel onglet.
  let settings: Settings = bootSettings;

  // Chargement différé : Vite place `editor/rich` (Milkdown + ProseMirror + son
  // CSS) dans des fichiers séparés, téléchargés seulement à cet appel.
  const loadRichEditor = async (): Promise<EditorAdapter> => {
    const { createRichEditor } = await import("./editor/rich");
    return createRichEditor(editorHost, {
      // 0.6.0 (étape 2) : presse-papiers absent ou refusé (WebKitGTK, WKWebView à
      // vérifier) : message clair, et la raison au journal (jamais le texte copié).
      onCopyFailed: (reason) => {
        tauriLogger("copie.échec", { raison: reason });
        notify(t.codeCopy.failed, "error");
      },
      // 5.5 : un seul Milkdown pour tous les onglets ; une image est demandée au
      // cache de l'onglet ACTIF au moment où sa vue est créée. `Workspace` change
      // d'onglet actif AVANT de prêter l'éditeur (`activate`), donc le bon document.
      images: {
        load: (target) => workspace.active.images.load(target),
        scope: () => workspace.active.images.scope(),
        // Cache vidé (chemin changé), ou autre onglet affiché : l'éditeur partagé
        // peut garder une vue d'image dont la cible s'écrit pareil (même texte dans
        // les deux onglets). Vérifié une tâche plus tard, une fois le contenu de
        // l'onglet affiché en place.
        onScopeChange: (listener) => {
          const offClear = ImageCache.onAnyClear(listener);
          const offTabs = workspace.onChange(() => setTimeout(listener, 0));
          return () => {
            offClear();
            offTabs();
          };
        },
      },
    });
  };

  const status = document.createElement("span");
  status.className = "ml-status";
  status.setAttribute("role", "status");

  const modeButton = button(t.toolbar.richMode, t.toolbar.richModeTitle, () => {
    run["view.toggleMode"]();
  });
  modeButton.classList.add("ml-btn--toggle", "ml-btn--mode");

  const onLoading = (loading: boolean): void => {
    modeButton.disabled = loading;
    modeButton.setAttribute("aria-busy", String(loading));
    status.textContent = loading ? t.mode.loading : "";
  };
  const notifyError = (message: string): void => {
    notify(message, "error");
  };
  /** P2 : échec du chargement d'une partie de l'interface : message et journal. */
  const loadFailed =
    (what: string) =>
    (error: unknown): void => {
      tauriLogger("chargement.échec", { module: what, détail: String(error) });
      notifyError(t.loading.failed(what));
    };

  // Dialogues natifs un à la fois, quel que soit l'onglet qui les demande.
  const queue = new DialogQueue();
  const fileApi = queuedFileApi(tauriFileApi, queue);
  const dialogApi = queuedDialogApi(tauriDialogApi, queue);
  const choiceApi = queuedChoiceApi(tauriChoiceApi, queue);

  // Un seul Milkdown pour tous les onglets, prêté à l'onglet actif (phase 4).
  const sharedRich = new SharedRich(loadRichEditor);

  // Un seul câblage des onglets, partagé avec les tests (G3, state/tab-factory.ts).
  const createTab = createTabFactory({
    shared: sharedRich,
    files: fileApi,
    pmdFiles: tauriPmdFileApi,
    dialogs: dialogApi,
    createRaw: () => createRawEditor(editorHost),
    notify,
    notifyError,
    clearInfo: () => {
      notify.clearInfo();
    },
    onLoading,
    log: tauriLogger,
    readImage: (docId, target) => tauriImageApi.readImage(docId, target),
  });

  // 6.1 : la fenêtre est créée masquée. Un fichier reçu au démarrage est lu et
  // affiché pendant ce temps (décision de mode G2) ; seule une QUESTION (gros
  // fichier, 6.3) attend que la fenêtre soit visible, pour ne jamais rattacher un
  // dialogue à une fenêtre masquée.
  let markRevealed = (): void => undefined;
  const revealed = new Promise<void>((resolve) => {
    markRevealed = resolve;
  });

  const workspace = new Workspace({
    createTab,
    releaseDocument: (docId) => {
      tauriFileApi.release(docId).catch(() => undefined);
    },
    api: fileApi,
    recent: tauriRecentApi,
    drops: { open: (dropId) => tauriDropApi.openDropped(dropId) },
    largeFiles: {
      confirm: async (name, size) => {
        await revealed;
        return dialogApi.confirm({
          title: t.largeFile.title,
          message: t.largeFile.message(name, size),
          confirm: t.largeFile.confirm,
          cancel: t.largeFile.cancel,
        });
      },
      open: (token) => tauriLargeFileApi.open(token),
    },
    launches: { open: (id) => tauriLaunchApi.open(id) },
    notifyError,
    defaultMode: () => settings.defaultMode,
    log: tauriLogger,
  });
  clearInfoOnTabChange(workspace, () => {
    notify.clearInfo();
  });
  // 6.7 : fichiers modifiés, supprimés ou renommés par un autre programme.
  const fileWatcher = new FileWatcher({
    workspace,
    api: tauriWatchApi,
    choose: async (text) => {
      await revealed;
      return choiceApi.choose(text);
    },
    confirmLarge: async (name, size) => {
      await revealed;
      return dialogApi.confirm({
        title: t.watch.largeTitle,
        message: t.watch.largeMessage(name, size),
        confirm: t.watch.largeConfirm,
        cancel: t.watch.largeCancel,
      });
    },
    notify,
    hasFocus: () => document.hasFocus(),
    log: tauriLogger,
  });
  void tauriWatchApi.onChanged((docIds) => {
    fileWatcher.onChanged(docIds);
  });
  // 6.8 : copies de récupération des documents modifiés (dossier de données).
  new RecoveryWriter({ workspace, api: tauriRecoveryApi, log: tauriLogger });
  // 6.9 : sauvegarde automatique dans le fichier (réglage, désactivé par défaut).
  // 0.4.0 : jamais pour un document PMD (son enregistrement arrive à l'étape 4).
  const autoSaver = new AutoSaver({
    workspace,
    enabled: () => settings.autoSave,
    // E3 (0.4.0) : un PMD aussi (même vérification que Ctrl+S ; un refus l'arrête).
    blocked: (tab) => fileWatcher.blocksAutoSave(tab),
    notify,
    log: tauriLogger,
  });
  tauriLogger("démarrage.réglages", {
    defaultMode: settings.defaultMode,
    theme: settings.theme,
    font: settings.font,
    fontSize: settings.fontSize,
    zoom: settings.zoom,
    autoSave: settings.autoSave,
    pdfPage: settings.pdfPage,
    storage: browserStorage() !== null,
  });

  const recentMenu = createRecentMenu({
    api: tauriRecentApi,
    onOpen: (id) => {
      void workspace.openRecent(id).then(() => {
        target.focus();
      });
    },
  });
  const active = (): Tab => workspace.active;
  const target = new ActiveTabTarget(workspace);

  // 6.11 : export (HTML, PDF). Lecture seule du document de l'onglet actif ; le
  // rendu n'est chargé qu'au premier export.
  // P2 : le contrôleur d'export et le cadre d'impression sont chargés au premier choix
  // d'un format. Le menu reste dans le paquet initial : son bouton garde sa place dans
  // la barre et s'ouvre sans attente.
  const exportModules = lazyModule(
    () => Promise.all([import("./commands/export"), import("./export/print-frame")]),
    loadFailed(t.loading.export),
  );
  let exporter: ExportController | null = null;
  let exportLoading = false;
  /** R2 (0.3.0) : indicateur d'attente de l'export (barre d'état, bouton du menu). */
  const exportBusy = (state: "preparing" | "waiting" | "idle"): void => {
    exportMenu.setBusy(state !== "idle");
    if (state === "preparing") status.textContent = t.export.preparing;
    else if (status.textContent === t.export.preparing) status.textContent = "";
  };
  const runExport = async (id: ExportFormatId): Promise<void> => {
    // Un second choix pendant le chargement ne lance pas un second export (une fois
    // chargé, le contrôleur n'en lance qu'un à la fois).
    if (exportLoading) return;
    exportLoading = true;
    exportBusy("preparing");
    const loaded = await exportModules.load();
    exportLoading = false;
    if (!loaded) {
      exportBusy("idle");
      return;
    }
    const [{ ExportController: Controller }, { printHtml }] = loaded;
    exporter ??= new Controller({
      document: () => {
        const tab = active();
        return {
          markdown: () => tab.session.getMarkdown(),
          name: () => displayName(tab.store.state),
          docId: () => tab.store.state.docId,
          pmd: () => tab.store.state.pmd !== null,
        };
      },
      loadFormat: loadExportFormat,
      services: {
        readImage: (docId, target) => tauriImageApi.readImage(docId, target),
        checkPdf: (pmd) => tauriMarkdownPdfApi.check(pmd),
        // I3 (0.5.0) : relu à chaque export (un changement vaut pour le suivant).
        pdfPage: () => settings.pdfPage,
      },
      api: tauriExportApi,
      pmd: tauriPmdExportApi,
      markdownPdf: tauriMarkdownPdfApi,
      // I4 (0.5.0, D3) : un refus du PDF propose « Imprimer… » sous Windows.
      offerPrint: currentPlatform === "windows",
      confirm: (text) => dialogApi.confirm(text),
      print: (html) => printHtml(html),
      notify,
      log: tauriLogger,
      onBusy: exportBusy,
    });
    await exporter.run(id);
  };
  const exportMenu = createExportMenu({
    formats: EXPORT_FORMATS,
    onChoose: (id) => {
      void runExport(id).then(() => {
        target.focus();
      });
    },
  });

  // 5.6 : fichiers déposés sur la fenêtre (Rust n'envoie que des identifiants).
  void tauriDropApi.onDrop((payload) => {
    void handleDrop(payload, {
      placeCursorAt: (x, y) => active().session.placeCursorAt(x, y),
      execute: (command) => active().session.execute(command),
      focus: () => {
        target.focus();
      },
      docId: () => active().store.state.docId,
      insertImage: (docId, dropId) => tauriDropApi.insertDroppedImage(docId, dropId),
      openMarkdown: (dropId) => workspace.openDropped(dropId),
      notify,
      // 0.4.0 : un document PMD ne reçoit pas d'image (décision 9).
      imagesRefused: () => (active().store.state.pmd !== null ? t.pmd.noImages : null),
    });
  });

  const tabBar = createTabBar(workspace, {
    panel: editorHost,
    afterAction: () => {
      target.focus();
    },
    onNew: () => {
      run["file.new"]();
    },
  });
  root.insertBefore(tabBar.element, editorHost);

  // P2 : la recherche est chargée au premier Ctrl+F / Ctrl+H (ou bouton) ; son
  // panneau prend alors la place réservée ici, au-dessus de l'éditeur.
  const findSlot = document.createComment("recherche");
  root.insertBefore(findSlot, editorHost);
  const findPanel = createLazyFindPanel(
    {
      target: () => active().session.search,
      scope: () => active(),
      onTargetChange: (listener) => {
        workspace.onChange(listener);
        // Changement de mode (même onglet) : signalé comme un changement de sélection.
        target.onSelectionChange(listener);
      },
      focusEditor: () => {
        target.focus();
      },
    },
    (element) => {
      findSlot.replaceWith(element);
    },
    loadFailed(t.loading.find),
  );
  // X3 (0.4.0) : un PMD en aperçu passe d'abord en mode brut (`showBodyForFind`).
  const openFind = async (replace: boolean): Promise<void> => {
    await showBodyForFind(active());
    findPanel.open(replace);
  };
  // 0.4.0 (V2) : bandeau d'un document PMD (lecture seule, erreurs), au-dessus de
  // la zone d'édition ; rempli par le module de l'aperçu.
  const pmdBanner = document.createElement("div");
  pmdBanner.className = "ml-pmd-banner";
  pmdBanner.setAttribute("role", "status");
  pmdBanner.hidden = true;
  root.insertBefore(pmdBanner, editorHost);
  // UF3 (0.5.1) : mises à jour au lancement (U1 à U5) ; bandeau au-dessus de celui du
  // PMD. Aucune vérification avant le choix de l'utilisateur (`state/updates.ts`).
  const updateBanner = createUpdateBanner({
    install: () => void updates.install(),
    openPage: () => void updates.openPage(),
    ignore: () => {
      updates.ignore();
    },
    dismiss: () => {
      updates.dismiss();
    },
  });
  root.insertBefore(updateBanner.element, pmdBanner);
  const updates = new UpdateController({
    api: tauriUpdateApi,
    choice: settings.updates,
    ask: () =>
      askUpdateChoice({
        restoreFocus: () => {
          target.focus();
        },
      }),
    saveChoice: (choice) => {
      settings = { ...settings, updates: choice };
      if (!saveSettings(browserStorage(), settings)) notifyError(t.settings.saveFailed);
    },
    ignored: () => loadIgnoredUpdate(browserStorage()),
    saveIgnored: (version) => {
      saveIgnoredUpdate(browserStorage(), version);
    },
    view: updateBanner.view,
    // Décision 13, règle 5 : même chemin que la fermeture de la fenêtre.
    confirmQuit: () => workspace.canCloseWindow(),
    cancelQuit: () => {
      workspace.reopenWindow();
    },
    notifyError,
    wait: (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      }),
    log: tauriLogger,
  });
  root.append(createStatusBar(workspace).element);

  // 4.13 : mode concentration. Les barres sont masquées par CSS (classe sur #app) :
  // rien n'est détruit, les raccourcis restent actifs.
  const focusMode = createFocusMode(root, (on) => {
    focusButton.setAttribute("aria-pressed", String(on));
    if (on) notify(t.focus.entered, "info");
  });
  installEscapeHandler(window, {
    dialogOpen: isDialogOpen,
    find: findPanel,
    focus: focusMode,
    focusEditor: () => {
      target.focus();
    },
  });

  // Barre de mise en forme : ne connaît que l'onglet actif (aucun import de
  // Milkdown). Le choix d'une image se fait pour le document de l'onglet actif
  // (chemin relatif à son dossier, calculé par Rust).
  const formatToolbar = createFormatToolbar(target, {
    // P2 : dialogues d'insertion chargés au premier lien, image, bloc de code ou tableau.
    dialogs: createLazyInsertDialogs(
      {
        chooseImage: () => tauriImageApi.chooseImage(active().store.state.docId),
        restoreFocus: () => {
          target.focus();
        },
      },
      loadFailed(t.loading.insert),
    ),
  });

  const zoomStatus = document.createElement("span");
  zoomStatus.className = "ml-zoom";
  zoomStatus.setAttribute("aria-live", "polite");
  let zoomTimer: ReturnType<typeof setTimeout> | undefined;
  const zoom = createZoom(
    (level) => {
      editorHost.style.setProperty("--ml-zoom", String(level / 100));
      // CodeMirror remesure ses lignes au redimensionnement de la fenêtre.
      window.dispatchEvent(new Event("resize"));
      zoomStatus.textContent = t.zoom.level(level);
      clearTimeout(zoomTimer);
      zoomTimer = setTimeout(() => {
        zoomStatus.textContent = "";
      }, 1500);
    },
    settings.zoom,
    () => settings.zoom,
  );
  editorHost.style.setProperty("--ml-zoom", String(zoom.level / 100));

  // 4.14 : réglages appliqués en direct à tous les onglets (variables CSS de la
  // racine et de la zone d'édition, thème) ; le mode par défaut vaut pour les
  // prochains onglets.
  const applySettings = (next: Settings): void => {
    theme.set(next.theme);
    applyEditorAppearance(document.documentElement, next);
    if (next.zoom !== settings.zoom) zoom.set(next.zoom);
    const autoSaveChanged = next.autoSave !== settings.autoSave;
    settings = next;
    if (autoSaveChanged) autoSaver.settingChanged();
    // CodeMirror remesure ses lignes (police ou taille changée).
    window.dispatchEvent(new Event("resize"));
  };
  // P2 : panneau de paramètres chargé à la première ouverture ; un second clic pendant
  // le chargement ou pendant que le panneau est ouvert ne fait rien de plus.
  const settingsModule = lazyModule(
    () => import("./ui/settings-panel"),
    loadFailed(t.loading.settings),
  );
  let settingsOpen = false;
  const openSettings = (): void => {
    if (settingsOpen) return;
    settingsOpen = true;
    void settingsModule
      .load()
      .then((loaded) =>
        loaded?.openSettingsPanel({
          current: () => settings,
          apply: applySettings,
          save: (next) => {
            const saved = saveSettings(browserStorage(), next);
            // UF3 : le choix des mises à jour ne compte qu'enregistré (jamais en direct).
            updates.choiceChanged(next.updates);
            return saved;
          },
          notifyError,
          notifyInfo: (message) => {
            notify(message, "info");
          },
          restoreFocus: () => {
            target.focus();
          },
        }),
      )
      .finally(() => {
        settingsOpen = false;
      });
  };
  // `passive: false` : sans cela, `preventDefault` est ignoré et la page entière zoomerait.
  window.addEventListener(
    "wheel",
    (e) => {
      zoom.onWheel(e);
    },
    { passive: false, capture: true },
  );

  const cycleTab = (direction: 1 | -1): void => {
    void workspace.cycle(direction).then(() => {
      target.focus();
    });
  };

  const run: Record<CommandId, () => void> = {
    "file.new": () => {
      void workspace.newDocument().then(() => {
        target.focus();
      });
    },
    "file.open": () => {
      void workspace.open().then(() => {
        target.focus();
      });
    },
    "file.save": () => void active().files.save(),
    "file.saveAs": () => void active().files.saveAs(),
    "view.toggleMode": () => void active().modes.toggle(),
    "format.bold": () => {
      formatToolbar.trigger("bold");
    },
    "format.italic": () => {
      formatToolbar.trigger("italic");
    },
    "format.link": () => {
      formatToolbar.trigger("link");
    },
    "view.zoomIn": () => {
      zoom.zoomIn();
    },
    "view.zoomOut": () => {
      zoom.zoomOut();
    },
    "view.zoomReset": () => {
      zoom.reset();
    },
    // 4.11 : mêmes chemins que l'interface (croix de l'onglet, barre d'onglets, panneau).
    "tab.close": () => {
      void workspace.closeTab(active()).then(() => {
        target.focus();
      });
    },
    "tab.next": () => {
      cycleTab(1);
    },
    "tab.previous": () => {
      cycleTab(-1);
    },
    "find.open": () => {
      void openFind(false);
    },
    "find.replace": () => {
      void openFind(true);
    },
    "view.focus": () => {
      focusMode.toggle();
      target.focus();
    },
    // 0.6.0 (étape 2) : même chemin que le bouton du bloc (retour visible sur lui).
    "code.copy": () => {
      if (!active().session.copyCodeBlock()) notify(t.codeCopy.noBlock, "info");
    },
  };

  const saveTitle = `${t.toolbar.save} (Ctrl+S)`;
  const saveAsTitle = `${t.toolbar.saveAs} (Ctrl+Maj+S)`;
  const saveButton = button(t.toolbar.save, saveTitle, run["file.save"]);
  const saveAsButton = button(t.toolbar.saveAs, saveAsTitle, run["file.saveAs"]);

  // Icône seule (barre déjà pleine à la largeur par défaut), nom accessible complet.
  const settingsButton = button(t.settings.icon, t.settings.buttonTitle, openSettings);
  settingsButton.setAttribute("aria-label", t.settings.button);
  settingsButton.classList.add("ml-btn--icon");

  const focusButton = button(t.focus.button, t.focus.title, run["view.focus"]);
  focusButton.setAttribute("aria-pressed", "false");
  focusButton.classList.add("ml-btn--toggle");

  // 6.14 : groupes dans un ordre fixe (fichier, mise en forme, outils et
  // affichage). Les messages variables (zoom, chargement) sont DANS l'espace
  // extensible : leur texte ne déplace jamais un bouton ni le passage à la ligne.
  const group = (label: string, ...children: HTMLElement[]): HTMLElement => {
    const el = document.createElement("div");
    el.className = "ml-group";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", label);
    el.append(...children);
    return el;
  };
  const separator = document.createElement("span");
  separator.className = "ml-toolbar__spacer";
  separator.append(zoomStatus, status);

  toolbar.append(
    // 7.3 : symbole et nom, décoratifs, de largeur fixe (rien ne bouge selon le mode).
    createBrandMark(),
    group(
      t.toolbar.fileGroup,
      button(t.toolbar.newFile, `${t.toolbar.newFile} (Ctrl+N)`, run["file.new"]),
      button(t.toolbar.open, `${t.toolbar.open} (Ctrl+O)`, run["file.open"]),
      recentMenu.element,
      saveButton,
      saveAsButton,
      exportMenu.element,
    ),
    formatToolbar.element,
    separator,
    group(
      t.toolbar.viewGroup,
      button(t.find.open, t.find.openTitle, () => {
        void openFind(false);
      }),
      settingsButton,
      focusButton,
      modeButton,
    ),
  );

  // Phase de capture : le raccourci est intercepté avant que l'éditeur ne le
  // voie. `stopPropagation` est nécessaire car les éditeurs ont leurs propres
  // associations : Milkdown Ctrl+E (code en ligne), Ctrl+B et Ctrl+I (ses propres
  // gras / italique) ; CodeMirror Ctrl+I (« sélectionner le nœud parent »). Sans
  // cela, deux actions se déclencheraient. Pendant un dialogue d'insertion, les
  // raccourcis sont laissés aux champs du dialogue.
  window.addEventListener(
    "keydown",
    (e) => {
      if (isDialogOpen()) return;
      const command = matchShortcut(e);
      if (command === null) return;
      // Dans un champ de saisie (panneau de recherche), Ctrl+B / I / K ne doivent
      // pas mettre en forme le document en arrière-plan.
      // Même règle pour Ctrl+Maj+C (le champ de source d'un diagramme, par exemple).
      if ((command.startsWith("format.") || command === "code.copy") && isFormField(e.target))
        return;
      e.preventDefault();
      e.stopPropagation();
      run[command]();
    },
    { capture: true },
  );

  const appWindow = getCurrentWindow();
  const webview = getCurrentWebview();
  const nativeWindow: NativeWindow = {
    setWindowBackground: (color) => appWindow.setBackgroundColor(color),
    setWebviewBackground: (color) => webview.setBackgroundColor(color),
    setTheme: (value) => appWindow.setTheme(value),
    show: () => appWindow.show(),
  };
  let nativeReady: Promise<void> = Promise.resolve();
  theme.onChange((resolved, choice) => {
    nativeReady = syncNativeTheme(nativeWindow, resolved, choice);
  });
  let shownTitle = "";
  let shownMode = "";

  // 0.4.0 (V2) : document PMD : aperçu (par défaut) ou mode brut en lecture seule,
  // bandeau, commandes sans objet désactivées avec leur raison. Le module de
  // l'aperçu n'est chargé qu'au premier document PMD affiché.
  const pmdModule = lazyModule(() => import("./pmd/view"), loadFailed(t.loading.pmd));
  const setDisabled = (el: HTMLButtonElement, reason: string | null, title: string): void => {
    // `aria-disabled` (et non `disabled`) : le bouton reste atteignable au clavier,
    // avec son explication en infobulle (comme la barre de mise en forme, 6.14).
    el.setAttribute("aria-disabled", String(reason !== null));
    el.title = reason ?? title;
  };
  // 0.4.0 : interface qui suit la sorte du document actif (F1 : module testable).
  const pmdUi = createPmdUi({
    editorHost,
    banner: pmdBanner,
    modeButton,
    setSaveDisabled: (reason) => {
      setDisabled(saveButton, reason, saveTitle);
    },
    setSaveAsDisabled: (reason) => {
      setDisabled(saveAsButton, reason, saveAsTitle);
    },
    setExportUnavailable: (reason) => {
      // I1 (0.5.0) : « Imprimer… » (Windows) n'est pas proposé pour un PMD.
      exportMenu.setUnavailable(
        reason === null
          ? new Map()
          : new Map([
              ["pmd" as const, reason],
              ["print" as const, t.pmd.printDisabled],
            ]),
      );
      // X1 : un PMD a son PDF fidèle (écrit directement, pas imprimé).
      exportMenu.setLabels(
        reason === null ? new Map() : new Map([["pdf" as const, t.export.pdfPmd]]),
      );
    },
    loadModule: () => pmdModule.load(),
    api: tauriPmdApi,
    current: () => active().store.state,
    body: () => active().session.snapshot().content,
    focusEditor: () => {
      target.focus();
    },
  });

  followActiveDocument(workspace, (state) => {
    const title = windowTitle(state);
    if (title !== shownTitle) {
      shownTitle = title;
      document.title = title;
      void appWindow.setTitle(title);
    }
    if (state.mode !== shownMode) {
      shownMode = state.mode;
      modeButton.setAttribute("aria-pressed", String(state.mode === "rich"));
      document.body.dataset.mode = state.mode;
    }
    pmdUi.apply(state);
    // X3 (0.4.0) : aperçu ↔ brut d'un PMD change ce que la barre permet.
    formatToolbar.update();
  });

  // Fermeture : si le gestionnaire appelle `preventDefault()`, la fenêtre reste ouverte.
  void appWindow.onCloseRequested(async (event) => {
    if (!(await workspace.canCloseWindow())) event.preventDefault();
  });
  // 6.7 : la fenêtre reprend le focus : l'onglet actif est revérifié (lecteurs
  // réseau, notifications manquées) et une question en attente est posée.
  void appWindow.onFocusChanged(({ payload: focused }) => {
    if (focused) fileWatcher.onFocus();
  });
  // 6.4 : sous macOS, Cmd+Q passe par la même question (voir src-tauri/src/menu.rs).
  // Installé APRÈS l'écoute de la fermeture ci-dessus.
  void tauriAppMenuApi.install(t.appMenu.quit).catch(() => undefined);

  target.focus();
  // Onglet de départ : même règle que les nouveaux onglets. Si un fichier est
  // ouvert avant la fin de cette bascule (Milkdown en chargement), la décision
  // pour ce fichier ne dépend pas d'elle (G2, commands/mode.ts).
  void active().modes.applyDefaultMode(settings.defaultMode);
  // 6.1 / 6.2 : fichiers reçus du système (arguments, second lancement, macOS).
  // On écoute d'abord, puis on lit la file une fois : un fichier arrivé avant
  // l'écoute attend dans la file côté Rust, il n'est jamais perdu.
  const openLaunched = createLaunchHandler({
    api: tauriLaunchApi,
    open: (id) => workspace.openLaunched(id),
    notifyError,
  });
  void tauriLaunchApi
    .onLaunch(() => {
      void openLaunched();
    })
    .finally(() => {
      void openLaunched();
    });
  // Fenêtre créée masquée : affichée une fois l'interface construite et les fonds
  // natifs aux couleurs du thème (voir ui/native-window.ts).
  tauriLogger("fenêtre.affichage-demandé");
  void revealWindow(nativeWindow, nativeReady).then(async () => {
    tauriLogger("fenêtre.affichée");
    markRevealed();
    target.focus();
    // 6.8 : copies laissées par une instance arrêtée (plantage) : une question par
    // copie, une fois la fenêtre visible.
    const recovered = restoreAfterCrash({
      workspace,
      api: tauriRecoveryApi,
      choose: (text) => choiceApi.choose(text),
      notify,
      log: tauriLogger,
    });
    // UF3 : délai de la décision 8 compté d'ici ; question U1 après celles-ci.
    void updates.start(recovered);
    await recovered;
    target.focus();
  });
}

main();
