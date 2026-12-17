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
// Usage : pnpm build && node scripts/check-bundle.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const FORBIDDEN =
  /[\\/](@milkdown|prosemirror-[a-z-]+|remark-[a-z-]+|micromark[a-z-]*|mdast-[a-z-]+|katex|lowlight|highlight\.js|mermaid|@mermaid-js)[\\/]/;
const KATEX = /[\\/]katex[\\/]/;
const MERMAID = /[\\/](mermaid|@mermaid-js)[\\/]|mermaid-render\.ts/;
const HIGHLIGHTER = /[\\/](lowlight|highlight\.js)[\\/]/;
const GRAMMAR = /[\\/]highlight\.js[\\/](?:es|lib)[\\/]languages[\\/]/;
const report = JSON.parse(readFileSync(join("dist", ".vite", "bundle-modules.json"), "utf8"));
const byFile = new Map(report.map((chunk) => [chunk.fileName, chunk]));

// Paquet initial = point d'entrée + tout ce qu'il importe statiquement.
const initial = new Set();
const visit = (file) => {
  if (initial.has(file)) return;
  initial.add(file);
  for (const dep of byFile.get(file)?.imports ?? []) visit(dep);
};
for (const chunk of report) if (chunk.isEntry) visit(chunk.fileName);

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

// Phase 5 : le fichier du mode formaté ne contient ni KaTeX ni le surligneur.
const rich = lazy.filter((c) => c.modules.some((id) => id.includes("@milkdown")));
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
