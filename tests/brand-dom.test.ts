// @vitest-environment jsdom
/**
 * 7.3 : identité de Celvrite dans l'interface (symbole de la barre, « À propos »).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_VERSION, REPOSITORY_URL, createAboutSection, createBrandMark } from "../src/ui/brand";
import { t } from "../src/i18n";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");

describe("7.3 : symbole dans la barre d'outils", () => {
  it("symbole et mot « Celvrite », décoratifs (aria-hidden), sans lien ni bouton", () => {
    const mark = createBrandMark();
    expect(mark.getAttribute("aria-hidden")).toBe("true");
    const img = mark.querySelector("img");
    expect(img?.getAttribute("alt")).toBe("");
    expect(img?.getAttribute("src")).toMatch(/icon\.svg/u);
    expect(img?.getAttribute("src")).not.toMatch(/^data:/u);
    expect(mark.textContent).toBe(t.appName);
    expect(mark.querySelectorAll("a, button")).toHaveLength(0);
  });

  it("CSS : largeur fixe, ni coupé ni réduit (la barre passe à la ligne pareil dans les deux modes)", () => {
    const css = read("src", "styles", "main.css");
    const rule = /\.ml-brand \{([^}]*)\}/u.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/flex:\s*none/u);
    expect(/\.ml-brand__name \{([^}]*)\}/u.exec(css)?.[1]).toMatch(/white-space:\s*nowrap/u);
  });

  it("le mot « Celvrite » de la barre est du texte de l'interface, pas logo.svg", () => {
    expect(createBrandMark().querySelector("img")?.getAttribute("src")).not.toMatch(/logo/u);
  });
});

describe("7.3 : « À propos de Celvrite »", () => {
  it("titre, symbole et nom en texte (N3), version, licence, dépôt en texte", () => {
    const about = createAboutSection();
    expect(about.querySelector("h3")?.textContent).toBe(t.brand.aboutTitle);
    expect(about.getAttribute("aria-labelledby")).toBe(about.querySelector("h3")?.id);
    // N3 (0.2.0) : plus de logo dessiné (il porte encore l'ancien nom) ; le symbole
    // et le nom en texte, décoratifs (le titre dit déjà le nom).
    const mark = about.querySelector(".ml-about__mark");
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    const images = [...about.querySelectorAll("img")];
    expect(images).toHaveLength(1);
    expect(images[0]?.getAttribute("src")).toMatch(/icon\.svg/u);
    expect(images[0]?.alt).toBe("");
    expect(about.querySelector(".ml-about__name")?.textContent).toBe("Celvrite");
    expect(about.innerHTML).not.toMatch(/logo(-dark)?\.svg/u);
    const facts = [...about.querySelectorAll("dd")].map((d) => d.textContent);
    expect(facts).toEqual([APP_VERSION, "MIT", REPOSITORY_URL]);
    // Aucun lien : l'adresse est seulement affichée (aucune permission ajoutée).
    expect(about.querySelectorAll("a")).toHaveLength(0);
    expect(REPOSITORY_URL).toBe("https://github.com/EsyrisX/Celvrite");
  });

  it("D4 : une ligne mentionne THIRD-PARTY-NOTICES.md, fichier inclus dans les installateurs", () => {
    const about = createAboutSection();
    const line = about.querySelector(".ml-about__notices");
    expect(line?.textContent).toBe(t.brand.thirdParty);
    expect(line?.textContent).toContain("THIRD-PARTY-NOTICES.md");
    const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
      bundle: { resources?: Record<string, string> };
    };
    expect(conf.bundle.resources).toEqual({
      "../THIRD-PARTY-NOTICES.md": "THIRD-PARTY-NOTICES.md",
    });
    const notices = read("THIRD-PARTY-NOTICES.md");
    // Textes exigés : Mermaid et ses parties d3 (BSD-3-Clause, ISC), highlight.js,
    // polices de KaTeX (OFL 1.1), notify (CC0), crates Apache-2.0 et MIT.
    for (const needle of [
      "| mermaid |",
      "d3-sankey",
      "BSD 3-Clause",
      "ISC License",
      "| highlight.js |",
      "SIL OPEN FONT LICENSE",
      "Reserved Font Names KaTeX_AMS",
      "| notify | 9.0.1 | CC0-1.0 |",
      "Creative Commons",
      "Apache License",
      "MIT License",
    ]) {
      expect(notices, needle).toContain(needle);
    }
    // Chaque dépendance directe y figure (fichier à régénérer : pnpm notices).
    const pkg = JSON.parse(read("package.json")) as { dependencies: Record<string, string> };
    for (const name of Object.keys(pkg.dependencies))
      expect(notices, name).toContain(`| ${name} |`);
    const cargo = read("src-tauri", "Cargo.toml");
    const deps = /\[dependencies\]\n([\s\S]*?)(?:\n\[|$)/u.exec(cargo)?.[1] ?? "";
    for (const m of deps.matchAll(/^([a-z0-9_-]+)\s*=/gmu)) {
      expect(notices, m[1]).toContain(`| ${m[1] ?? ""} |`);
    }
  });

  it("CSS : symbole et nom de « À propos », adresse sélectionnable, panneau qui défile", () => {
    const css = read("src", "styles", "main.css");
    expect(css).toMatch(/\.ml-about__mark \{[^}]*display: flex/u);
    expect(css).not.toMatch(/ml-about__logo/u);
    expect(read("src", "styles", "main.css")).toMatch(/\.ml-about__url \{[^}]*user-select: text/u);
    // Le panneau, plus haut avec « À propos », défile au lieu de cacher ses boutons.
    expect(/\.ml-dialog \{([^}]*)\}/u.exec(css)?.[1]).toMatch(
      /max-height:[^;]*vh[^;]*;\s*[^}]*overflow-y: auto/u,
    );
  });

  it("une seule version partout : package.json, Cargo.toml, Cargo.lock, tauri.conf.json", () => {
    const cargo = /^version = "([^"]+)"$/mu.exec(read("src-tauri", "Cargo.toml"))?.[1];
    const tauri = (JSON.parse(read("src-tauri", "tauri.conf.json")) as { version: string }).version;
    // S1 (0.1.1) : Cargo.lock aussi, sinon `cargo build --locked` le réécrirait.
    const lock = /\[\[package\]\]\nname = "celvrite"\nversion = "([^"]+)"/u.exec(
      read("src-tauri", "Cargo.lock"),
    )?.[1];
    expect(APP_VERSION).toBe(cargo);
    expect(APP_VERSION).toBe(tauri);
    expect(APP_VERSION).toBe(lock);
  });
});

describe("7.1 / 7.3 : nom, identifiant, CSP", () => {
  const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
    productName: string;
    identifier: string;
    app: { windows: { title: string }[]; security: { csp: string } };
    bundle: {
      fileAssociations: { name: string }[];
      publisher?: string;
      windows?: { nsis?: { languages?: string[] }; wix?: { language?: string[] } };
    };
  };

  it("L4 : installateurs Windows en anglais et en français", () => {
    // NSIS : un seul installateur, langue de Windows (anglais si ni l'un ni l'autre).
    expect(conf.bundle.windows?.nsis?.languages).toEqual(["English", "French"]);
    // WiX : un MSI par langue (Tauri ne sait pas choisir selon Windows dans un seul MSI).
    expect(conf.bundle.windows?.wix?.language).toEqual(["en-US", "fr-FR"]);
  });

  it("L1 : éditeur des installateurs « EsyrisX » (sinon Tauri afficherait « github », tiré de l'identifiant)", () => {
    expect(conf.bundle.publisher).toBe("EsyrisX");
    // Même éditeur que les auteurs de Cargo.toml (champ Maintainer des paquets Linux).
    expect(read("src-tauri", "Cargo.toml")).toMatch(/^authors = \["EsyrisX"\]$/mu);
  });

  it("Celvrite, io.github.esyrisx.celvrite, Celvrite.Markdown", () => {
    expect(conf.productName).toBe("Celvrite");
    expect(conf.identifier).toBe("io.github.esyrisx.celvrite");
    // M2 : titre initial neutre (aucune langue), remplacé par l'interface (title.ts).
    expect(conf.app.windows[0]?.title).toBe("Celvrite");
    expect(conf.bundle.fileAssociations[0]?.name).toBe("Celvrite.Markdown");
    expect(t.appName).toBe("Celvrite");
    expect(read("index.html")).toContain("<title>Celvrite</title>");
  });

  it("CSP inchangée par l'identité (les SVG sont des fichiers de l'application)", () => {
    expect(conf.app.security.csp).toBe(
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: asset: http://asset.localhost; connect-src ipc: http://ipc.localhost",
    );
  });

  it("les SVG du pack ne contiennent ni script, ni gestionnaire, ni ressource externe", () => {
    for (const name of ["icon.svg", "logo.svg", "logo-dark.svg", "favicon.svg"]) {
      const svg = read("assets", "brand", name);
      expect(svg, name).not.toMatch(
        /<script|\son[a-z]+=|href=|url\(|@import|<image|foreignObject/iu,
      );
    }
  });

  it("le HTML exporté reste neutre : ni logo ni couleurs de Celvrite", () => {
    for (const file of ["render.ts", "styles.ts"]) {
      const source = read("src", "export", file).toLowerCase();
      for (const brand of ["#3044ef", "#3de7ab", "#0c1930", "assets/brand"]) {
        expect(source, `${file} : ${brand}`).not.toContain(brand);
      }
    }
  });
});
