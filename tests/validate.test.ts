/** 3.5 et 3.6 : validation des saisies des dialogues (fonctions pures). */
import { describe, expect, it } from "vitest";
import {
  COMMON_LANGUAGES,
  TABLE_LIMITS,
  validateLanguage,
  validateTableSize,
  validateUrl,
} from "../src/markdown/validate";

describe("validateUrl : adresses acceptées", () => {
  it.each<[string, string]>([
    ["https://exemple.org/page?x=1#a", "https://exemple.org/page?x=1#a"],
    ["http://exemple.org", "http://exemple.org"],
    ["HTTPS://EXEMPLE.ORG", "HTTPS://EXEMPLE.ORG"],
    ["mailto:user@exemple.org", "mailto:user@exemple.org"],
    ["images/photo.png", "images/photo.png"],
    ["../notes/a.md", "../notes/a.md"],
    ["./a.md", "./a.md"],
    ["/absolu/a.md", "/absolu/a.md"],
    ["#mon-titre", "#mon-titre"],
    ["café.md", "café.md"],
    // Espaces de bord retirés ; espaces internes et parenthèses encodés.
    ["  https://exemple.org  ", "https://exemple.org"],
    ["images/mon image (1).png", "images/mon%20image%20%281%29.png"],
  ])("%j", (input, expected) => {
    expect(validateUrl(input)).toEqual({ ok: true, value: expected });
  });
});

describe("validateUrl : adresses refusées", () => {
  it.each<string>([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "\tjavascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "javascript\u0000:alert(1)",
    "vbscript:msgbox(1)",
    "VBScript:msgbox(1)",
    "data:text/html;base64,PHNjcmlwdD4=",
    " DATA:image/png;base64,AAAA",
  ])("schéma dangereux : %j", (input) => {
    expect(validateUrl(input)).toEqual({ ok: false, reason: "forbiddenScheme" });
  });

  it.each<string>(["ftp://exemple.org", "file:///C:/a.png", "C:\\Images\\a.png", "tel:0102"])(
    "schéma inconnu : %j",
    (input) => {
      expect(validateUrl(input)).toEqual({ ok: false, reason: "unknownScheme" });
    },
  );

  it("file: n'est accepté que pour une image choisie sur un autre lecteur", () => {
    expect(validateUrl("file:///D:/a.png", { allowFile: true })).toEqual({
      ok: true,
      value: "file:///D:/a.png",
    });
    expect(validateUrl("javascript:x", { allowFile: true }).ok).toBe(false);
  });

  it("vide, ou caractères qui casseraient le Markdown", () => {
    expect(validateUrl("   ")).toEqual({ ok: false, reason: "empty" });
    expect(validateUrl("a<b>.md")).toEqual({ ok: false, reason: "invalidCharacters" });
    expect(validateUrl("a\nb.md")).toEqual({ ok: false, reason: "invalidCharacters" });
  });
});

describe("validateLanguage", () => {
  it.each(["", "js", "c++", "c#", "objective-c", "x.y_z", "  python  "])("accepté : %j", (lang) => {
    expect(validateLanguage(lang)).toEqual({ ok: true, value: lang.trim() });
  });

  it.each(["js`", "```", "a b", "a\nb", "é", "py{.x}", "<x>"])("refusé : %j", (lang) => {
    expect(validateLanguage(lang)).toEqual({ ok: false, reason: "invalidLanguage" });
  });

  it("tous les langages proposés passent la validation", () => {
    for (const lang of COMMON_LANGUAGES) expect(validateLanguage(lang).ok).toBe(true);
  });
});

describe("validateTableSize", () => {
  it("bornes acceptées", () => {
    expect(validateTableSize("1", "1")).toEqual({ ok: true, value: { rows: 1, columns: 1 } });
    expect(validateTableSize(" 50 ", "20")).toEqual({ ok: true, value: { rows: 50, columns: 20 } });
    expect(TABLE_LIMITS).toEqual({ minRows: 1, maxRows: 50, minColumns: 1, maxColumns: 20 });
  });

  it.each<[string, string, string]>([
    ["0", "2", "rows"],
    ["51", "2", "rows"],
    ["2.5", "2", "rows"],
    ["", "2", "rows"],
    ["abc", "2", "rows"],
    ["2", "0", "columns"],
    ["2", "21", "columns"],
    ["2", "-1", "columns"],
  ])("refusé : %j x %j", (rows, columns, reason) => {
    expect(validateTableSize(rows, columns)).toEqual({ ok: false, reason });
  });
});

describe("4.1 : schéma vérifié après décodage (entités, échappements)", () => {
  it.each<string>([
    "javascript&colon;alert(1)",
    "&#106;avascript:alert(1)",
    "javascript\\:alert(1)",
    "&#x6A;avascript:alert(1)",
    "&#X6a;avascript:alert(1)",
    "&#0000106;avascript:alert(1)",
    "&#106avascript:alert(1)",
    "JaVa&#83;cript&colon;alert(1)",
    "java&Tab;script:alert(1)",
    "java&NewLine;script:alert(1)",
    "javascript&#58;alert(1)",
    "javascript&#x3a;alert(1)",
    "&amp;#106;avascript:alert(1)",
    "vbscript&colon;x",
    "dat&#97;:text/html,x",
  ])("refusé : %j", (input) => {
    expect(validateUrl(input)).toEqual({ ok: false, reason: "forbiddenScheme" });
  });

  it("entité nommée inconnue avant le schéma : refus prudent", () => {
    expect(validateUrl("java&scriptfoo;:x")).toEqual({ ok: false, reason: "unverifiableEncoding" });
  });

  it.each<[string, string]>([
    ["https://ex.org/?a=1&amp;b=2", "https://ex.org/?a=1&amp;b=2"],
    ["https://ex.org/?q=&eacute;t&eacute;", "https://ex.org/?q=&eacute;t&eacute;"],
    ["notes/R&D.md", "notes/R&D.md"],
    ["#titre&#45;2", "#titre&#45;2"],
    ["mailto:a&#64;ex.org", "mailto:a&#64;ex.org"],
  ])("toujours accepté : %j", (input, expected) => {
    expect(validateUrl(input)).toEqual({ ok: true, value: expected });
  });
});
