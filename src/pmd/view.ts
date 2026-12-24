/**
 * 0.4.0 (V2) : aperçu fidèle d'un document PMD, page par page, et bandeau d'état.
 * Chargé par `import()` au premier `.pmd` ouvert (`main.ts`, `check-bundle`).
 *
 * Sécurité (ARCHITECTURE.md, « Sécurité de l'aperçu PMD ») : chaque page, SVG
 * produit par `pmd-layout` puis nettoyé par Rust (`pmd_svg.rs`), est affichée
 * **uniquement comme image** : `<img>` avec une adresse `blob:` (permise par
 * `img-src` de la CSP, inchangée). Elle n'est jamais insérée dans le DOM : aucun
 * script ne s'y exécute, aucune ressource externe n'est chargée, et les liens et
 * champs de formulaire ne sont pas cliquables (une phrase le dit).
 *
 * Chargement paresseux : seul le nombre de pages est demandé d'abord ; une page est
 * demandée à Rust (environ 190 Ko) quand elle approche de la zone visible.
 */
import { t } from "../i18n";
import type { DocId, PmdApi, PmdInfo, PmdPreview, PmdProblem } from "../ipc";
import type { PmdView as View } from "../state/document";

/** Erreurs montrées dans le bandeau ; au-delà : « et N autres ». */
export const BANNER_MAX = 3;

/** Points vers pixels CSS (96 px par pouce, 72 points par pouce). */
const PX_PER_PT = 96 / 72;

export interface PmdViewDeps {
  readonly api: PmdApi;
  /** Adresses `blob:` (injectables : tests). */
  readonly createUrl?: (blob: Blob) => string;
  readonly revokeUrl?: (url: string) => void;
  /**
   * Appelle `onVisible` une fois quand `element` approche de la zone visible de
   * `root` ; renvoie la fonction d'arrêt. Défaut : `IntersectionObserver` (une page
   * d'avance), ou tout de suite s'il n'existe pas.
   */
  readonly observe?: (element: Element, root: Element, onVisible: () => void) => () => void;
}

export interface PmdView {
  /** Volet de l'aperçu, à placer dans la zone d'édition. */
  readonly element: HTMLElement;
  /**
   * Affiche l'aperçu du document `docId` (rien ne change si c'est déjà lui). E1 :
   * `body` est le corps modifié, pas encore enregistré (`null` : le fichier) ;
   * l'aperçu montre alors ce que l'enregistrement écrirait, ou ses erreurs.
   */
  show(docId: DocId, info: PmdInfo, body: string | null): void;
  /** Oublie l'aperçu affiché (adresses `blob:` révoquées). */
  clear(): void;
}

function defaultObserve(element: Element, root: Element, onVisible: () => void): () => void {
  if (typeof IntersectionObserver === "undefined") {
    onVisible();
    return () => undefined;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        onVisible();
      }
    },
    { root, rootMargin: "100% 0px" },
  );
  observer.observe(element);
  return () => {
    observer.disconnect();
  };
}

function paragraph(className: string, text: string): HTMLParagraphElement {
  const p = document.createElement("p");
  p.className = className;
  p.textContent = text;
  return p;
}

/** Une erreur, en une ligne (ligne du corps, ou « hors du corps »). */
export function problemLine(problem: PmdProblem): string {
  return t.pmd.problem(problem.bodyLine, problem.message, problem.code);
}

/** Liste d'erreurs : les `BANNER_MAX` premières, puis « et N autres ». */
function problemList(problems: readonly PmdProblem[]): HTMLUListElement {
  const list = document.createElement("ul");
  list.className = "ml-pmd-problems";
  for (const problem of problems.slice(0, BANNER_MAX)) {
    const item = document.createElement("li");
    item.textContent = problemLine(problem);
    list.append(item);
  }
  if (problems.length > BANNER_MAX) {
    const item = document.createElement("li");
    item.textContent = t.pmd.more(problems.length - BANNER_MAX);
    list.append(item);
  }
  return list;
}

export function createPmdView(deps: PmdViewDeps): PmdView {
  const createUrl = deps.createUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revokeUrl =
    deps.revokeUrl ??
    ((url: string) => {
      URL.revokeObjectURL(url);
    });
  const observe = deps.observe ?? defaultObserve;

  const element = document.createElement("section");
  element.className = "ml-pane ml-pane--pmd";
  element.setAttribute("aria-label", t.pmd.previewLabel);
  // Au clavier : la zone défile avec les flèches et Page suivante.
  element.tabIndex = 0;
  element.hidden = true;

  let shown: { docId: DocId; info: PmdInfo; body: string | null } | null = null;
  /** Numéro du document affiché : une réponse arrivée pour un autre est ignorée. */
  let generation = 0;
  let urls: string[] = [];
  let stops: (() => void)[] = [];

  const clear = (): void => {
    generation++;
    for (const stop of stops) stop();
    for (const url of urls) revokeUrl(url);
    stops = [];
    urls = [];
    shown = null;
    element.replaceChildren();
  };

  const showUnavailable = (preview: Extract<PmdPreview, { kind: "unavailable" }>): void => {
    element.append(paragraph("ml-pmd-unavailable", t.pmd.previewUnavailable[preview.reason]));
    if (preview.problems.length > 0) element.append(problemList(preview.problems));
  };

  const showPages = (
    docId: DocId,
    preview: Extract<PmdPreview, { kind: "pages" }>,
    current: number,
  ): void => {
    const pages = document.createElement("div");
    pages.className = "ml-pmd-pages";
    const width = Number.parseFloat(preview.widthPt) * PX_PER_PT;
    const height = Number.parseFloat(preview.heightPt) * PX_PER_PT;
    if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
      pages.style.setProperty("--ml-pmd-page-width", `${String(width)}px`);
      pages.style.setProperty("--ml-pmd-page-ratio", `${String(width)} / ${String(height)}`);
    }
    for (let index = 0; index < preview.count; index++) {
      const figure = document.createElement("figure");
      figure.className = "ml-pmd-page";
      const img = document.createElement("img");
      img.alt = t.pmd.pageAlt(index + 1, preview.count);
      img.decoding = "async";
      img.draggable = false;
      const caption = document.createElement("figcaption");
      caption.textContent = t.pmd.pageNumber(index + 1, preview.count);
      caption.setAttribute("aria-hidden", "true");
      figure.append(img, caption);
      pages.append(figure);
      stops.push(
        observe(figure, element, () => {
          void deps.api.page(docId, preview.key, index).then(
            (svg) => {
              if (current !== generation) return;
              const url = createUrl(new Blob([svg], { type: "image/svg+xml" }));
              urls.push(url);
              img.src = url;
              figure.classList.add("is-loaded");
            },
            () => {
              if (current !== generation) return;
              figure.classList.add("is-failed");
              caption.textContent = t.pmd.pageFailed(index + 1);
              caption.removeAttribute("aria-hidden");
            },
          );
        }),
      );
    }
    element.append(pages);
  };

  return {
    element,
    clear,
    show(docId, info, body) {
      if (shown?.docId === docId && shown.info === info && shown.body === body) return;
      clear();
      shown = { docId, info, body };
      const current = generation;
      element.append(paragraph("ml-pmd-notice", t.pmd.notInteractive));
      if (body !== null) element.append(paragraph("ml-pmd-notice", t.pmd.previewUnsaved));
      void deps.api.preview(docId, body).then(
        (preview) => {
          if (current !== generation) return;
          if (preview.kind === "unavailable") showUnavailable(preview);
          else showPages(docId, preview, current);
        },
        () => {
          if (current !== generation) return;
          element.append(paragraph("ml-pmd-unavailable", t.pmd.previewUnavailable.refused));
        },
      );
    },
  };
}

/**
 * Bandeau d'un document PMD : pourquoi il est en lecture seule, et les erreurs du
 * fichier enregistré (au plus `BANNER_MAX`, puis « et N autres »). Masqué s'il n'y a
 * rien à dire. E1 : celles d'un corps modifié s'affichent dans l'aperçu (et au refus
 * d'enregistrer).
 */
export function renderPmdBanner(
  banner: HTMLElement,
  state: { readonly pmd: PmdInfo; readonly pmdView: View },
): void {
  const { pmd } = state;
  const lines: HTMLElement[] = [];
  if (pmd.readOnly.includes("comments")) {
    lines.push(paragraph("ml-pmd-banner__line", t.pmd.readOnlyComments));
  }
  if (pmd.readOnly.includes("signature")) {
    lines.push(paragraph("ml-pmd-banner__line", t.pmd.readOnlySignature));
  }
  if (pmd.problems.length > 0) {
    lines.push(paragraph("ml-pmd-banner__line ml-pmd-banner__title", t.pmd.errorsTitle));
    lines.push(problemList(pmd.problems));
  }
  banner.replaceChildren(...lines);
  banner.hidden = lines.length === 0;
  banner.classList.toggle("ml-pmd-banner--errors", pmd.problems.length > 0);
}
