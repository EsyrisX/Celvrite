// P2 (0.2.0) : icônes de l'application tirées du pack de Celvrite.
// - PNG de src-tauri/icons/ : générés par `pnpm tauri icon assets/brand/icon-1024.png`.
// - icon.ico et icon.icns : ceux du pack, copiés tels quels (plus fidèles au dessin
//   vectoriel que ceux générés depuis le PNG pour les tailles de 48 px et plus ;
//   icon.ico a aussi la taille 128 px). Choix expliqué dans ROADMAP.md.
// - Favicon de l'interface : favicon.svg, et favicon.ico en repli.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const bytes = (...p: string[]): Buffer => readFileSync(join(root, ...p));

/** Largeur et hauteur d'un PNG (en-tête IHDR). */
function pngSize(buf: Buffer): [number, number] {
  expect(buf.subarray(1, 4).toString("latin1")).toBe("PNG");
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

describe("P2 : icônes de l'application", () => {
  it("icon.ico et icon.icns de l'application sont ceux du pack", () => {
    for (const file of ["icon.ico", "icon.icns"]) {
      expect(bytes("src-tauri", "icons", file).equals(bytes("assets", "brand", file)), file).toBe(
        true,
      );
    }
  });

  it("icônes déclarées dans tauri.conf.json, PNG aux bonnes tailles", () => {
    const conf = JSON.parse(bytes("src-tauri", "tauri.conf.json").toString("utf8")) as {
      bundle: { icon: string[] };
    };
    expect(conf.bundle.icon).toEqual([
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico",
    ]);
    expect(pngSize(bytes("src-tauri", "icons", "32x32.png"))).toEqual([32, 32]);
    expect(pngSize(bytes("src-tauri", "icons", "128x128.png"))).toEqual([128, 128]);
    expect(pngSize(bytes("src-tauri", "icons", "128x128@2x.png"))).toEqual([256, 256]);
    expect(pngSize(bytes("assets", "brand", "icon-1024.png"))).toEqual([1024, 1024]);
  });

  it("favicon de l'interface : favicon.svg, favicon.ico en repli", () => {
    const html = bytes("index.html").toString("utf8");
    expect(html).toContain(
      '<link rel="icon" type="image/svg+xml" href="/assets/brand/favicon.svg" />',
    );
    expect(html).toContain(
      '<link rel="icon" sizes="16x16 32x32 48x48" href="/assets/brand/favicon.ico" />',
    );
    // ICO : en-tête (réservé 0, type 1 = icône), trois images.
    const ico = bytes("assets", "brand", "favicon.ico");
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 3]);
  });
});
