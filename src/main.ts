/**
 * Point d'entrée : construit l'interface et relie les modules entre eux.
 *
 * Milkdown (mode formaté) n'est PAS importé ici : il est chargé par `import()`
 * au premier passage en mode formaté (voir `loadRichEditor`), pour garder un
 * démarrage rapide. `scripts/check-bundle.mjs` vérifie que le paquet initial ne
 * le contient pas.
 */
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createRawEditor } from "./editor/raw";
import type { EditorAdapter } from "./editor/types";
import { FileController } from "./commands/file";
import { ModeController } from "./commands/mode";
import { matchShortcut, type CommandId } from "./commands/shortcuts";
import { tauriDialogApi, tauriFileApi, tauriImageApi } from "./ipc";
import { DocumentStore, initialDocumentState } from "./state/document";
import { DocumentSession } from "./state/session";
import { browserStorage, loadSettings } from "./settings";
import { t } from "./i18n";
import { windowTitle } from "./ui/title";
import { createNotifier } from "./ui/notify";
import { createFormatToolbar } from "./ui/format-toolbar";
import { createInsertDialogs } from "./ui/insert-dialogs";
import { isDialogOpen } from "./ui/dialog";
import { createZoom } from "./ui/zoom";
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

function main(): void {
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
  const settings = loadSettings(browserStorage());

  // Chargement différé : Vite place `editor/rich` (Milkdown + ProseMirror + son
  // CSS) dans des fichiers séparés, téléchargés seulement à cet appel.
  const loadRichEditor = async (): Promise<EditorAdapter> => {
    const { createRichEditor } = await import("./editor/rich");
    return createRichEditor(editorHost);
  };

  const store = new DocumentStore(initialDocumentState("raw"));
  const session = new DocumentSession(createRawEditor(editorHost), loadRichEditor);

  const status = document.createElement("span");
  status.className = "ml-status";
  status.setAttribute("role", "status");

  const modeButton = button(t.toolbar.richMode, t.toolbar.richModeTitle, () => {
    run["view.toggleMode"]();
  });
  modeButton.classList.add("ml-btn--toggle");

  const modes = new ModeController({
    session,
    store,
    dialogs: tauriDialogApi,
    notify,
    onLoading: (loading) => {
      modeButton.disabled = loading;
      modeButton.setAttribute("aria-busy", String(loading));
      status.textContent = loading ? t.mode.loading : "";
    },
  });

  const files = new FileController({
    api: tauriFileApi,
    editor: session,
    store,
    notifyError: (message) => {
      notify(message, "error");
    },
    beforeDocumentLoad: (content) => modes.prepareForContent(content),
    onDocumentLoaded: () => {
      void modes.documentLoaded();
    },
  });

  // Barre de mise en forme : ne connaît que la session (aucun import de Milkdown).
  // Le choix d'une image se fait pour le document courant (chemin relatif à son
  // dossier, calculé par Rust).
  const formatToolbar = createFormatToolbar(session, {
    dialogs: createInsertDialogs({
      chooseImage: () => tauriImageApi.chooseImage(store.state.docId),
      restoreFocus: () => {
        session.focus();
      },
    }),
  });

  const zoomStatus = document.createElement("span");
  zoomStatus.className = "ml-zoom";
  zoomStatus.setAttribute("aria-live", "polite");
  let zoomTimer: ReturnType<typeof setTimeout> | undefined;
  const zoom = createZoom((level) => {
    editorHost.style.setProperty("--ml-zoom", String(level / 100));
    // CodeMirror remesure ses lignes au redimensionnement de la fenêtre.
    window.dispatchEvent(new Event("resize"));
    zoomStatus.textContent = t.zoom.level(level);
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => {
      zoomStatus.textContent = "";
    }, 1500);
  });
  // `passive: false` : sans cela, `preventDefault` est ignoré et la page entière zoomerait.
  window.addEventListener(
    "wheel",
    (e) => {
      zoom.onWheel(e);
    },
    { passive: false, capture: true },
  );

  const run: Record<CommandId, () => void> = {
    "file.new": () => {
      void files.newFile().then(() => {
        session.focus();
      });
    },
    "file.open": () => {
      void files.open().then(() => {
        session.focus();
      });
    },
    "file.save": () => void files.save(),
    "file.saveAs": () => void files.saveAs(),
    "view.toggleMode": () => void modes.toggle(),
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
  };

  const separator = document.createElement("span");
  separator.className = "ml-toolbar__spacer";

  toolbar.append(
    button(t.toolbar.newFile, `${t.toolbar.newFile} (Ctrl+N)`, run["file.new"]),
    button(t.toolbar.open, `${t.toolbar.open} (Ctrl+O)`, run["file.open"]),
    button(t.toolbar.save, `${t.toolbar.save} (Ctrl+S)`, run["file.save"]),
    button(t.toolbar.saveAs, `${t.toolbar.saveAs} (Ctrl+Maj+S)`, run["file.saveAs"]),
    formatToolbar.element,
    separator,
    zoomStatus,
    status,
    modeButton,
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
      e.preventDefault();
      e.stopPropagation();
      run[command]();
    },
    { capture: true },
  );

  const appWindow = getCurrentWindow();
  store.subscribe((state, prev) => {
    if (state.path !== prev.path || state.modified !== prev.modified) {
      const title = windowTitle(state);
      document.title = title;
      void appWindow.setTitle(title);
    }
    if (state.mode !== prev.mode) {
      modeButton.setAttribute("aria-pressed", String(state.mode === "rich"));
      document.body.dataset.mode = state.mode;
    }
  });
  modeButton.setAttribute("aria-pressed", "false");

  // Fermeture : si le gestionnaire appelle `preventDefault()`, la fenêtre reste ouverte.
  void appWindow.onCloseRequested(async (event) => {
    if (!(await files.canClose())) event.preventDefault();
  });

  session.focus();
  if (settings.defaultMode === "rich") void modes.switchTo("rich");
}

main();
