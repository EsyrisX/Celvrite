// @vitest-environment jsdom
/**
 * 7.3 : couleurs de Celvrite dans les diagrammes Mermaid (thèmes clair et sombre de
 * l'interface), et thème neutre pour le HTML exporté.
 */
import { describe, expect, it } from "vitest";
import { BRAND_DIAGRAM_COLORS, renderDiagram } from "../src/editor/mermaid-render";

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
};

const svgOf = async (theme: "light" | "dark" | "neutral"): Promise<string> => {
  const result = await renderDiagram("flowchart LR\n  A[Début] --> B[Fin]", theme);
  if (!result.ok) throw new Error(result.detail);
  return decodeURIComponent(result.src.slice(result.src.indexOf(",") + 1)).toLowerCase();
};

describe.each(["light", "dark"] as const)("7.3 : diagrammes, thème %s", (theme) => {
  const c = BRAND_DIAGRAM_COLORS[theme] as Record<string, string>;
  it.each([
    ["primaryTextColor", "primaryColor", 4.5],
    ["textColor", "background", 4.5],
    ["noteTextColor", "noteBkgColor", 4.5],
    ["primaryTextColor", "mainBkg", 4.5],
    ["lineColor", "background", 3],
    ["nodeBorder", "background", 3],
    ["primaryBorderColor", "background", 3],
  ] as const)("%s sur %s : au moins %s:1", (fg, bg, min) => {
    const ratio = contrast(c[fg] ?? "", c[bg] ?? "");
    expect(ratio, `${fg} / ${bg} : ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
  });
});

describe("7.3 : couleurs appliquées", () => {
  it("clair : bordures bleu électrique ; sombre : vert menthe ; texte lisible", async () => {
    const light = await svgOf("light");
    expect(light).toContain("#3044ef");
    expect(light).not.toContain("#3de7ab");
    const dark = await svgOf("dark");
    expect(dark).toContain("#3de7ab");
    expect(dark).toContain("#f3f5f9");
  }, 30_000);

  it("export (neutre) : aucune couleur de Celvrite", async () => {
    const neutral = await svgOf("neutral");
    for (const brand of ["#3044ef", "#3de7ab", "#0c1930"]) expect(neutral).not.toContain(brand);
  }, 30_000);
});
