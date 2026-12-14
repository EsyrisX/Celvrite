import { describe, expect, it } from "vitest";
import { Text } from "@codemirror/state";
import { isModified } from "../src/editor/raw";

describe("isModified", () => {
  const saved = Text.of(["# Titre", "", "Texte"]);

  it("faux pour le même document", () => {
    expect(isModified(saved, saved)).toBe(false);
  });

  it("faux si le contenu est revenu identique (ex. après Ctrl+Z)", () => {
    expect(isModified(Text.of(["# Titre", "", "Texte"]), saved)).toBe(false);
  });

  it("vrai si le contenu diffère, même à longueur égale", () => {
    expect(isModified(Text.of(["# Titre", "", "Texta"]), saved)).toBe(true);
    expect(isModified(Text.of(["# Titre"]), saved)).toBe(true);
  });
});
