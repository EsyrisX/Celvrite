/**
 * Barre d'onglets (4.6), modèle « tabs » de l'ARIA APG :
 * - `role="tablist"`, un `role="tab"` par document (`aria-selected`), le volet
 *   d'édition en `role="tabpanel"` relié à l'onglet actif ;
 * - un seul onglet atteignable par Tab (tabindex itinérant) ; ← / → passent à
 *   l'onglet voisin et l'activent, Origine / Fin au premier / dernier ;
 *   Suppr ferme l'onglet ayant le focus ;
 * - « ● » sur chaque onglet modifié (aussi dans son nom accessible), chemin
 *   complet en infobulle, bouton de fermeture nommé (« Fermer notes.md ») ;
 * - beaucoup d'onglets ou fenêtre étroite : la barre défile horizontalement
 *   (molette comprise) et l'onglet actif est toujours ramené dans la vue.
 *
 * Ne connaît que `Workspace` (aucun éditeur) ; fermer passe par
 * `Workspace.closeTab`, qui pose la question si besoin.
 */
import { t } from "../i18n";
import type { Tab, Workspace } from "../state/workspace";
import { displayName } from "./title";

export interface TabBar {
  readonly element: HTMLElement;
  /** Synchronise l'affichage avec les onglets (appelé automatiquement). */
  update(): void;
}

interface TabView {
  readonly item: HTMLElement;
  readonly tab: HTMLButtonElement;
  readonly label: HTMLSpanElement;
  readonly badge: HTMLSpanElement;
  readonly close: HTMLButtonElement;
  readonly unsubscribe: () => void;
}

export interface TabBarOptions {
  /** Volet d'édition, relié à l'onglet actif (`aria-labelledby`). */
  panel?: HTMLElement;
  /** Après une activation ou fermeture à la souris ou au clavier (ex. focus de l'éditeur). */
  afterAction?: () => void;
  /** « Nouvel onglet » (bouton « + »). */
  onNew?: () => void;
}

export function createTabBar(workspace: Workspace, options: TabBarOptions = {}): TabBar {
  const element = document.createElement("div");
  element.className = "ml-tabs";

  const list = document.createElement("div");
  list.className = "ml-tabs__list";
  list.setAttribute("role", "tablist");
  list.setAttribute("aria-label", t.tabs.label);
  element.append(list);

  if (options.onNew) {
    const onNew = options.onNew;
    const add = document.createElement("button");
    add.type = "button";
    add.className = "ml-tabs__new";
    add.textContent = "+";
    add.setAttribute("aria-label", t.tabs.new);
    add.title = `${t.tabs.new} (Ctrl+N)`;
    add.addEventListener("click", onNew);
    element.append(add);
  }

  // Molette verticale : défilement horizontal de la barre.
  list.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.deltaY === 0 || list.scrollWidth <= list.clientWidth) return;
      list.scrollLeft += event.deltaY;
      event.preventDefault();
    },
    { passive: false },
  );

  const views = new Map<Tab, TabView>();

  const activate = (tab: Tab, focus: boolean): void => {
    void workspace.activate(tab).then(() => {
      if (focus) views.get(tab)?.tab.focus();
      else options.afterAction?.();
    });
  };

  const close = (tab: Tab): void => {
    void workspace.closeTab(tab).then((closed) => {
      if (closed) options.afterAction?.();
    });
  };

  const create = (tab: Tab): TabView => {
    const item = document.createElement("div");
    item.className = "ml-tabs__item";
    item.setAttribute("role", "presentation");

    const button = document.createElement("button");
    button.type = "button";
    button.className = "ml-tabs__tab";
    button.id = `ml-tab-${String(tab.id)}`;
    button.setAttribute("role", "tab");
    const label = document.createElement("span");
    label.className = "ml-tabs__label";
    // 0.4.0 (V2) : badge « PMD » d'un document Portable Markdown.
    const badge = document.createElement("span");
    badge.className = "ml-badge ml-badge--pmd";
    // Texte posé seulement pour un PMD : un badge masqué ne doit rien ajouter au texte
    // de l'onglet d'un document Markdown.
    badge.title = t.pmd.badgeTitle;
    badge.setAttribute("aria-hidden", "true");
    badge.hidden = true;
    button.append(label, badge);
    button.addEventListener("click", () => {
      activate(tab, false);
    });
    // Clic du milieu : fermer (habitude des navigateurs).
    button.addEventListener("auxclick", (event) => {
      if (event.button === 1) {
        event.preventDefault();
        close(tab);
      }
    });
    button.addEventListener("keydown", (event) => {
      onKey(event, tab);
    });

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "ml-tabs__close";
    closeButton.tabIndex = -1; // au clavier : Suppr sur l'onglet
    closeButton.textContent = "×";
    closeButton.addEventListener("click", () => {
      close(tab);
    });

    item.append(button, closeButton);
    const unsubscribe = tab.store.subscribe(() => {
      refresh(tab);
    });
    return { item, tab: button, label, badge, close: closeButton, unsubscribe };
  };

  const onKey = (event: KeyboardEvent, tab: Tab): void => {
    const tabs = workspace.tabs;
    const index = tabs.indexOf(tab);
    let next: Tab | undefined;
    switch (event.key) {
      case "ArrowRight":
        next = tabs[(index + 1) % tabs.length];
        break;
      case "ArrowLeft":
        next = tabs[(index - 1 + tabs.length) % tabs.length];
        break;
      case "Home":
        next = tabs[0];
        break;
      case "End":
        next = tabs[tabs.length - 1];
        break;
      case "Delete":
        event.preventDefault();
        close(tab);
        return;
      default:
        return;
    }
    event.preventDefault();
    if (next) activate(next, true);
  };

  /** Texte, ● et infobulle d'un onglet. */
  const refresh = (tab: Tab): void => {
    const view = views.get(tab);
    if (!view) return;
    const state = tab.store.state;
    const name = displayName(state);
    view.label.textContent = state.modified ? `● ${name}` : name;
    const pmd = state.pmd !== null;
    view.badge.hidden = !pmd;
    view.badge.textContent = pmd ? t.pmd.badge : "";
    const spoken = state.modified ? t.tabs.modified(name) : name;
    view.tab.setAttribute("aria-label", pmd ? `${spoken}, ${t.pmd.badgeTitle}` : spoken);
    view.tab.title = state.path ?? t.untitled;
    view.close.setAttribute("aria-label", t.tabs.close(name));
    view.close.title = `${t.tabs.close(name)} (Ctrl+W)`;
    view.item.classList.toggle("is-modified", state.modified);
  };

  const update = (): void => {
    const tabs = workspace.tabs;
    // Onglets fermés.
    for (const [tab, view] of views) {
      if (!tabs.includes(tab)) {
        view.unsubscribe();
        view.item.remove();
        views.delete(tab);
      }
    }
    // Ordre, création, état actif.
    let previous: Element | null = null;
    for (const tab of tabs) {
      let view = views.get(tab);
      if (!view) {
        view = create(tab);
        views.set(tab, view);
      }
      const expected: Element | null = previous
        ? previous.nextElementSibling
        : list.firstElementChild;
      if (expected !== view.item) {
        if (previous) previous.after(view.item);
        else list.prepend(view.item);
      }
      previous = view.item;
      const selected = tab === workspace.active;
      view.tab.setAttribute("aria-selected", String(selected));
      view.tab.tabIndex = selected ? 0 : -1;
      view.item.classList.toggle("is-active", selected);
      refresh(tab);
    }
    const activeView = views.get(workspace.active);
    if (activeView) {
      options.panel?.setAttribute("aria-labelledby", activeView.tab.id);
      reveal(activeView.item);
    }
  };

  /**
   * L'onglet actif reste visible, même avec 20 onglets dans une fenêtre étroite.
   * Après la mise en page (image suivante) : sinon la largeur d'un onglet tout
   * juste créé n'est pas encore connue et il resterait coupé.
   */
  let frame = 0;
  const reveal = (item: HTMLElement): void => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      item.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };
  window.addEventListener("resize", () => {
    const view = views.get(workspace.active);
    if (view) reveal(view.item);
  });

  if (options.panel) {
    options.panel.setAttribute("role", "tabpanel");
  }
  workspace.onChange(update);
  update();
  return { element, update };
}
