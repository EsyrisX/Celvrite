/**
 * P3 : profil release du binaire Rust (taille) ; `panic` laissé à `unwind`, et le
 * message de plantage écrit dans le journal (crochet installé au démarrage).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (...p: string[]): string =>
  readFileSync(join(import.meta.dirname, "..", ...p), "utf8");

describe("P3 : profil release", () => {
  const cargo = read("src-tauri", "Cargo.toml");
  const profile = /\[profile\.release\]\n([\s\S]*?)(?:\n\[|$)/u.exec(cargo)?.[1] ?? "";

  it("LTO, opt-level s, une unité de compilation, symboles retirés", () => {
    expect(profile).toMatch(/^lto = true$/mu);
    expect(profile).toMatch(/^opt-level = "s"$/mu);
    expect(profile).toMatch(/^codegen-units = 1$/mu);
    expect(profile).toMatch(/^strip = true$/mu);
  });

  it("panic non modifié (unwind) et crochet du journal installé au démarrage", () => {
    expect(profile).not.toMatch(/^panic\s*=/mu);
    const lib = read("src-tauri", "src", "lib.rs");
    expect(lib).toContain("mod panic_log;");
    expect(lib).toContain("panic_log::install();");
  });
});
