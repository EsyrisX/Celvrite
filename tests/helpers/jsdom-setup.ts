/**
 * jsdom ne calcule aucune mise en page : `Range.getClientRects` et
 * `getBoundingClientRect` n'existent pas, alors que ProseMirror s'en sert pour
 * faire défiler jusqu'au curseur. On fournit des rectangles vides, uniquement
 * dans les tests (ce fichier est chargé par `vitest.config.ts`).
 */
if (typeof Range !== "undefined") {
  const emptyRect = (): DOMRect => new DOMRect(0, 0, 0, 0);
  const emptyList = (): DOMRectList => {
    const list: DOMRect[] = [];
    const rects: unknown = Object.assign(list, { item: () => null });
    return rects as DOMRectList;
  };
  Range.prototype.getBoundingClientRect = emptyRect;
  Range.prototype.getClientRects = emptyList;
  Element.prototype.getClientRects = emptyList;
}
