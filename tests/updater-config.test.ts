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
 * UR2 (0.5.1, étape 4) : modifié. Identifiant de la VRAIE clé publique de Celvrite,
 * générée par EsyrisX (sa clé privée n'est que dans les secrets de l'environnement
 * « release »). Remplace la clé d'essai de l'étape 2 (447F4C734E0D0CBC). Changer de
 * clé doit être voulu : ce test échoue alors.
 */
const REAL_KEY_ID = "78C56F0C01FE2BBB";
/** Clé du dépôt d'essai (EsyrisX/celvrite-essai-maj) : jamais dans Celvrite. */
const TRIAL_KEY_ID = "2EBF111E5889B930";

describe("UP1 (0.5.1) : configuration des mises à jour", () => {
  it("adresse unique : latest.json de la dernière release publiée (noms stables)", () => {
    expect(updater.endpoints).toEqual([
      "https://github.com/EsyrisX/Celvrite/releases/latest/download/latest.json",
    ]);
  });

  it("vraie clé publique minisign (Ed25519), sans information personnelle", () => {
    const decoded = Buffer.from(String(updater.pubkey), "base64").toString("utf8");
    const lines = decoded.trimEnd().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(`untrusted comment: minisign public key: ${REAL_KEY_ID}`);
    expect(lines[1]).toMatch(/^RW[A-Za-z0-9+/]{54}$/u);
    // UR2 : l'identifiant est aussi lu dans les octets de la clé (le commentaire n'est
    // pas signé) : algorithme « Ed », puis 8 octets d'identifiant, petit-boutiste.
    const key = Buffer.from(lines[1] ?? "", "base64");
    expect(key.subarray(0, 2).toString("latin1")).toBe("Ed");
    expect(Buffer.from(key.subarray(2, 10)).reverse().toString("hex").toUpperCase()).toBe(
      REAL_KEY_ID,
    );
    expect(decoded).not.toContain(TRIAL_KEY_ID);
  });

  it("signature liée à la version exigée ; aucun réglage « dangerous »", () => {
    expect(updater.requireSignedVersion).toBe(true);
    expect(updater.windows).toEqual({ installMode: "passive" });
    expect(Object.keys(updater).filter((k) => k.startsWith("dangerous"))).toEqual([]);
  });

  it("UR2 : artefacts de mise à jour signés à la publication ; sans clé, configuration à part", () => {
    // UR2 (0.5.1, étape 4) : modifié. `createUpdaterArtifacts` exige la clé privée à
    // la construction : release.yml la reçoit de l'environnement « release » (étiquette
    // seulement). Partout ailleurs (CI, essai à blanc, construction locale),
    // `tauri.unsigned.json` le désactive.
    expect(conf.bundle.createUpdaterArtifacts).toBe(true);
    const unsigned = JSON.parse(
      readFileSync(join(root, "src-tauri/tauri.unsigned.json"), "utf8"),
    ) as unknown;
    expect(unsigned).toEqual({ bundle: { createUpdaterArtifacts: false } });
    const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
    expect(ci).toContain("pnpm tauri build --config src-tauri/tauri.unsigned.json -- --locked");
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
