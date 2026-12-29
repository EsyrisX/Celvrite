/**
 * 6.11 : base commune à tous les formats d'export.
 *
 * Un format = une implémentation de `ExportFormat`. HTML (6.12) et PDF (6.13) sont
 * les deux premières ; ajouter un format (par exemple un futur PMD) revient à
 * ajouter une implémentation et sa ligne dans `formats.ts`, sans rien changer
 * ailleurs. Rust ne connaît que les formats qu'il écrit lui-même (`export.rs`).
 *
 * Règles communes, garanties par le contrôleur (`commands/export.ts`) :
 * - l'export ne modifie jamais le document ni son état « enregistré » ;
 * - si la liste des pertes n'est pas vide, une question la montre AVANT l'écriture
 *   (jamais de perte silencieuse) ;
 * - images locales : lues par `read_image` (même contrôle qu'à l'écran : taille,
 *   signature, chemins réseau refusés), jamais par un autre chemin d'accès au disque ;
 * - le front ne choisit jamais le chemin écrit (dialogue ouvert par Rust).
 */
import type { DocId, LoadedImage, MarkdownPdfCheck } from "../ipc";
import type { PdfPageSize } from "../settings";

/**
 * Formats proposés. I1 (0.5.0, D1) : `pdf` est le nouveau PDF (`pmd-layout`, trois
 * systèmes) ; `print` l'ancienne impression (Windows seulement).
 */
export type ExportFormatId = "html" | "pdf" | "print" | "pmd";

/** Formats écrits par Rust (`src-tauri/src/export.rs`, `ExportFormat`). */
export type { WrittenFormatId } from "../ipc";
import type { WrittenFormatId } from "../ipc";

/** Sortes de pertes ou de dégradations (texte dans `fr.ts`, `export.losses`). */
export type LossKind =
  | "rawHtml"
  | "frontMatter"
  | "wikiLinks"
  | "remoteImage"
  | "unsavedImage"
  | "unreadableImage"
  | "unsupportedImage"
  | "diagramError"
  | "unsafeLink"
  | "relativeLink"
  // P2 (0.3.0) : pertes propres au format PMD.
  | "frontMatterDropped"
  | "unknownAnchor"
  | "imageFormat"
  // P1 (0.5.0, D6) : SVG que pmd-layout ne dessine pas (texte, dégradé, motif...).
  | "svgNotDrawn"
  | "math"
  | "diagram"
  | "codeColors"
  | "footnotes"
  // X2 (0.4.0) : export HTML d'un document PMD (`pmd_export_info`).
  | "pmdAssetImages"
  | "pmdDirectives"
  | "pmdAttributes"
  | "pmdStyle"
  | "pmdFonts"
  | "pmdForm"
  | "pmdComments"
  | "pmdSignature";

/** Ordre d'affichage des pertes dans la question. */
export const LOSS_ORDER: readonly LossKind[] = [
  "frontMatter",
  "rawHtml",
  "wikiLinks",
  "unsafeLink",
  "relativeLink",
  "remoteImage",
  "unsupportedImage",
  "unsavedImage",
  "unreadableImage",
  "diagramError",
  "frontMatterDropped",
  "unknownAnchor",
  "imageFormat",
  "svgNotDrawn",
  "math",
  "diagram",
  "codeColors",
  "footnotes",
  "pmdAssetImages",
  "pmdDirectives",
  "pmdAttributes",
  "pmdStyle",
  "pmdFonts",
  "pmdForm",
  "pmdComments",
  "pmdSignature",
];

/** Pertes comptées par sorte (une sorte absente : rien de perdu). */
export type Losses = ReadonlyMap<LossKind, number>;

/** Document à exporter : ce que le format a le droit de savoir. */
export interface ExportSource {
  readonly markdown: string;
  /** Nom affiché du document (titre de la page, nom proposé). */
  readonly name: string;
  /** `null` : document jamais enregistré (images relatives introuvables). */
  readonly docId: DocId | null;
  /**
   * X2 (0.4.0) : corps d'un document PMD. Ses images `asset:` sont comptées par la
   * perte PMD (pas comme format non pris en charge) ; `title` (métadonnées) donne le
   * titre de la page.
   */
  readonly pmd?: { readonly title: string | null };
}

/** Services fournis à un format (injectés : testables sans Tauri). */
export interface ExportServices {
  /** `read_image` : seul chemin d'accès aux images locales. */
  readImage(docId: DocId | null, target: string): Promise<LoadedImage>;
  /**
   * I1, I2 (0.5.0) : le document PMD du nouvel export PDF se met-il en page
   * (`check_markdown_pdf`) ? Absent : le format PDF échoue avec un message.
   */
  checkPdf?(pmd: string): Promise<MarkdownPdfCheck>;
  /** I3 (0.5.0, D4) : page du PDF choisie dans les Paramètres, lue à chaque export (A4 si absent). */
  pdfPage?(): PdfPageSize;
}

/** Résultat d'un format. */
export type ExportOutput =
  /** Fichier à écrire par Rust (`export_file`), dans le format `format`. */
  | {
      readonly kind: "file";
      readonly format: WrittenFormatId;
      readonly content: string;
      readonly losses: Losses;
    }
  /**
   * I1 (0.5.0) : nouveau PDF. `pmd` est le document PMD en mémoire, déjà vérifié par
   * Rust ; Rust le met en page et écrit le PDF après « Exporter sous »
   * (`export_markdown_pdf`). Le document PMD n'est jamais écrit.
   */
  | { readonly kind: "pdf"; readonly pmd: string; readonly losses: Losses }
  /** Page à imprimer (le dialogue d'impression du système écrit le fichier). */
  | { readonly kind: "print"; readonly html: string; readonly losses: Losses }
  /**
   * R2 (0.3.0) : export refusé par le format (PMD : caractères sans glyphe, plus de
   * 32 niveaux d'imbrication). `message` est montré tel quel ; rien n'est écrit et
   * aucun dialogue n'est ouvert.
   */
  | {
      readonly kind: "refused";
      readonly message: string;
      /**
       * I4 (0.5.0, D3) : sous Windows, le refus propose « Imprimer… » (ancienne
       * impression, qui passe par le rendu HTML et n'a pas ces limites).
       */
      readonly printFallback?: boolean;
    };

export interface ExportFormat {
  readonly id: ExportFormatId;
  /** Extension du fichier produit (sans point). */
  readonly extension: string;
  /** Libellé du filtre du dialogue « Exporter sous ». */
  readonly filterLabel: string;
  /** Titre du dialogue « Exporter sous ». */
  readonly dialogTitle: string;
  /** I2 (0.5.0, D2) : titre propre de la question des pertes (sinon le titre commun). */
  readonly lossesTitle?: string;
  /**
   * Ce qui sera perdu ou dégradé dans ce format, d'après le Markdown seul (analyse
   * pure, sans lecture de fichier). Les pertes découvertes pendant la production
   * (image illisible, diagramme invalide) s'y ajoutent dans `produce`.
   */
  losses(source: ExportSource): Losses;
  /** Produit le résultat ; ses `losses` comprennent celles de `losses()` (sauf refus). */
  produce(source: ExportSource, services: ExportServices): Promise<ExportOutput>;
}

/** Ajoute `count` pertes de la sorte `kind` (rien si `count` vaut 0). */
export function addLoss(losses: Map<LossKind, number>, kind: LossKind, count = 1): void {
  if (count <= 0) return;
  losses.set(kind, (losses.get(kind) ?? 0) + count);
}

/** Réunit deux listes de pertes. */
export function mergeLosses(a: Losses, b: Losses): Losses {
  const out = new Map(a);
  for (const [kind, count] of b) addLoss(out, kind, count);
  return out;
}
