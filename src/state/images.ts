/**
 * Images d'un document (5.5) : chaque fichier n'est lu qu'une fois par document
 * (par cible écrite), sauf rechargement. Le cache garde des `Blob`, jamais des URL :
 * chaque vue d'image crée sa propre URL `blob:` et la révoque quand elle disparaît
 * (`rich-image.ts`). Vider le cache (nouveau document, changement de chemin,
 * fermeture de l'onglet) libère les `Blob`.
 */
import type { ImageFailure, ImageLoad, ImageSource } from "../editor/types";
import { isAppError, type DocId, type LoadedImage } from "../ipc";

export interface ImageCacheDeps {
  /** `read_image` (ou un double dans les tests). */
  readonly read: (docId: DocId | null, target: string) => Promise<LoadedImage>;
  /** Identifiant du document au moment de la lecture (`null` : jamais enregistré). */
  readonly docId: () => DocId | null;
}

/** `kind` de l'erreur Rust → raison affichée. */
export function imageFailure(error: unknown): ImageFailure {
  if (!isAppError(error)) return "other";
  switch (error.kind) {
    case "documentNotSaved":
    case "unknownDocument":
      return "notSaved";
    case "notFound":
      return "notFound";
    case "imageTooLarge":
      return "tooLarge";
    case "notAnImage":
      return "notAnImage";
    case "networkPathRefused":
      return "network";
    case "permissionDenied":
      return "denied";
    case "imageNotLocal":
      return "notLocal";
    default:
      return "other";
  }
}

/** Abonnés prévenus à chaque vidage d'un cache (tous documents confondus). */
const clearListeners = new Set<() => void>();

export class ImageCache implements ImageSource {
  /**
   * Prévient à chaque `clear` d'un cache, quel qu'il soit : les vues d'image du
   * document affiché vérifient alors leur document (`ImageSource.onScopeChange`).
   */
  static onAnyClear(listener: () => void): () => void {
    clearListeners.add(listener);
    return () => {
      clearListeners.delete(listener);
    };
  }

  readonly #deps: ImageCacheDeps;
  #entries = new Map<string, Promise<ImageLoad>>();

  constructor(deps: ImageCacheDeps) {
    this.#deps = deps;
  }

  /** Identité du contenu du cache : change à chaque `clear` (voir `ImageSource.scope`). */
  scope(): unknown {
    return this.#entries;
  }

  /** Nombre de cibles en cache (tests). */
  get size(): number {
    return this.#entries.size;
  }

  load(target: string): Promise<ImageLoad> {
    const existing = this.#entries.get(target);
    if (existing) return existing;
    const entries = this.#entries;
    const pending = this.#deps.read(this.#deps.docId(), target).then(
      (image): ImageLoad => ({
        ok: true,
        // Le type vient de Rust (signature du contenu), jamais de l'extension.
        blob: new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: image.mime }),
      }),
      (error: unknown): ImageLoad => {
        const reason = imageFailure(error);
        // Une erreur passagère (« document pas encore enregistré », droits) ne
        // reste pas en cache : l'image sera relue au prochain affichage.
        if (reason === "notSaved" || reason === "other" || reason === "denied") {
          if (entries.get(target) === pending) entries.delete(target);
        }
        return { ok: false, reason };
      },
    );
    this.#entries.set(target, pending);
    return pending;
  }

  /** Oublie toutes les images (nouveau document, changement de chemin, fermeture). */
  clear(): void {
    this.#entries = new Map();
    for (const listener of [...clearListeners]) listener();
  }
}
