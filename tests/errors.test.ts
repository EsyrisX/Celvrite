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
});
