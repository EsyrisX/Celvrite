import { describe, expect, it } from "vitest";
import { isAppError } from "../src/ipc";
import { errorMessage } from "../src/ui/errors";

describe("erreurs venant de Rust", () => {
  it("reconnaît le format sérialisé par Rust", () => {
    expect(isAppError({ kind: "notFound", path: "/a.md" })).toBe(true);
    expect(isAppError({ kind: "autre", path: "/a.md" })).toBe(false);
    expect(isAppError("texte")).toBe(false);
    expect(isAppError(null)).toBe(false);
  });

  it("produit un message en français", () => {
    expect(errorMessage({ kind: "permissionDenied", path: "/a.md" })).toBe("Accès refusé : /a.md");
    expect(errorMessage({ kind: "io", path: "/a.md", detail: "disque plein" })).toContain(
      "disque plein",
    );
    expect(errorMessage(new Error("boum"))).toBe("Erreur inattendue : boum");
    expect(errorMessage({ kind: "documentNotSaved", path: "" })).toContain("Enregistrez d'abord");
    expect(errorMessage({ kind: "recentMissing", path: "/a.md" })).toContain(
      "n'existe plus : /a.md",
    );
    expect(errorMessage({ kind: "recentMissing", path: "" })).toContain("Récents");
    expect(errorMessage({ kind: "openInAnotherTab", path: "/a.md" })).toContain(
      "déjà ouvert dans un autre onglet : /a.md",
    );
  });

  // X5 (0.4.0) : nouveau kind, aussi dans error.rs (test pmd_errors_keep_common_shape).
  it("nom complété par l'extension déjà pris : appendedNameExists, dans les deux langues", async () => {
    const err = { kind: "appendedNameExists", path: "/d/a.md" };
    expect(isAppError(err)).toBe(true);
    const message = errorMessage(err);
    expect(message).toContain("Rien n'a été écrit");
    expect(message).toContain("/d/a.md");
    const { en } = await import("../src/i18n/en");
    expect(en.errors.appendedNameExists("/d/a.md")).toContain("Nothing was written");
  });

  // R1 (0.3.0) : nouveau kind, aussi dans error.rs (test image_errors_keep_common_shape).
  it("contenu d'export refusé par Rust : invalidExportContent", () => {
    const err = { kind: "invalidExportContent", path: "/a.pmd", detail: "pmd" };
    expect(isAppError(err)).toBe(true);
    expect(errorMessage(err)).toBe(
      "Export annulé : le contenu produit n'a pas la forme d'un fichier PMD. Rien n'a été écrit.",
    );
  });

  // V1 (0.4.0) : nouveaux kind, aussi dans error.rs (test pmd_errors_keep_common_shape).
  it("refus d'un fichier PMD : messages clairs, en français et en anglais", async () => {
    const cases = [
      { kind: "pmdNotPmd", path: "/a.pmd" },
      { kind: "pmdUnsupportedVersion", path: "/a.pmd", detail: "1.0" },
      { kind: "pmdUnreadable", path: "/a.pmd", detail: "bom" },
      { kind: "pmdUnreadable", path: "/a.pmd", detail: "carriage-return:3" },
      { kind: "pmdUnreadable", path: "/a.pmd", detail: "missing-end:12" },
      { kind: "pmdNotSavable", path: "/a.pmd" },
      { kind: "pmdPageMissing", path: "", detail: "7" },
    ];
    for (const err of cases) expect(isAppError(err), err.kind).toBe(true);
    const [notPmd, version, bom, cr, envelope, notSavable, page] = cases.map(errorMessage);
    expect(notPmd).toBe(
      "Ce fichier .pmd n'est pas du Portable Markdown (il ne commence pas par « %PMD- ») : /a.pmd",
    );
    expect(version).toBe(
      "Version de Portable Markdown non prise en charge (1.0) : Celvrite lit PMD 0.1. /a.pmd",
    );
    expect(bom).toContain("marque d'ordre des octets (BOM)");
    expect(cr).toContain("retour chariot, ligne 3");
    expect(envelope).toContain("structure illisible (missing-end, ligne 12)");
    expect(notSavable).toContain("rien n'a été écrit");
    expect(page).toBe("Cette page de l'aperçu n'est plus disponible.");
    const { en } = await import("../src/i18n/en");
    expect(en.errors.pmdUnreadable("/a.pmd", "carriage-return:3")).toBe(
      "This PMD file cannot be read: it contains a carriage return, line 3. /a.pmd",
    );
    expect(en.errors.pmdNotPmd("/a.pmd")).toContain("not Portable Markdown");
  });
});
