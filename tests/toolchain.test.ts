/**
 * K2 : version de Rust figée, la même en local et en CI. Une mise à jour de Rust est
 * un choix explicite (`rust-toolchain.toml`), jamais un changement silencieux de
 * « stable » (Rust 1.100 a rendu la CI rouge sans changement du code).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");

function version(text: string): number[] {
  return text.split(".").map(Number);
}

describe("K2 : version de Rust figée", () => {
  const toolchain = read("rust-toolchain.toml");
  const channel = /^channel = "([^"]+)"$/m.exec(toolchain)?.[1] ?? "";

  it("une version précise (pas « stable » ni « nightly »), avec clippy et rustfmt", () => {
    expect(channel).toMatch(/^\d+\.\d+\.\d+$/);
    expect(toolchain).toMatch(/^components = \["clippy", "rustfmt"\]$/m);
  });

  it("au moins la `rust-version` déclarée par Cargo.toml", () => {
    const declared = /^rust-version = "([^"]+)"$/m.exec(read("src-tauri", "Cargo.toml"))?.[1];
    expect(declared).toBeDefined();
    const [maj = 0, min = 0] = version(channel);
    const [dMaj = 0, dMin = 0] = version(declared ?? "");
    expect(maj * 1000 + min).toBeGreaterThanOrEqual(dMaj * 1000 + dMin);
  });

  it("la CI installe la version du fichier, jamais « stable »", () => {
    const ci = read(".github", "workflows", "ci.yml");
    expect(ci).not.toMatch(/rust-toolchain@/);
    expect(ci).not.toMatch(/toolchain:\s*stable/);
    // Les trois jobs qui compilent du Rust passent par rust-toolchain.toml : tests,
    // compilation et, depuis P4 (0.3.0), le job PMD (compilation de l'outil pmd quand
    // il n'est pas en cache).
    expect(ci.match(/rustup toolchain install \|\| rustup show/g)).toHaveLength(3);
    expect(ci.match(/rustc n'est pas la version de rust-toolchain\.toml/g)).toHaveLength(3);
  });
});
