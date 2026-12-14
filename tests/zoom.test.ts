/** 3.8 : zoom de l'éditeur (logique pure) et zoom natif de WebView2 désactivé. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ZOOM_MAX, ZOOM_MIN, clampZoom, createZoom, nextZoom } from "../src/ui/zoom";

const wheel = (deltaY: number, mods: { ctrlKey?: boolean; deltaMode?: number } = {}) => {
  const preventDefault = vi.fn();
  const event = {
    deltaY,
    deltaMode: mods.deltaMode ?? 0,
    ctrlKey: mods.ctrlKey ?? true,
    metaKey: false,
    preventDefault,
  } as unknown as WheelEvent;
  return { event, preventDefault };
};

describe("zoom", () => {
  it("pas de 10 %, bornes 50 % et 300 %", () => {
    expect(nextZoom(100, 1)).toBe(110);
    expect(nextZoom(100, -1)).toBe(90);
    expect(nextZoom(300, 1)).toBe(300);
    expect(nextZoom(50, -1)).toBe(50);
    expect(nextZoom(105, 1)).toBe(110); // réaligné sur le pas
    expect(clampZoom(1000)).toBe(ZOOM_MAX);
    expect(clampZoom(1)).toBe(ZOOM_MIN);
    expect(clampZoom(Number.NaN)).toBe(100);
  });

  it("plus, moins, retour à 100 % ; apply seulement si le niveau change", () => {
    const apply = vi.fn();
    const zoom = createZoom(apply);
    zoom.zoomIn();
    zoom.zoomIn();
    expect(zoom.level).toBe(120);
    zoom.reset();
    expect(zoom.level).toBe(100);
    zoom.reset();
    expect(apply).toHaveBeenCalledTimes(3);
    for (let i = 0; i < 40; i++) zoom.zoomOut();
    expect(zoom.level).toBe(50);
    for (let i = 0; i < 40; i++) zoom.zoomIn();
    expect(zoom.level).toBe(300);
  });

  it("Ctrl+molette : preventDefault (pas de zoom de la page), un cran = un pas", () => {
    const zoom = createZoom(() => undefined);
    const up = wheel(-3, { deltaMode: 1 });
    zoom.onWheel(up.event);
    expect(up.preventDefault).toHaveBeenCalled();
    expect(zoom.level).toBe(110);
    zoom.onWheel(wheel(3, { deltaMode: 1 }).event);
    expect(zoom.level).toBe(100);
  });

  it("molette en pixels (pavé tactile) : un pas tous les 100 pixels", () => {
    const zoom = createZoom(() => undefined);
    zoom.onWheel(wheel(-60).event);
    expect(zoom.level).toBe(100);
    zoom.onWheel(wheel(-60).event);
    expect(zoom.level).toBe(110);
  });

  it("molette sans Ctrl : défilement normal, aucun effet", () => {
    const zoom = createZoom(() => undefined);
    const plain = wheel(-300, { ctrlKey: false });
    zoom.onWheel(plain.event);
    expect(plain.preventDefault).not.toHaveBeenCalled();
    expect(zoom.level).toBe(100);
  });

  it("le zoom natif de WebView2 est désactivé (un seul zoom sous Windows)", () => {
    const conf = JSON.parse(
      readFileSync(join(import.meta.dirname, "..", "src-tauri", "tauri.conf.json"), "utf8"),
    ) as { app: { windows: { zoomHotkeysEnabled?: boolean }[] } };
    for (const w of conf.app.windows) expect(w.zoomHotkeysEnabled).toBe(false);
  });
});
