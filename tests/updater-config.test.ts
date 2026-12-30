/**
 * UP1 (0.5.1) : configuration du module de mise à jour (docs/MISES-A-JOUR-ETUDE.md,
 * décisions 1 à 4 et 7). Lu dans les fichiers du dépôt, sans Tauri.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");
const conf = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8")) as {
  plugins?: { updater?: Record<string, unknown> };
  bundle: Record<string, unknown>;
};
const updater = conf.plugins?.updater ?? {};
const cargo = readFileSync(join(root, "src-tauri/Cargo.toml"), "utf8");

/**
 * Identifiant de la clé publique D'ESSAI (sa clé privée a été détruite à sa création :
 * personne ne peut signer pour elle). À remplacer par la vraie clé d'EsyrisX
 * (étape 4) : ce test changera alors, volontairement.
 */
const TEST_KEY_ID = "447F4C734E0D0CBC";

describe("UP1 (0.5.1) : configuration des mises à jour", () => {
  it("adresse unique : latest.json de la dernière release publiée (noms stables)", () => {
    expect(updater.endpoints).toEqual([
      "https://github.com/EsyrisX/Celvrite/releases/latest/download/latest.json",
    ]);
  });

  it("clé publique minisign, sans information personnelle ; clé d'essai pour l'instant", () => {
    const decoded = Buffer.from(String(updater.pubkey), "base64").toString("utf8");
    const lines = decoded.trimEnd().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(`untrusted comment: minisign public key: ${TEST_KEY_ID}`);
    expect(lines[1]).toMatch(/^RW[A-Za-z0-9+/]{54}$/u);
  });

  it("signature liée à la version exigée ; aucun réglage « dangerous »", () => {
    expect(updater.requireSignedVersion).toBe(true);
    expect(updater.windows).toEqual({ installMode: "passive" });
    expect(Object.keys(updater).filter((k) => k.startsWith("dangerous"))).toEqual([]);
  });

  it("pas encore d'artefacts de mise à jour dans les paquets (étape 4, publication)", () => {
    // `createUpdaterArtifacts` exige la clé privée à la construction : il arrivera avec
    // les secrets et le script de latest.json (étape 4).
    expect(conf.bundle.createUpdaterArtifacts).toBeUndefined();
  });

  it("module épinglé à 2.14.1, TLS par système (décision 2)", () => {
    expect(cargo).toContain(
      `[target.'cfg(target_os = "linux")'.dependencies]\ntauri-plugin-updater = { version = "=2.14.1", default-features = false, features = ["rustls-tls", "system-proxy", "zip"] }`,
    );
    expect(cargo).toContain(
      `[target.'cfg(not(target_os = "linux"))'.dependencies]\ntauri-plugin-updater = { version = "=2.14.1", default-features = false, features = ["native-tls", "system-proxy", "zip"] }`,
    );
  });

  it("aucune permission du module pour le front (décision 3)", () => {
    const capabilities = readFileSync(join(root, "src-tauri/capabilities/default.json"), "utf8");
    expect(capabilities).not.toMatch(/updater/u);
    expect(readFileSync(join(root, "package.json"), "utf8")).not.toContain("plugin-updater");
  });
});
