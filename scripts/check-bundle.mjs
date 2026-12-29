// Vérifie, après `vite build`, que le paquet chargé au démarrage ne contient
// pas le mode formaté (Milkdown, ProseMirror, remark/micromark), qui doit
// n'être chargé que par `import()` au premier passage en mode formaté.
//
// Phase 5 (5.1, 5.2) : KaTeX et le surligneur (lowlight, grammaires
// highlight.js) ne sont jamais dans le paquet initial, ni dans le fichier du
// mode formaté : KaTeX est chargé à la première formule, chaque grammaire à
// part, seulement si un bloc l'utilise.
//
// Phase 5 (5.3) : Mermaid non plus (ni le module `mermaid-render.ts`) : il n'est
// chargé qu'au premier bloc `mermaid` rendu.
//
// Phase 6 (6.11 à 6.13) : le rendu de l'export (remark, mdast/hast, KaTeX, polices
// intégrées, `src/export/render.ts`...) n'est jamais dans le paquet initial : il est
// chargé au premier export. Seuls les libellés des formats (`export/formats.ts`),
// le contrôleur et le cadre d'impression y sont.
//
// Phase 7 (P4) : le langage Markdown du mode brut (lang-markdown, qui importe les
// langages HTML, CSS et JavaScript) est dans un fichier à part, chargé avant la
// création des éditeurs. Liste `MUST_BE_LAZY` à la fin de ce fichier.
//
// 0.3.0 (P1, P2) : l'export PMD (`src/export/pmd*.ts`, `sfnt.ts`) et ses polices
// (`src/export/fonts/`) ne sont jamais dans le paquet initial.
//
// 0.4.0 (X4, décision 14) : aucun dictionnaire de l'interface (`src/i18n/fr.ts`,
// `en.ts`) dans le paquet initial ; chacun dans un fichier chargé à la demande (règle
// testée dans `scripts/bundle-rules.mjs`).
//
// Usage : pnpm build && node scripts/check-bundle.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { dictionaryCheck, initialFiles } from "./bundle-rules.mjs";

const FORBIDDEN =
  /[\\/](@milkdown|prosemirror-[a-z-]+|remark-[a-z-]+|micromark[a-z-]*|mdast-[a-z-]+|hast-util-[a-z-]+|katex|lowlight|highlight\.js|mermaid|@mermaid-js)[\\/]|src[\\/]export[\\/](?:render|html|pdf|print|sanitize|styles|katex-fonts|pmd[a-z-]*|sfnt)\.ts|src[\\/]export[\\/]fonts[\\/]/;
const EXPORT_RENDER = /src[\\/]export[\\/]render\.ts/;
const KATEX = /[\\/]katex[\\/]/;
const MERMAID = /[\\/](mermaid|@mermaid-js)[\\/]|mermaid-render\.ts/;
const HIGHLIGHTER = /[\\/](lowlight|highlight\.js)[\\/]/;
const GRAMMAR = /[\\/]highlight\.js[\\/](?:es|lib)[\\/]languages[\\/]/;
const report = JSON.parse(readFileSync(join("build-report", "bundle-modules.json"), "utf8"));
const byFile = new Map(report.map((chunk) => [chunk.fileName, chunk]));

// Paquet initial = point d'entrée + tout ce qu'il importe statiquement.
const initial = initialFiles(report);

const leaks = [...initial].flatMap((file) =>
  (byFile.get(file)?.modules ?? [])
    .filter((id) => FORBIDDEN.test(id))
    .map((id) => `${file}: ${id}`),
);
const lazy = report.filter((c) => !initial.has(c.fileName));
const lazyHasMilkdown = lazy.some((c) => c.modules.some((id) => id.includes("@milkdown")));

const kb = (n) => `${(n / 1024).toFixed(0)} Ko`;
const initialSize = [...initial].reduce((sum, f) => sum + (byFile.get(f)?.size ?? 0), 0);
const lazySize = lazy.reduce((sum, c) => sum + c.size, 0);
console.log(`Paquet initial : ${initial.size} fichier(s), ${kb(initialSize)} (non compressé)`);
console.log(`Chargé à la demande : ${lazy.length} fichier(s), ${kb(lazySize)}`);

// P2 : objectif décidé par EsyrisX (phase 7, étape 4).
const INITIAL_LIMIT = 450 * 1024;
if (initialSize > INITIAL_LIMIT) {
  console.error(
    `ERREUR : paquet initial de ${kb(initialSize)}, au-delà de ${kb(INITIAL_LIMIT)} (phase 7, étape 4).`,
  );
  process.exit(1);
}

// X4 (0.4.0) : dictionnaires.
const dictionaries = dictionaryCheck(report);
if (dictionaries.leaks.length > 0) {
  console.error("ERREUR : un dictionnaire de l'interface est dans le paquet initial :");
  for (const leak of dictionaries.leaks) console.error(`  ${leak}`);
  process.exit(1);
}
if (dictionaries.missing.length > 0) {
  console.error(
    `ERREUR : dictionnaire introuvable dans les fichiers chargés à la demande : ${dictionaries.missing.join(", ")}.`,
  );
  process.exit(1);
}
console.log("OK : dictionnaires (fr, en) à part, seul celui de la langue active est chargé.");

if (leaks.length > 0) {
  console.error("ERREUR : le mode formaté est présent dans le paquet initial :");
  for (const leak of leaks.slice(0, 20)) console.error(`  ${leak}`);
  process.exit(1);
}
if (!lazyHasMilkdown) {
  console.error("ERREUR : Milkdown introuvable dans les fichiers chargés à la demande.");
  process.exit(1);
}
console.log("OK : Milkdown n'est chargé qu'à la demande.");

// Phase 5 : le mode formaté ne contient ni KaTeX ni le surligneur. 6.12 : « le mode
// formaté » = les fichiers qui contiennent Milkdown ET tout ce qu'ils importent
// statiquement hors du paquet initial (Vite peut mettre dans un fichier commun le code
// partagé avec l'export : remark, micromark).
const richRoots = lazy.filter((c) => c.modules.some((id) => id.includes("@milkdown")));
const richFiles = new Set();
const visitRich = (file) => {
  if (richFiles.has(file) || initial.has(file)) return;
  richFiles.add(file);
  for (const dep of byFile.get(file)?.imports ?? []) visitRich(dep);
};
for (const c of richRoots) visitRich(c.fileName);
const rich = [...richFiles].map((file) => byFile.get(file)).filter(Boolean);
const inRich = rich.flatMap((c) =>
  c.modules
    .filter((id) => KATEX.test(id) || HIGHLIGHTER.test(id) || MERMAID.test(id))
    .map((id) => `${c.fileName}: ${id}`),
);
if (inRich.length > 0) {
  console.error("ERREUR : KaTeX, le surligneur ou Mermaid est dans le fichier du mode formaté :");
  for (const line of inRich.slice(0, 20)) console.error(`  ${line}`);
  process.exit(1);
}
const katexChunks = lazy.filter((c) => c.modules.some((id) => KATEX.test(id)));
if (katexChunks.length === 0) {
  console.error("ERREUR : KaTeX introuvable dans les fichiers chargés à la demande.");
  process.exit(1);
}
const mermaidChunks = lazy.filter((c) => c.modules.some((id) => MERMAID.test(id)));
if (mermaidChunks.length === 0) {
  console.error("ERREUR : Mermaid introuvable dans les fichiers chargés à la demande.");
  process.exit(1);
}
// Une grammaire par fichier : seules les grammaires des langages présents sont chargées.
const grouped = lazy.filter((c) => c.modules.filter((id) => GRAMMAR.test(id)).length > 1);
if (grouped.length > 0) {
  console.error("ERREUR : plusieurs grammaires dans un même fichier :");
  for (const c of grouped) console.error(`  ${c.fileName}`);
  process.exit(1);
}
const grammarCount = lazy.filter((c) => c.modules.some((id) => GRAMMAR.test(id))).length;
const size = (chunks) => kb(chunks.reduce((sum, c) => sum + c.size, 0));
console.log(
  `OK : mode formaté ${size(rich)} ; KaTeX ${size(katexChunks)} à part ; ${grammarCount} grammaires, une par fichier.`,
);
// Mermaid : le cœur (chargé au premier diagramme) et un fichier par type de diagramme.
const mermaidEntry = mermaidChunks.filter((c) =>
  c.modules.some((id) => /mermaid-render\.ts/.test(id)),
);
console.log(
  `OK : Mermaid à part : ${String(mermaidChunks.length)} fichiers, ${size(mermaidChunks)} au total ` +
    `(point d'entrée ${size(mermaidEntry)}).`,
);

// Aucune police intégrée en `data:` : la CSP (`default-src 'self'`) la bloquerait
// (constaté dans l'application avec une police KaTeX ; voir `vite.config.ts`).
const assets = join("dist", "assets");
const inlinedFonts = readdirSync(assets)
  .filter((name) => name.endsWith(".css"))
  .filter((name) => readFileSync(join(assets, name), "utf8").includes("data:font"));
if (inlinedFonts.length > 0) {
  console.error(`ERREUR : police intégrée en data: dans ${inlinedFonts.join(", ")}.`);
  process.exit(1);
}
console.log("OK : aucune police intégrée en data: (CSP inchangée).");

// 6.11 : le rendu de l'export est chargé à la demande, à part du mode formaté.
const exportChunks = lazy.filter((c) => c.modules.some((id) => EXPORT_RENDER.test(id)));
if (exportChunks.length === 0) {
  console.error(
    "ERREUR : le rendu de l'export est introuvable dans les fichiers chargés à la demande.",
  );
  process.exit(1);
}
if (exportChunks.some((c) => c.modules.some((id) => id.includes("@milkdown")))) {
  console.error("ERREUR : le rendu de l'export embarque Milkdown.");
  process.exit(1);
}
console.log(`OK : export à part : ${size(exportChunks)} (rendu), chargé au premier export.`);

// P2, P4 : parties qui doivent rester hors du paquet initial (chargées par `import()`),
// et que l'on doit retrouver dans un fichier chargé à la demande.
const MUST_BE_LAZY = [
  {
    name: "langage Markdown du mode brut (P4 : lang-markdown, HTML, CSS, JavaScript)",
    pattern:
      /src[\\/]editor[\\/]raw-language\.ts|[\\/]@codemirror[\\/]lang-(?:markdown|html|css|javascript)[\\/]|[\\/]@lezer[\\/](?:markdown|html|css|javascript)[\\/]/,
    entry: /src[\\/]editor[\\/]raw-language\.ts/,
  },
  ...[
    ["panneau de paramètres (P2)", "ui[\\\\/]settings-panel"],
    ["dialogues d'insertion (P2)", "ui[\\\\/]insert-dialogs"],
    ["recherche et remplacement (P2)", "ui[\\\\/]find-panel"],
    ["contrôleur d'export (P2)", "commands[\\\\/]export"],
    ["cadre d'impression (P2)", "export[\\\\/]print-frame"],
    ["nouvel export PDF (I1, 0.5.0)", "export[\\\\/]pdf"],
    ["impression, Windows (I1, 0.5.0)", "export[\\\\/]print"],
    ["export PMD (R2, 0.3.0)", "export[\\\\/]pmd"],
    ["écrivain PMD (R2, 0.3.0)", "export[\\\\/]pmd-writer"],
    ["aperçu des fichiers PMD (V2, 0.4.0)", "pmd[\\\\/]view"],
    ["enregistrer sous et refus des fichiers PMD (E1, E2, 0.4.0)", "pmd[\\\\/]save-as"],
  ].map(([name, path]) => {
    const pattern = new RegExp(`src[\\\\/]${path}\\.ts$`);
    return { name, pattern, entry: pattern };
  }),
  // R2 (0.3.0) : chaque face n'est chargée que si le document l'utilise.
  ...[
    "noto-serif-regular",
    "noto-serif-italic",
    "noto-serif-bold",
    "noto-serif-bold-italic",
    "noto-sans-mono-regular",
  ].map((face) => ({
    name: `police ${face} des fichiers PMD (R2, 0.3.0)`,
    pattern: new RegExp(`src[\\\\/]export[\\\\/]fonts[\\\\/]${face}\\.ttf`),
    entry: new RegExp(`src[\\\\/]export[\\\\/]fonts[\\\\/]${face}\\.ttf`),
  })),
];
for (const part of MUST_BE_LAZY) {
  const inInitial = [...initial].flatMap((file) =>
    (byFile.get(file)?.modules ?? []).filter((id) => part.pattern.test(id)),
  );
  if (inInitial.length > 0) {
    console.error(`ERREUR : ${part.name} est dans le paquet initial :`);
    for (const id of inInitial.slice(0, 10)) console.error(`  ${id}`);
    process.exit(1);
  }
  const chunks = lazy.filter((c) => c.modules.some((id) => part.entry.test(id)));
  if (chunks.length === 0) {
    console.error(`ERREUR : ${part.name} introuvable dans les fichiers chargés à la demande.`);
    process.exit(1);
  }
  console.log(`OK : à part : ${part.name}, ${size(chunks)}.`);
}
