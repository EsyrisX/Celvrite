// P3 (0.3.0, étape 1) : release.yml refuse une étiquette simple ou posée avec une autre
// identité qu'EsyrisX. Revue de la 0.2.0 : des étiquettes annotées avaient été posées
// avec une autre identité (recréées le 23/12/2026). Les journaux de la CI sont publics :
// le message d'erreur ne doit jamais montrer l'identité trouvée.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  checkTagIdentity,
  recreateCommands,
  TAGGER_EMAIL,
  TAGGER_NAME,
} from "../scripts/check-tag-identity.mjs";

const root = process.cwd();
const script = join(root, "scripts", "check-tag-identity.mjs");
const release = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
const STEP = "Étiquette annotée et posée par EsyrisX";

// Identité étrangère inventée pour les tests (aucune personne réelle).
const OTHER_NAME = "Quelqu'un d'autre";
const OTHER_EMAIL = "autre@example.invalid";

describe("P3 : checkTagIdentity", () => {
  it("accepte une étiquette annotée posée par EsyrisX (adresse avec ou sans chevrons)", () => {
    expect(checkTagIdentity({ type: "tag", name: TAGGER_NAME, email: TAGGER_EMAIL })).toBeNull();
    expect(
      checkTagIdentity({ type: "tag", name: TAGGER_NAME, email: `<${TAGGER_EMAIL}>` }, "v0.3.0"),
    ).toBeNull();
  });

  it("refuse une étiquette simple", () => {
    const error = checkTagIdentity({ type: "commit", name: "", email: "" }, "v0.3.0");
    expect(error).toContain("annotée");
    expect(error).toContain("v0.3.0");
  });

  it("refuse un nom faux, une adresse fausse, et ne les affiche jamais", () => {
    const wrongName = checkTagIdentity(
      { type: "tag", name: OTHER_NAME, email: TAGGER_EMAIL },
      "v0.3.0",
    );
    const wrongEmail = checkTagIdentity(
      { type: "tag", name: TAGGER_NAME, email: `<${OTHER_EMAIL}>` },
      "v0.3.0",
    );
    const near = checkTagIdentity({ type: "tag", name: "esyrisx", email: TAGGER_EMAIL });
    for (const error of [wrongName, wrongEmail, near]) {
      expect(error).toContain("signataire différent d'EsyrisX");
      expect(error).not.toContain(OTHER_NAME);
      expect(error).not.toContain(OTHER_EMAIL);
      expect(error).not.toContain("esyrisx ");
    }
  });

  // P5 (0.3.0) : la commande d'une ligne avec `&&` et `$(…)` ne marchait pas dans
  // Windows PowerShell 5.1. Désormais une commande git par ligne, sans syntaxe de bash.
  it("les commandes proposées recréent l'étiquette annotée, une par ligne, sans syntaxe de bash", () => {
    const commands = recreateCommands("v0.3.0");
    expect(commands).toEqual([
      `git config user.name "${TAGGER_NAME}"`,
      `git config user.email "${TAGGER_EMAIL}"`,
      'git tag -l --format="%(contents)" v0.3.0',
      'git tag -f -a v0.3.0 "v0.3.0^{commit}" -m "<message affiché par la commande précédente>"',
      "git push --force origin refs/tags/v0.3.0",
    ]);
    for (const line of commands) {
      expect(line.startsWith("git ")).toBe(true);
      // Ni enchaînement, ni substitution, ni redirection, ni guillemets simples
      // (sens différent dans PowerShell et bash).
      // Hors des guillemets doubles (le texte à remplacer y est entre < >).
      expect(line.replace(/"[^"]*"/gu, '""')).not.toMatch(/&&|\|\||;|\$\(|`|[<>]|'/u);
      expect(line).not.toContain("$(");
    }
    const error = checkTagIdentity({ type: "tag", name: OTHER_NAME, email: OTHER_EMAIL }, "v0.3.0");
    expect(error?.split("\n").slice(-5)).toEqual(commands);
  });
});

/** Lance le script comme release.yml, par son chemin absolu. */
function cli(args: string[]): { status: number | null; out: string } {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8" });
  return { status: result.status, out: result.stdout + result.stderr };
}

describe("P3 : check-tag-identity.mjs en ligne de commande", () => {
  it("code 0 pour EsyrisX, code 1 sinon, sans jamais afficher l'identité trouvée", () => {
    const ok = cli(["tag", TAGGER_NAME, `<${TAGGER_EMAIL}>`, "v0.3.0"]);
    expect(ok.status).toBe(0);
    expect(ok.out).not.toContain("::error::");

    const other = cli(["tag", OTHER_NAME, `<${OTHER_EMAIL}>`, "v0.3.0"]);
    expect(other.status).toBe(1);
    expect(other.out).toContain("::error::signataire différent d'EsyrisX");
    expect(other.out).not.toContain(OTHER_NAME);
    expect(other.out).not.toContain(OTHER_EMAIL);
    // Commande de workflow : « % » échappé en %25, sauts de ligne en %0A.
    expect(other.out).toContain("%25(contents)");
    expect(other.out).toContain("%0Agit config user.name");
    expect(other.out.trim().split("\n")).toHaveLength(1);

    const simple = cli(["commit", "", "", "v0.3.0"]);
    expect(simple.status).toBe(1);
    expect(simple.out).toContain("annotée");
  });
});

/** Le bloc `run: |` de l'étape `name` du workflow, désindenté. */
function stepRun(text: string, name: string): string {
  const start = text.indexOf(`- name: ${name}\n`);
  expect(start, name).toBeGreaterThan(0);
  const lines = text.slice(start).split("\n");
  const runAt = lines.findIndex((l) => l.trim() === "run: |");
  const body: string[] = [];
  const indent = (lines[runAt + 1] ?? "").search(/\S/u);
  for (const line of lines.slice(runAt + 1)) {
    if (line.trim() !== "" && line.search(/\S/u) < indent) break;
    body.push(line.slice(indent));
  }
  return body.join("\n");
}

describe("P3 : étape de release.yml", () => {
  const version = release.slice(release.indexOf("\n  version:\n"), release.indexOf("\n  tests:\n"));
  const at = version.indexOf(`- name: ${STEP}`);
  const step = version.slice(at, version.indexOf("- name:", at + 1));

  it("dans le travail version, pour un push d'étiquette seulement, avant tout le reste", () => {
    expect(at).toBeGreaterThan(0);
    expect(step).toContain("if: github.event_name == 'push'");
    expect(at).toBeLessThan(version.indexOf("- name: L'étiquette correspond à la version"));
    expect(at).toBeGreaterThan(version.indexOf("actions/setup-node@"));
  });

  it("relit explicitement l'objet étiquette, puis lit type et signataire", () => {
    const run = stepRun(release, STEP);
    expect(run).toContain('git fetch --no-tags origin "+refs/tags/$REF_NAME:refs/tags/$REF_NAME"');
    expect(run).toContain('git cat-file -t "$ref"');
    expect(run).toContain("%(taggername)");
    expect(run).toContain("%(taggeremail)");
    expect(run).toContain('node scripts/check-tag-identity.mjs "$type" "$name" "$email"');
    // Jamais d'affichage du signataire dans le journal.
    expect(run).not.toMatch(/echo[^\n]*\$(name|email)/u);
  });
});

// L'étape réelle, exécutée avec git sur un dépôt local qui joue le rôle d'origin.
// Le clone reçoit d'abord une étiquette simple au même nom (ce que peut laisser
// actions/checkout) : l'étape doit lire l'étiquette annotée d'origin. Bash et git
// sont ceux du système (le travail tourne sous Linux) ; sauté sous Windows.
describe.skipIf(process.platform === "win32")("P3 : étape exécutée avec git", () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });

  function git(cwd: string, args: string[], env: Record<string, string> = {}): string {
    const r = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, ...env } });
    expect(r.status, `git ${args.join(" ")} : ${r.stderr}`).toBe(0);
    return r.stdout.trim();
  }

  const who = (name: string, email: string): Record<string, string> => ({
    GIT_AUTHOR_NAME: name,
    GIT_AUTHOR_EMAIL: email,
    GIT_COMMITTER_NAME: name,
    GIT_COMMITTER_EMAIL: email,
  });

  function setup(): { clone: string; commit: string } {
    const origin = mkdtempSync(join(tmpdir(), "celvrite-tag-origin-"));
    const clone = mkdtempSync(join(tmpdir(), "celvrite-tag-clone-"));
    dirs.push(origin, clone);
    git(origin, ["init", "-q", "-b", "main"]);
    git(origin, ["commit", "-q", "--allow-empty", "-m", "c"], who(TAGGER_NAME, TAGGER_EMAIL));
    const commit = git(origin, ["rev-parse", "HEAD"]);
    git(origin, ["tag", "-a", "v9.9.1", "-m", "Celvrite 9.9.1"], who(TAGGER_NAME, TAGGER_EMAIL));
    git(origin, ["tag", "-a", "v9.9.2", "-m", "Celvrite 9.9.2"], who(OTHER_NAME, OTHER_EMAIL));
    git(origin, ["tag", "v9.9.3"]);
    git(clone, ["clone", "-q", "--no-tags", origin, "."]);
    for (const t of ["v9.9.1", "v9.9.2", "v9.9.3"]) git(clone, ["tag", t, commit]);
    return { clone, commit };
  }

  function runStep(clone: string, tag: string): { status: number | null; out: string } {
    // Le clone n'a pas les scripts de Celvrite : celui du dépôt est appelé par son
    // chemin absolu, le reste de l'étape est exécuté tel quel.
    const run = stepRun(release, STEP).replace(
      "node scripts/check-tag-identity.mjs",
      `node "${script}"`,
    );
    const r = spawnSync("bash", ["-e", "-c", run], {
      cwd: clone,
      encoding: "utf8",
      env: {
        ...process.env,
        REF_TYPE: "tag",
        REF_NAME: tag,
        PATH: `${join(process.execPath, "..")}:${process.env.PATH ?? ""}`,
      },
    });
    return { status: r.status, out: r.stdout + r.stderr };
  }

  it("étiquette annotée d'EsyrisX : l'objet lu est l'étiquette, pas le commit", () => {
    const { clone, commit } = setup();
    expect(git(clone, ["cat-file", "-t", "refs/tags/v9.9.1"])).toBe("commit");
    const r = runStep(clone, "v9.9.1");
    expect(r.out).toMatch(/Objet lu : tag [0-9a-f]{40}, commit [0-9a-f]{40}/u);
    expect(r.out).toContain(`commit ${commit}`);
    expect(r.out).not.toContain(`Objet lu : tag ${commit}`);
    expect(r.out).toContain("Étiquette annotée, signataire EsyrisX.");
    expect(r.status).toBe(0);
  });

  it("étiquette annotée d'une autre identité : refusée, identité jamais affichée", () => {
    const { clone } = setup();
    const r = runStep(clone, "v9.9.2");
    expect(r.status).not.toBe(0);
    expect(r.out).toContain("signataire différent d'EsyrisX");
    expect(r.out).not.toContain(OTHER_NAME);
    expect(r.out).not.toContain(OTHER_EMAIL);
  });

  it("étiquette simple : refusée", () => {
    const { clone } = setup();
    const r = runStep(clone, "v9.9.3");
    expect(r.status).not.toBe(0);
    expect(r.out).toContain("Objet lu : commit");
    expect(r.out).toContain("annotée");
  });
});
