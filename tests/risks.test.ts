import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { detectRichModeRisks } from "../src/markdown/risks";

const fixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");

describe("detectRichModeRisks sur le corpus", () => {
  it.each([
    ["01-basics.md", []],
    ["02-lists.md", []],
    ["03-blocks.md", []],
    ["04-alternative-syntax.md", []],
    ["05-html.md", ["rawHtml"]],
    ["06-front-matter.md", ["frontMatter"]],
    ["07-footnotes.md", []],
    ["08-reference-links.md", ["referenceLinks"]],
    ["09-edge-cases.md", []],
    ["10-wiki-links-and-tags.md", ["wikiLinks"]],
    // 5.2 : les formules ne sont plus un risque (restituées à l'identique).
    ["13-math.md", []],
    ["14-code.md", []],
  ])("%s -> %j", (name, expected) => {
    expect(detectRichModeRisks(fixture(name))).toEqual(expected);
  });
});

describe("detectRichModeRisks : cas particuliers", () => {
  it.each([
    ["front matter TOML", "+++\ntitle = 'x'\n+++\n\ntexte", ["frontMatter"]],
    ["--- seul en haut n'est pas un front matter", "---\n\ntexte\n", []],
    ["définition dans une citation", "> [a]: https://x.y\n", ["referenceLinks"]],
    ["note de bas de page n'est pas un lien de référence", "[^1]: note\n", []],
    ["formule en ligne : plus un risque (5.2)", "on a $x^2$ ici\n", []],
    ["formule d'une lettre : plus un risque (5.2)", "soit $x$\n", []],
    ["prix en dollars", "Prix : 5 $ et 10 $\n", []],
    ["dollar échappé", "\\$x$\n", []],
    ["bloc $$ : plus un risque (5.2)", "$$\na\n$$\n", []],
    ["balise HTML", "a <kbd>b</kbd>\n", ["rawHtml"]],
    ["commentaire HTML", "<!-- c -->\n", ["rawHtml"]],
    ["lien automatique", "<https://tauri.app> <moi@ex.com>\n", []],
    ["HTML échappé", "\\<b> pas du HTML\n", []],
    ["inégalités", "a < b et c > d, x <3\n", []],
    ["lien wiki", "voir [[Page]]\n", ["wikiLinks"]],
    ["lien wiki avec texte", "voir [[Page|texte]]\n", ["wikiLinks"]],
    ["hashtag seul : pas d'avertissement", "#tag en début de ligne\n", []],
    ["case de liste de tâches, pas un lien wiki", "- [ ] tâche\n", []],
    ["lien Markdown entre crochets, pas un lien wiki", "[[1]](https://x.y)\n", []],
  ])("%s", (_label, markdown, expected) => {
    expect(detectRichModeRisks(markdown)).toEqual(expected);
  });

  it("ignore le contenu des blocs de code et du code en ligne", () => {
    const md = [
      "```html",
      "<div>exemple</div>",
      "[a]: https://x.y",
      "$x$",
      "```",
      "",
      "~~~~",
      "```",
      "<b>toujours dans le bloc ~~~~</b>",
      "~~~~",
      "",
      "Le code `<b>`, ``$x$`` et `[[Page]]` ne comptent pas.",
    ].join("\n");
    expect(detectRichModeRisks(md)).toEqual([]);
  });

  it("renvoie chaque risque une seule fois, dans un ordre fixe", () => {
    const md = "---\na: 1\n---\n<b>x</b> $y$\n\n[r]: u\n<i>z</i> [[w]]\n";
    expect(detectRichModeRisks(md)).toEqual([
      "frontMatter",
      "referenceLinks",
      "wikiLinks",
      "rawHtml",
    ]);
  });
});
