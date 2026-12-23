/**
 * P1 (0.3.0) : les cinq faces intégrables aux fichiers PMD (sous-ensembles de Noto,
 * `src/export/fonts/README.md`).
 *
 * Chaque face est chargée par son propre `import()` (`?inline` : le fichier devient une
 * chaîne `data:` base64), seulement si le document l'utilise. Ce module n'est importé
 * que par l'export PMD, lui-même chargé à la demande : aucune police dans le paquet
 * initial (`scripts/check-bundle.mjs`).
 */

/** Face d'une police intégrée. */
export type PmdFaceId =
  "serif-regular" | "serif-italic" | "serif-bold" | "serif-bold-italic" | "mono-regular";

export interface PmdFace {
  readonly id: PmdFaceId;
  readonly family: "Noto Serif" | "Noto Sans Mono";
  readonly weight: 400 | 700;
  readonly style: "normal" | "italic";
}

/** Ordre fixe (sections `%PMD:asset` et règles `@font-face` écrites dans cet ordre). */
export const PMD_FACES: readonly PmdFace[] = [
  { id: "serif-regular", family: "Noto Serif", weight: 400, style: "normal" },
  { id: "serif-italic", family: "Noto Serif", weight: 400, style: "italic" },
  { id: "serif-bold", family: "Noto Serif", weight: 700, style: "normal" },
  { id: "serif-bold-italic", family: "Noto Serif", weight: 700, style: "italic" },
  { id: "mono-regular", family: "Noto Sans Mono", weight: 400, style: "normal" },
];

/** Ligne de crédit écrite en commentaire dans la section de style (licence OFL 1.1). */
export const PMD_FONT_CREDIT =
  "Fonts: subsets of Noto Serif and Noto Sans Mono 2.015, Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic), SIL Open Font License, Version 1.1 (https://openfontlicense.org).";

const LOADERS: Record<PmdFaceId, () => Promise<{ default: string }>> = {
  "serif-regular": () => import("./fonts/noto-serif-regular.ttf?inline"),
  "serif-italic": () => import("./fonts/noto-serif-italic.ttf?inline"),
  "serif-bold": () => import("./fonts/noto-serif-bold.ttf?inline"),
  "serif-bold-italic": () => import("./fonts/noto-serif-bold-italic.ttf?inline"),
  "mono-regular": () => import("./fonts/noto-sans-mono-regular.ttf?inline"),
};

/** Contenu de la face, en base64 (sans le préfixe `data:`). */
export async function loadPmdFace(id: PmdFaceId): Promise<string> {
  const url = (await LOADERS[id]()).default;
  const comma = url.indexOf(",");
  if (!url.startsWith("data:") || comma < 0 || !url.slice(0, comma).endsWith(";base64")) {
    throw new Error(`police ${id} : chargement inattendu`);
  }
  return url.slice(comma + 1);
}
