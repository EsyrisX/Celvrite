/**
 * Rendu des diagrammes Mermaid (5.3). Module chargé UNIQUEMENT par `import()`
 * depuis `rich-mermaid.ts`, au premier bloc `mermaid` rencontré : ni Mermaid ni ce
 * fichier ne sont dans le paquet initial ou dans celui du mode formaté
 * (`scripts/check-bundle.mjs`).
 *
 * Mermaid 13 dessine sans DOM : `render` renvoie une chaîne SVG et ne touche jamais à
 * la page (aucun élément ajouté au `body`, même en erreur : testé). Les étiquettes
 * sont du texte SVG (`<text>`), jamais du HTML dans un `foreignObject` (la v13 a
 * retiré `htmlLabels`) : elles s'affichent donc aussi dans une balise `<img>`.
 *
 * Sécurité : `securityLevel: "strict"` ; sans le greffon d'interactions, les
 * directives `click … call` sont ignorées et les liens `javascript:` retirés ; le SVG
 * n'est jamais inséré dans la page, il est affiché par une image `data:` (aucun
 * script, aucune ressource chargée, aucun accès au DOM de l'application).
 */
import { createMermaid, MermaidError, type Mermaid } from "mermaid";

/**
 * Thème d'un diagramme. `light` / `dark` : couleurs de Celvrite (7.3), selon le thème de
 * l'interface. `neutral` : thème « default » de Mermaid, pour le HTML exporté (document
 * de l'utilisateur : ni logo ni couleurs de Celvrite).
 */
export type DiagramTheme = "light" | "dark" | "neutral";

/**
 * 7.3 : couleurs de Celvrite pour le thème « base » de Mermaid (qui en dérive les autres).
 * Texte : #111827 sur fonds clairs, #f3f5f9 sur fonds sombres. Bleu électrique et vert
 * menthe seulement en bordures et traits (jamais en texte), chacun sur le fond où il
 * contraste (bleu sur clair, menthe sur sombre).
 */
export const BRAND_DIAGRAM_COLORS: Readonly<
  Record<"light" | "dark", Readonly<Record<string, string | boolean>>>
> = {
  light: {
    darkMode: false,
    background: "#ffffff",
    primaryColor: "#eef0fe",
    primaryTextColor: "#111827",
    primaryBorderColor: "#3044ef",
    secondaryColor: "#e7fbf4",
    tertiaryColor: "#f5f7fa",
    lineColor: "#4b5563",
    textColor: "#111827",
    mainBkg: "#eef0fe",
    nodeBorder: "#3044ef",
    clusterBkg: "#f5f7fa",
    noteBkgColor: "#f5f7fa",
    noteTextColor: "#111827",
  },
  dark: {
    darkMode: true,
    background: "#0c1930",
    primaryColor: "#1c2e50",
    primaryTextColor: "#f3f5f9",
    primaryBorderColor: "#3de7ab",
    secondaryColor: "#13223e",
    tertiaryColor: "#13223e",
    lineColor: "#a3aec2",
    textColor: "#f3f5f9",
    mainBkg: "#1c2e50",
    nodeBorder: "#3de7ab",
    clusterBkg: "#13223e",
    noteBkgColor: "#26457e",
    noteTextColor: "#f3f5f9",
  },
};

export type DiagramResult =
  | {
      readonly ok: true;
      /** Image prête à afficher (`data:image/svg+xml`). */
      readonly src: string;
      /** Type détecté par Mermaid (`flowchart-v2`, `sequence`...). */
      readonly type: string;
      /** Titre accessible (`accTitle`), s'il y en a un. */
      readonly title: string | null;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly ok: false;
      /** `SYNTAX`, `LIMIT`, `UNSUPPORTED_DIAGRAM`... ou `INTERNAL`. */
      readonly code: string;
      /** Position (1 et plus) de l'erreur dans la source, si Mermaid la donne. */
      readonly line: number | null;
      readonly column: number | null;
      /** Résumé d'une ligne, en anglais (Mermaid) : infobulle seulement. */
      readonly detail: string;
    };

const instances = new Map<DiagramTheme, Mermaid>();
let counter = 0;

/** Une instance par thème : jamais de `initialize` partagé entre deux rendus. */
function instance(theme: DiagramTheme): Mermaid {
  const existing = instances.get(theme);
  if (existing) return existing;
  const mermaid = createMermaid();
  mermaid.initialize({
    ...(theme === "neutral"
      ? { theme: "default" as const }
      : { theme: "base" as const, themeVariables: { ...BRAND_DIAGRAM_COLORS[theme] } }),
    securityLevel: "strict",
    startOnLoad: false,
    // Mesure du texte par les tables de Mermaid, jamais par un canvas : même
    // résultat partout (et dans les tests).
    deterministic: true,
    // Couleurs écrites en clair : pas de variables CSS ni de `color(from …)` (que
    // les anciens WebKit ne lisent pas), et rien ne dépend de la page.
    output: { cssVariables: false },
  });
  instances.set(theme, mermaid);
  return mermaid;
}

/** SVG → image `data:` (UTF-8, encodée pour l'URL). */
export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const decodeEntities = (text: string): string =>
  text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");

/** Rend `source` pour le thème donné. Ne lève jamais : une erreur est un résultat. */
export async function renderDiagram(source: string, theme: DiagramTheme): Promise<DiagramResult> {
  try {
    const { svg, diagramType, width, height } = await instance(theme).render(
      `ml-diagram-${++counter}`,
      source,
    );
    const title = /<title\b[^>]*>([^<]*)<\/title>/u.exec(svg)?.[1];
    return {
      ok: true,
      src: svgToDataUrl(svg),
      type: diagramType,
      title: title ? decodeEntities(title).trim() || null : null,
      width,
      height,
    };
  } catch (error) {
    if (error instanceof MermaidError) {
      return {
        ok: false,
        code: error.code,
        line: error.line > 0 ? error.line : null,
        column: error.column > 0 ? error.column : null,
        detail: error.shortMessage,
      };
    }
    return {
      ok: false,
      code: "INTERNAL",
      line: null,
      column: null,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
