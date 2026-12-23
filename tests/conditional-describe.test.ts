// F1 (0.1.1, étape 1 bis) : Vitest exécute le corps d'un `describe` à la collecte,
// même quand `describe.runIf(false)` ou `describe.skipIf(true)` saute le bloc. Un
// appel qui ne marche que sur un système (copie de `/bin/ls`, par exemple) placé là
// fait donc planter la collecte ailleurs (CI Windows, run 51275293502).
//
// Règle vérifiée dans tous les fichiers de tests : directement dans le corps d'un
// `describe` conditionnel, seulement des déclarations sans appel de fonction et des
// appels à it / test / describe / beforeAll / afterAll / beforeEach / afterEach. La
// préparation va dans beforeAll (ou dans le test lui-même).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const TESTS = join(process.cwd(), "tests");
const HOOKS = new Set([
  "it",
  "test",
  "describe",
  "beforeAll",
  "afterAll",
  "beforeEach",
  "afterEach",
]);

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === "fixtures" ? [] : testFiles(join(dir, e.name));
    return e.name.endsWith(".ts") ? [join(dir, e.name)] : [];
  });
}

/** `describe.runIf(...)(...)` ou `describe.skipIf(...)(...)` (et `.each` de ceux-ci). */
function isConditionalDescribe(call: ts.CallExpression): boolean {
  let callee: ts.Expression = call.expression;
  while (ts.isCallExpression(callee)) callee = callee.expression;
  const text = callee.getText();
  return /^describe\.(runIf|skipIf)\b/u.test(text);
}

function containsCall(node: ts.Node): boolean {
  let found = false;
  const visit = (n: ts.Node): void => {
    if (found) return;
    if (ts.isCallExpression(n) || ts.isNewExpression(n) || ts.isTaggedTemplateExpression(n)) {
      found = true;
      return;
    }
    // Le corps d'une fonction déclarée n'est pas exécuté à la collecte.
    if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return;
    ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function isAllowed(stmt: ts.Statement): boolean {
  if (
    ts.isFunctionDeclaration(stmt) ||
    ts.isTypeAliasDeclaration(stmt) ||
    ts.isInterfaceDeclaration(stmt)
  ) {
    return true;
  }
  if (ts.isVariableStatement(stmt)) {
    return stmt.declarationList.declarations.every(
      (d) => d.initializer === undefined || !containsCall(d.initializer),
    );
  }
  if (ts.isExpressionStatement(stmt) && ts.isCallExpression(stmt.expression)) {
    let callee: ts.Expression = stmt.expression.expression;
    while (ts.isCallExpression(callee) || ts.isPropertyAccessExpression(callee)) {
      callee = ts.isCallExpression(callee) ? callee.expression : callee.expression;
    }
    return ts.isIdentifier(callee) && HOOKS.has(callee.text);
  }
  return false;
}

/** Instructions interdites (ligne et texte) dans les `describe` conditionnels du code. */
export function violations(source: string, fileName = "test.ts"): string[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && isConditionalDescribe(n)) {
      const body = n.arguments.find((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a));
      if (
        body &&
        (ts.isArrowFunction(body) || ts.isFunctionExpression(body)) &&
        ts.isBlock(body.body)
      ) {
        for (const stmt of body.body.statements) {
          if (!isAllowed(stmt)) {
            const line = file.getLineAndCharacterOfPosition(stmt.getStart()).line + 1;
            found.push(`${fileName}:${line} ${stmt.getText().split("\n")[0] ?? ""}`);
          }
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(file);
  return found;
}

describe("F1 : rien n'est exécuté dans le corps d'un describe conditionnel", () => {
  it("détecte le défaut de l'étape 1 (préparation dans le corps du describe)", () => {
    const buggy = `describe.runIf(usable)("x", () => {
  const dir = mkdtempSync(join(tmpdir(), "a-"));
  copyFileSync("/bin/ls", join(dir, "ls"));
  it("t", () => {});
});`;
    expect(violations(buggy)).toHaveLength(2);
  });

  it("accepte la préparation dans beforeAll et les déclarations sans appel", () => {
    const fixed = `describe.skipIf(!ok)("x", () => {
  let dir = "";
  const limit = 2;
  const run = () => spawn("sh");
  beforeAll(() => { dir = mkdtempSync("a"); });
  afterAll(() => rmSync(dir));
  it("t", () => {});
  it.each([1])("u %s", () => {});
});`;
    expect(violations(fixed)).toEqual([]);
  });

  it("aucun fichier de tests n'a le défaut", () => {
    const all = testFiles(TESTS).flatMap((f) =>
      violations(readFileSync(f, "utf8"), f.slice(TESTS.length + 1)),
    );
    expect(all).toEqual([]);
  });
});
