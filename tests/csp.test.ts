/**
 * CSP de l'application (`tauri.conf.json`), directive par directive. Toute
 * modification doit être voulue et justifiée (`ARCHITECTURE.md`) : ce test la rend
 * visible. Phase 5, 5.5 : `blob:` ajouté à `img-src` SEULEMENT (images locales lues
 * par `read_image`, affichées par une URL `blob:`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const config = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "src-tauri", "tauri.conf.json"), "utf8"),
) as { app: { security: { csp: string } } };

const directives = new Map(
  config.app.security.csp
    .split(";")
    .map((part) => part.trim().split(/\s+/u))
    .filter((words) => words[0])
    .map(([name, ...sources]) => [name ?? "", sources]),
);

describe("CSP", () => {
  it("directives exactes", () => {
    expect(Object.fromEntries(directives)).toEqual({
      "default-src": ["'self'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'", "data:", "blob:", "asset:", "http://asset.localhost"],
      "connect-src": ["ipc:", "http://ipc.localhost"],
    });
  });

  it("aucun script en ligne ni eval, aucune connexion réseau, aucune image distante", () => {
    const all = config.app.security.csp;
    expect(all).not.toContain("unsafe-eval");
    expect(all).not.toContain("wasm-unsafe-eval");
    expect(directives.has("script-src")).toBe(false); // repli sur default-src 'self'
    expect(
      directives.get("connect-src")?.some((s) => /^https?:\/\/(?!ipc\.localhost)/u.test(s)),
    ).toBe(false);
    for (const source of directives.get("img-src") ?? []) {
      expect(source).not.toMatch(/^https?:$|^\*$|^https:\/\/(?!asset\.localhost)/u);
    }
  });
});
