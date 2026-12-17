/**
 * 5.5 : cache d'images d'un document (lu une fois par cible, erreurs passagères
 * relues, vidage), raisons d'erreur, corps binaire de `read_image`.
 */
import { describe, expect, it } from "vitest";
import { parseImageResponse, type DocId, type LoadedImage } from "../src/ipc";
import { ImageCache, imageFailure } from "../src/state/images";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function counter(result: (target: string) => Promise<LoadedImage>) {
  const calls: { docId: DocId | null; target: string }[] = [];
  return {
    calls,
    read: (docId: DocId | null, target: string) => {
      calls.push({ docId, target });
      return result(target);
    },
  };
}

describe("5.5 : ImageCache", () => {
  it("le même fichier n'est lu qu'une fois par document, avec le type détecté", async () => {
    const fake = counter(() => Promise.resolve({ mime: "image/png", bytes: PNG }));
    const cache = new ImageCache({ read: fake.read, docId: () => 7 });
    const [a, b] = await Promise.all([cache.load("img/a.png"), cache.load("img/a.png")]);
    const again = await cache.load("img/a.png");
    expect(fake.calls).toEqual([{ docId: 7, target: "img/a.png" }]);
    expect(a).toBe(b);
    expect(again).toBe(a);
    expect(a.ok && a.blob.type).toBe("image/png");
    expect(a.ok && a.blob.size).toBe(PNG.length);
  });

  it("vidé : relu (nouveau document, chemin changé, fermeture)", async () => {
    const fake = counter(() => Promise.resolve({ mime: "image/png", bytes: PNG }));
    const cache = new ImageCache({ read: fake.read, docId: () => 1 });
    await cache.load("a.png");
    cache.clear();
    expect(cache.size).toBe(0);
    await cache.load("a.png");
    expect(fake.calls).toHaveLength(2);
  });

  it("erreurs définitives gardées ; passagères relues", async () => {
    const errors: Record<string, unknown> = {
      "absente.png": { kind: "notFound", path: "/d/absente.png" },
      "rel.png": { kind: "documentNotSaved", path: "" },
    };
    const fake = counter((target) =>
      // Tauri rejette avec l'objet AppError sérialisé, pas avec une Error.
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      Promise.reject(errors[target]),
    );
    const cache = new ImageCache({ read: fake.read, docId: () => null });
    expect(await cache.load("absente.png")).toEqual({ ok: false, reason: "notFound" });
    expect(await cache.load("absente.png")).toEqual({ ok: false, reason: "notFound" });
    expect(await cache.load("rel.png")).toEqual({ ok: false, reason: "notSaved" });
    expect(await cache.load("rel.png")).toEqual({ ok: false, reason: "notSaved" });
    expect(fake.calls.map((c) => c.target)).toEqual(["absente.png", "rel.png", "rel.png"]);
  });

  it("chaque kind d'erreur Rust a sa raison", () => {
    const cases: [string, string][] = [
      ["documentNotSaved", "notSaved"],
      ["notFound", "notFound"],
      ["imageTooLarge", "tooLarge"],
      ["notAnImage", "notAnImage"],
      ["networkPathRefused", "network"],
      ["permissionDenied", "denied"],
      ["imageNotLocal", "notLocal"],
      ["io", "other"],
    ];
    for (const [kind, reason] of cases) {
      expect(imageFailure({ kind, path: "x", detail: "d" }), kind).toBe(reason);
    }
    expect(imageFailure(new Error("x"))).toBe("other");
  });
});

describe("5.5 : réponse binaire de read_image", () => {
  it("[longueur][type][octets]", () => {
    const mime = "image/png";
    const body = new Uint8Array([mime.length, ...new TextEncoder().encode(mime), ...PNG]);
    const image = parseImageResponse(body.buffer);
    expect(image.mime).toBe("image/png");
    expect([...image.bytes]).toEqual([...PNG]);
  });

  it("réponse invalide : erreur", () => {
    expect(() => parseImageResponse(new Uint8Array([]))).toThrow();
    expect(() => parseImageResponse(new Uint8Array([3, 97, 98, 99, 1]))).toThrow();
  });
});
