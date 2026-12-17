/**
 * Images du mode formaté (5.5). La vue n'écrit jamais dans le document : la cible
 * reste telle qu'écrite dans le Markdown (`src`), seul l'affichage change.
 *
 * - Image locale (chemin relatif, absolu, `file:///`) : demandée à la source
 *   injectée (`ImageSource`, qui passe par la commande Rust `read_image`) ; affichée
 *   par une URL `blob:` propre à cette vue, révoquée quand l'image disparaît
 *   (`destroy`), quand sa cible change, ou quand le document est remplacé (les vues
 *   sont alors détruites).
 * - Image distante (`http:`, `https:`, `//hôte`) : aucune balise `<img>` n'est créée,
 *   donc aucune requête ; un cadre « image distante non chargée » la remplace. (La
 *   CSP la bloquerait de toute façon.)
 * - `data:image/...` : affichée telle quelle (aucune requête, déjà permis par la CSP).
 * - SVG : seulement dans une balise `<img>` (aucun script, aucune ressource
 *   externe), jamais inséré dans la page.
 */
import { $view } from "@milkdown/kit/utils";
import { imageSchema } from "@milkdown/kit/preset/commonmark";
import type { Node } from "@milkdown/kit/prose/model";
import type { NodeView } from "@milkdown/kit/prose/view";
import { t } from "../i18n";
import type { ImageFailure, ImageSource } from "./types";

type Kind = "remote" | "data" | "unsupported" | "local";

/** Nature d'une cible d'image, d'après son écriture seulement. */
export function classifyImageTarget(src: string): Kind {
  const target = src.trim();
  if (/^(?:https?:)?\/\//iu.test(target)) {
    // `//hôte/...` : relatif au protocole, donc distant pour un navigateur. (Côté
    // Rust, ce serait un chemin réseau : refusé aussi.)
    return "remote";
  }
  if (/^data:image\//iu.test(target)) return "data";
  if (/^file:/iu.test(target) || /^[a-z]:[\\/]/iu.test(target)) return "local";
  if (/^[a-z][a-z0-9+.-]*:/iu.test(target)) return "unsupported";
  return "local";
}

export class ImageView implements NodeView {
  readonly dom: HTMLElement;
  #node: Node;
  readonly #source: ImageSource | undefined;
  #url: string | null = null;
  /** Augmente à chaque nouvel affichage : une lecture arrivée trop tard est ignorée. */
  #token = 0;
  /** Document (identité de la source) pour lequel l'image a été lue. */
  #scope: unknown = undefined;
  readonly #unsubscribe: (() => void) | undefined;

  constructor(node: Node, source: ImageSource | undefined) {
    this.#node = node;
    this.#source = source;
    this.dom = document.createElement("span");
    this.dom.className = "ml-image";
    this.#render();
    this.#unsubscribe = source?.onScopeChange?.(() => {
      if (source.scope?.() !== this.#scope) this.#render();
    });
  }

  get #src(): string {
    return String(this.#node.attrs.src ?? "");
  }

  get #alt(): string {
    return String(this.#node.attrs.alt ?? "");
  }

  get #title(): string {
    return String(this.#node.attrs.title ?? "");
  }

  #revoke(): void {
    if (this.#url) URL.revokeObjectURL(this.#url);
    this.#url = null;
  }

  #render(): void {
    const token = ++this.#token;
    this.#revoke();
    this.#scope = this.#source?.scope?.();
    const kind = classifyImageTarget(this.#src);
    if (kind === "remote") {
      this.#frame("remote");
      return;
    }
    if (kind === "unsupported") {
      this.#frame("notLocal");
      return;
    }
    if (kind === "data") {
      this.#image(this.#src);
      return;
    }
    if (!this.#source) {
      this.#frame("other");
      return;
    }
    this.dom.className = "ml-image ml-image--loading";
    this.dom.removeAttribute("role");
    this.dom.removeAttribute("aria-label");
    this.dom.textContent = this.#alt === "" ? t.image.loading : this.#alt;
    void this.#source.load(this.#src).then((result) => {
      if (token !== this.#token) return; // vue détruite ou cible changée entre-temps
      if (!result.ok) {
        this.#frame(result.reason);
        return;
      }
      this.#url = URL.createObjectURL(result.blob);
      this.#image(this.#url);
    });
  }

  #image(url: string): void {
    this.dom.className = "ml-image";
    this.dom.removeAttribute("role");
    this.dom.removeAttribute("aria-label");
    const image = document.createElement("img");
    image.src = url;
    image.alt = this.#alt;
    if (this.#title !== "") image.title = this.#title;
    image.draggable = false;
    const token = this.#token;
    image.addEventListener("error", () => {
      // Format non affiché par ce système (AVIF sur un ancien WebKit...).
      if (token === this.#token) this.#frame("decode");
    });
    this.dom.replaceChildren(image);
  }

  #frame(reason: ImageFailure | "remote" | "decode"): void {
    const text = t.image.frame(this.#alt, t.image.reasons[reason]);
    this.dom.className = `ml-image ml-image--frame ml-image--${reason}`;
    this.dom.setAttribute("role", "img");
    this.dom.setAttribute("aria-label", text);
    if (this.#title !== "") this.dom.title = this.#title;
    this.dom.textContent = text;
  }

  update(node: Node): boolean {
    if (node.type !== this.#node.type) return false;
    const previous = this.#node;
    this.#node = node;
    // Même cible écrite, mais autre document (éditeur partagé entre onglets, nouveau
    // document, chemin changé) : l'image doit être relue pour CE document.
    const otherDocument = this.#source?.scope?.() !== this.#scope;
    if (node.attrs.src !== previous.attrs.src || otherDocument) {
      this.#render();
    } else if (node.attrs.alt !== previous.attrs.alt || node.attrs.title !== previous.attrs.title) {
      const image = this.dom.querySelector("img");
      if (image) {
        image.alt = this.#alt;
        image.title = this.#title;
      } else {
        this.#render();
      }
    }
    return true;
  }

  selectNode(): void {
    this.dom.classList.add("ProseMirror-selectednode");
  }

  deselectNode(): void {
    this.dom.classList.remove("ProseMirror-selectednode");
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy(): void {
    this.#token++;
    this.#revoke();
    this.#unsubscribe?.();
  }
}

/** Vue des images de l'éditeur, avec sa source (une par éditeur). */
export function imageView(source: ImageSource | undefined) {
  return $view(imageSchema.node, () => (node) => new ImageView(node, source));
}
