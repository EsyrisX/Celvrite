/**
 * H2 (décision de Jonathan, 17/12/2026) : le seuil du mode formaté est mesuré sur
 * le texte CHARGÉ (`markdown.length`, fins de ligne déjà converties en `\n` par
 * Rust), pas sur la taille du fichier. Cas réel de la recette 4.42 : `gros.md`
 * faisait 102 672 octets sur le disque, mais 99 540 caractères une fois chargé.
 */
import { describe, expect, it } from "vitest";
import { RICH_MODE_SIZE_LIMIT, richModeConcerns } from "../src/commands/mode";

/** Ce que renvoie Rust à l'ouverture : CRLF convertis en LF (`document.rs`). */
const loaded = (onDisk: string): string => onDisk.replaceAll("\r\n", "\n");
const bytes = (text: string): number => new TextEncoder().encode(text).length;

describe("H2 : seuil de 100 Ko de texte (102 400 caractères)", () => {
  it("vaut 102 400 caractères", () => {
    expect(RICH_MODE_SIZE_LIMIT).toBe(102_400);
  });

  it("CRLF au-dessus de 102 400 octets sur le disque, en dessous une fois converti : pas trop gros", () => {
    const line = "Une ligne de texte pour remplir le fichier de test.\r\n"; // 53 octets
    const onDisk = line.repeat(1937); // 102 661 octets, 100 724 caractères chargés
    expect(bytes(onDisk)).toBeGreaterThan(RICH_MODE_SIZE_LIMIT);
    expect(loaded(onDisk).length).toBeLessThanOrEqual(RICH_MODE_SIZE_LIMIT);
    expect(richModeConcerns(loaded(onDisk)).tooLarge).toBe(false);
  });

  it("au-delà de 102 400 caractères chargés : trop gros", () => {
    expect(richModeConcerns("a".repeat(RICH_MODE_SIZE_LIMIT + 1)).tooLarge).toBe(true);
    expect(richModeConcerns("a".repeat(RICH_MODE_SIZE_LIMIT)).tooLarge).toBe(false);
  });

  it("un caractère accentué compte pour un caractère, pas pour ses octets UTF-8", () => {
    const text = "é".repeat(RICH_MODE_SIZE_LIMIT); // 204 800 octets
    expect(bytes(text)).toBe(2 * RICH_MODE_SIZE_LIMIT);
    expect(richModeConcerns(text).tooLarge).toBe(false);
  });
});
