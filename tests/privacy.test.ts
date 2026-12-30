// G3 (0.1.2) : déclaration de confidentialité du README (« Privacy »), exigée par
// SignPath Foundation, et ce qui la rend exacte dans le code : Celvrite ne se connecte
// à aucun système en réseau. Si l'un de ces tests échoue, la déclaration est à
// revoir AVANT de changer le test.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (...p: string[]): string => readFileSync(join(root, ...p), "utf8");
const readme = read("README.md");
const flat = (t: string): string => t.replace(/\s+/gu, " ");

function filesUnder(dir: string, ext: RegExp): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return filesUnder(p, ext);
    return ext.test(e.name) ? [p] : [];
  });
}

describe("G3 : section Privacy du README", () => {
  const start = readme.indexOf("\n## Privacy\n");
  const privacy = readme.slice(start, readme.indexOf("\n## ", start + 1));

  it("existe, avec la déclaration, et la politique de signature y renvoie", () => {
    expect(start).toBeGreaterThan(0);
    expect(flat(privacy)).toContain(
      "This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.",
    );
    // UF3 (0.5.1) : modifié. La phrase « no feature of Celvrite connects to the
    // network » n'est plus vraie depuis la vérification des mises à jour ; le test
    // suivant (UP2) l'interdit désormais. La seule connexion, avec accord, est dite.
    expect(flat(privacy)).toContain(
      "Celvrite connects to the network for one thing only, and only if you allow it",
    );
    const policy = readme.slice(readme.indexOf("\n## Code signing policy\n"));
    expect(policy.slice(0, policy.indexOf("\n## ", 1))).toContain("[Privacy](#privacy)");
  });

  // UP2 (0.5.1) : la vérification des mises à jour existe côté Rust (`update.rs`) mais
  // rien ne l'appelle encore : la phrase « no feature of Celvrite connects to the
  // network » reste vraie. Dès que l'interface l'appelle (étape 3), cette section doit
  // décrire la vérification (latest.json, ce que voit GitHub) et cette phrase changer.
  it("UP2 (0.5.1) : vérification des mises à jour décrite dès qu'elle est appelée", () => {
    const callers = filesUnder(join(root, "src"), /\.ts$/u).filter(
      (f) =>
        !f.endsWith(join("ipc", "index.ts")) &&
        /tauriUpdateApi|update_check/u.test(readFileSync(f, "utf8")),
    );
    const described = flat(privacy).includes("latest.json");
    expect(described).toBe(callers.length > 0);
    expect(flat(privacy).includes("no feature of Celvrite connects to the network")).toBe(
      callers.length === 0,
    );
  });

  // UF3 (0.5.1) : ce que la vérification envoie (chapitre 4 de l'étude), l'accord
  // préalable et l'ouverture de la page de la release sur un clic.
  it("UF3 (0.5.1) : la vérification des mises à jour est décrite exactement", () => {
    const text = flat(privacy);
    const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
      plugins: { updater: { endpoints: string[] } };
    };
    expect(conf.plugins.updater.endpoints).toHaveLength(1);
    expect(text).toContain(`GET ${conf.plugins.updater.endpoints[0] ?? ""}`);
    const cargo = read("src-tauri", "Cargo.toml");
    const pinned = /tauri-plugin-updater = \{ version = "=([0-9.]+)"/u.exec(cargo)?.[1];
    expect(text).toContain(`User-Agent: tauri-plugin-updater/${pinned ?? "?"}`);
    for (const phrase of [
      "Nothing is sent before you answer",
      "Never check",
      "GitHub sees your IP address",
      "signature is checked",
      "opens the release page in your web browser when you click it",
    ]) {
      expect(text, phrase).toContain(phrase);
    }
  });

  it("décrit l'exception de l'installateur Windows (WebView2 téléchargé s'il manque)", () => {
    // Réglage par défaut de Tauri (webviewInstallMode : downloadBootstrapper) : si un
    // autre mode est choisi un jour, revoir cette phrase.
    const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
      bundle: { windows?: { webviewInstallMode?: { type: string } } };
    };
    const mode = conf.bundle.windows?.webviewInstallMode?.type ?? "downloadBootstrapper";
    expect(mode).toBe("downloadBootstrapper");
    expect(flat(privacy)).toContain("the installer downloads it from Microsoft");
  });

  it("cite les composants tiers (web view du système) et ce qui reste sur l'ordinateur", () => {
    for (const text of [
      "WebView2",
      "WebKitGTK",
      "WKWebView",
      "diagnostic log",
      "recovery copies",
    ]) {
      expect(privacy, text).toContain(text);
    }
  });
});

describe("G3 : aucune connexion réseau dans le code", () => {
  it("CSP : seulement l'application et son IPC, aucune adresse distante", () => {
    const conf = JSON.parse(read("src-tauri", "tauri.conf.json")) as {
      app: { security: { csp: string } };
    };
    const sources = conf.app.security.csp.split(/[;\s]+/u).filter((t) => t.includes("://"));
    // Seules exceptions : hôtes locaux de Tauri (fichiers et IPC de l'application).
    expect(sources.sort()).toEqual(["http://asset.localhost", "http://ipc.localhost"]);
    expect(conf.app.security.csp).not.toMatch(/https:|wss?:|\*/u);
  });

  // UP1 (0.5.1) : modifié. Seule exception, le module de mise à jour officiel, épinglé,
  // utilisé par Rust seulement (aucune permission front) et seulement après l'accord de
  // l'utilisateur (U1, docs/MISES-A-JOUR-ETUDE.md) ; tout autre greffon réseau reste
  // interdit.
  it("aucune permission ni greffon réseau (http, opener, shell, updater)", () => {
    const caps = filesUnder(join(root, "src-tauri", "capabilities"), /\.json$/u)
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    expect(caps).not.toMatch(/http:|opener:|shell:|updater:/u);
    const cargo = read("src-tauri", "Cargo.toml");
    const updaterLines = cargo.split("\n").filter((l) => l.includes("tauri-plugin-updater"));
    expect(updaterLines).toHaveLength(2);
    for (const line of updaterLines)
      expect(line).toMatch(/^tauri-plugin-updater = \{ version = "=2\.14\.1"/u);
    const others = cargo
      .split("\n")
      .filter((l) => !l.includes("tauri-plugin-updater"))
      .join("\n");
    expect(others).not.toMatch(/tauri-plugin-(http|opener|shell|updater)|reqwest|ureq|hyper/u);
    const pkg = read("package.json");
    expect(pkg).not.toMatch(/@tauri-apps\/plugin-(http|opener|shell|updater)/u);
  });

  it("aucun appel réseau dans le code de Celvrite (front et Rust)", () => {
    const front = filesUnder(join(root, "src"), /\.ts$/u);
    for (const f of front) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(
        /\bfetch\(|XMLHttpRequest|new WebSocket|EventSource|sendBeacon|window\.open\(/u,
      );
    }
    const rust = filesUnder(join(root, "src-tauri", "src"), /\.rs$/u);
    for (const f of rust) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/TcpStream|UdpSocket|reqwest|ureq/u);
    }
  });
});
