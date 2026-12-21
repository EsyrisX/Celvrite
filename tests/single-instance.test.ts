/**
 * 6.2 : instance unique (`tauri-plugin-single-instance`). Le comportement réel (un
 * second processus) ne se teste pas en Vitest : on vérifie ici les conditions dont
 * il dépend. Le traitement des arguments transmis (dossier courant du second
 * lancement, options ignorées) est testé côté Rust (`launch.rs`), l'attente d'une
 * fermeture en cours dans `launch-dom.test.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const lib = readFileSync(join(root, "src-tauri", "src", "lib.rs"), "utf8");

describe("6.2 : instance unique", () => {
  it("le greffon est enregistré le tout premier (exigence du greffon)", () => {
    const run = lib.slice(lib.indexOf("pub fn run()"));
    const plugins = [...run.matchAll(/\.plugin\(([a-z_:]+)/g)].map((m) => m[1]);
    expect(plugins[0]).toBe("single_instance");
    expect(plugins).toContain("log_plugin");
  });

  it("aucune permission ajoutée côté front (le greffon n'expose rien à la WebView)", () => {
    const caps = readFileSync(join(root, "src-tauri", "capabilities", "default.json"), "utf8");
    expect(caps).not.toMatch(/single-instance/);
  });

  it("version 2.x fixée, compatible Tauri 2 (la 3.x vise Tauri 3)", () => {
    const cargo = readFileSync(join(root, "src-tauri", "Cargo.toml"), "utf8");
    expect(cargo).toMatch(/^tauri-plugin-single-instance = "2\.\d+\.\d+"$/m);
  });

  it("les fichiers transmis passent par la même file que ceux du démarrage", () => {
    const callback = lib.slice(lib.indexOf("fn single_instance"), lib.indexOf("fn on_run_event"));
    expect(callback).toMatch(/launch::file_args\(argv, std::path::Path::new\(&cwd\)\)/);
    expect(callback).toMatch(/receive_files\(app, files, "second lancement"\)/);
  });
});

describe("6.8 : seule l'instance principale traite la récupération", () => {
  it("les copies sont ouvertes dans `setup`, après les greffons (le second lancement s'est déjà terminé)", () => {
    const setup = lib.slice(lib.indexOf(".setup(|app|"));
    expect(setup).toMatch(/recovery::RecoveryStore::open\(recovery_dir\)/);
    const run = lib.slice(lib.indexOf("pub fn run()"));
    expect(run.indexOf(".plugin(single_instance())")).toBeLessThan(run.indexOf(".setup("));
    // Fermeture normale : copies et verrou de session effacés.
    expect(lib).toMatch(/tauri::RunEvent::Exit => \{[\s\S]*?store\.end_session\(\);/);
  });
});
