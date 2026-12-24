// V1 (0.4.0) : les installateurs associent les fichiers .pmd à Celvrite (décision 10),
// à côté de .md et .markdown. Un .pmd qui n'est pas du PMD (PageMaker) est refusé
// clairement à l'ouverture (test Rust `refus_clairs_a_l_ouverture_et_rien_d_inscrit`).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

interface Association {
  ext: string[];
  name: string;
  role: string;
  mimeType: string;
}
const conf = JSON.parse(readFileSync(join(process.cwd(), "src-tauri/tauri.conf.json"), "utf8")) as {
  bundle: { fileAssociations: Association[] };
};

describe("V1 (0.4.0) : association des fichiers .pmd", () => {
  it("Markdown et Portable Markdown, ouverts en éditeur", () => {
    const [markdown, pmd] = conf.bundle.fileAssociations;
    expect(markdown?.ext).toEqual(["md", "markdown"]);
    expect(pmd).toEqual({
      ext: ["pmd"],
      name: "Celvrite.PortableMarkdown",
      description: "Document Portable Markdown",
      role: "Editor",
      mimeType: "text/x-pmd",
      rank: "Default",
    });
  });
});
