/**
 * Nature d'une cible d'image, d'après son écriture seulement (5.5). Partagé par le
 * mode formaté (`editor/rich-image.ts`) et l'export (6.11) : une seule règle pour
 * dire ce qui est distant, local ou refusé.
 */
export type ImageTargetKind = "remote" | "data" | "unsupported" | "local";

export function classifyImageTarget(src: string): ImageTargetKind {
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
