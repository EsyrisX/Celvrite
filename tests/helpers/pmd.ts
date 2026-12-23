/**
 * P3 (0.3.0) : outils communs aux tests de l'export PMD.
 * - `fixtureServices` : images lues dans le dossier du document (comme `read_image` :
 *   type d'après le contenu, erreur typée si introuvable), polices versionnées ;
 * - `pmdTool` : l'outil de référence `pmd` (commit d2d8b89), s'il est installé.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { loadPmdFace } from "../../src/export/pmd-fonts";
import type { PmdServices } from "../../src/export/pmd-writer";

/** Type d'image d'après la signature du contenu (comme `read_image`). */
function sniff(bytes: Uint8Array): string {
  const head = Array.from(bytes.subarray(0, 12));
  const ascii = String.fromCharCode(...head);
  if (head[0] === 0x89 && ascii.slice(1, 4) === "PNG") return "image/png";
  if (head[0] === 0xff && head[1] === 0xd8) return "image/jpeg";
  if (ascii.startsWith("GIF8")) return "image/gif";
  if (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP") return "image/webp";
  const text = new TextDecoder().decode(bytes.subarray(0, 512));
  if (/<svg\b/iu.test(text)) return "image/svg+xml";
  return "application/octet-stream";
}

/** Services de l'écrivain pour un document posé à `documentPath`. */
export function fixtureServices(documentPath: string): PmdServices {
  return {
    readImage: (_docId, target) => {
      const path = isAbsolute(target) ? target : join(dirname(documentPath), target);
      if (!existsSync(path)) {
        // AppError : objet { kind, path } comme l'envoie Rust, pas une Error.
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
        return Promise.reject({ kind: "notFound", path: target });
      }
      const bytes = new Uint8Array(readFileSync(path));
      return Promise.resolve({ mime: sniff(bytes), bytes });
    },
    loadFont: loadPmdFace,
  };
}

/** Chemin de l'outil `pmd` (`PMD_BIN`, sinon `pmd` du PATH), ou `null` s'il manque. */
export function pmdTool(): string | null {
  const bin = process.env.PMD_BIN ?? "pmd";
  const r = spawnSync(bin, [], { encoding: "utf8" });
  return r.error ? null : bin;
}
