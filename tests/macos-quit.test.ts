/**
 * 6.4 : Cmd+Q sous macOS passe par la question de fermeture. Le comportement réel
 * ne peut être vérifié que sur un Mac (non vérifié, voir ROADMAP) ; on vérifie ici
 * le câblage dont il dépend. La partie Rust testable (`menu::is_quit`) l'est dans
 * `menu.rs`, et la question elle-même par les tests de `canCloseWindow`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { t } from "../src/i18n";

const root = join(import.meta.dirname, "..");
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");

describe("6.4 : Quitter (Cmd+Q) sous macOS", () => {
  const menu = read("src-tauri", "src", "menu.rs");
  const code = menu.slice(0, menu.indexOf("#[cfg(test)]"));

  it("l'élément « Quit » prédéfini (terminate: sans question) est remplacé", () => {
    expect(code).not.toMatch(/PredefinedMenuItem::quit/);
    expect(code).toMatch(/app_menu\.remove\(&last\)/);
    expect(code).toMatch(
      /MenuItem::with_id\(app, QUIT_ID, quit_label, true, Some\(QUIT_ACCELERATOR\)\)/,
    );
  });

  it("choisir « Quitter » demande la fermeture de la fenêtre (CloseRequested), sans rien terminer", () => {
    const handler = code.slice(code.indexOf("pub fn on_menu_event"));
    expect(handler).toMatch(/window\.close\(\)/);
    expect(handler).not.toMatch(/\.exit\(|process::exit|destroy\(\)/);
    expect(read("src-tauri", "src", "lib.rs")).toMatch(/\.on_menu_event\(menu::on_menu_event\)/);
  });

  it("main.ts installe le menu avec le libellé de fr.ts, après l'écoute de la fermeture", () => {
    const main = read("src", "main.ts");
    const close = main.indexOf("appWindow.onCloseRequested");
    const install = main.indexOf("tauriAppMenuApi.install(t.appMenu.quit)");
    expect(close).toBeGreaterThan(0);
    expect(install).toBeGreaterThan(close);
    expect(t.appMenu.quit).toBe("Quitter MarkLite");
  });
});
