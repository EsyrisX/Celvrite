/**
 * Point d'entrée : construit l'interface et relie les modules entre eux.
 */
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createRawEditor } from "./editor/raw";
import { FileController } from "./commands/file";
import { matchShortcut, type CommandId } from "./commands/shortcuts";
import { tauriFileApi } from "./ipc";
import { DocumentStore } from "./state/document";
import { t } from "./i18n";
import { windowTitle } from "./ui/title";
import { createNotifier } from "./ui/notify";
import "./styles/main.css";

function button(label: string, shortcut: string, onClick: () => void): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "ml-btn";
  el.textContent = label;
  // Accessibilité : nom explicite + infobulle indiquant le raccourci.
  el.setAttribute("aria-label", label);
  el.title = `${label} (${shortcut})`;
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

  const store = new DocumentStore();
  const editor = createRawEditor(editorHost);
  const files = new FileController({
    api: tauriFileApi,
    editor,
    store,
    notifyError: createNotifier(notices),
  });

  const run: Record<CommandId, () => void> = {
    "file.new": () => {
      void files.newFile().then(() => {
        editor.focus();
      });
    },
    "file.open": () => {
      void files.open().then(() => {
        editor.focus();
      });
    },
    "file.save": () => void files.save(),
    "file.saveAs": () => void files.saveAs(),
  };

  toolbar.append(
    button(t.toolbar.newFile, "Ctrl+N", run["file.new"]),
    button(t.toolbar.open, "Ctrl+O", run["file.open"]),
    button(t.toolbar.save, "Ctrl+S", run["file.save"]),
    button(t.toolbar.saveAs, "Ctrl+Maj+S", run["file.saveAs"]),
  );

  // Phase de capture : le raccourci est intercepté avant que CodeMirror ne le voie.
  window.addEventListener(
    "keydown",
    (e) => {
      const command = matchShortcut(e);
      if (command === null) return;
      e.preventDefault();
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
  });

  // Fermeture : si le gestionnaire appelle `preventDefault()`, la fenêtre reste ouverte.
  void appWindow.onCloseRequested(async (event) => {
    if (!(await files.canClose())) event.preventDefault();
  });

  editor.focus();
}

main();
