import { expect, test } from "bun:test";
import { storyGuideTargets } from "./guides";
import { applyPreview, previewCards, selectInBox } from "./selection";

const cards = [
  { id: "a", x: 15.5, y: 25, width: 250 },
  { id: "b", x: 330.5, y: 60, width: 180, height: 154 },
];
const camera = { x: 350, y: 300, scale: 1 };
const size = { width: 1200, height: 900 };

test("les écarts égaux se mesurent depuis les limites du groupe et la translation conserve les demi-pixels", () => {
  const all = [...cards, { id: "left", x: -300, y: 0, width: 225 }, { id: "right", x: 500, y: 0 }];
  const targets = storyGuideTargets(all, cards, camera, size);
  const preview = previewCards(cards, { x: -47, y: 20 }, undefined, 1, targets);
  const moved = applyPreview(all, preview);
  expect(preview.guides).toContainEqual({
    kind: "spacing", axis: "x", distance: 40,
    gaps: [{ from: -75, to: -35, position: 86.75 }, { from: 460, to: 500, position: 86.75 }],
  });
  expect(preview.guides).toContainEqual({ kind: "alignment", axis: "y", position: 134, from: -35, to: 712 });
  expect(moved[0]).toEqual({ ...cards[0], x: -35, y: 39.5 });
  expect(moved[1]).toEqual({ ...cards[1], x: 280, y: 74.5 });
  expect(moved[2]).toBe(all[2]);
  expect(moved[3]).toBe(all[3]);
});

test("les positions d’origine de la sélection ne sont jamais des cibles", () => {
  const targets = storyGuideTargets(cards, cards, camera, size);
  const preview = previewCards(cards, { x: 4, y: 5 }, undefined, 1, targets);
  expect(preview.guides).toEqual([]);
  expect(preview.patches.get("a")).toEqual({ x: 19.5, y: 30 });
  expect(preview.patches.get("b")).toEqual({ x: 334.5, y: 65 });
  expect(previewCards(cards, { x: 0, y: 0 }, undefined, 1, targets).patches.size).toBe(0);
});

test("le rectangle tracé à rebours retient les cartes touchées et respecte leurs tailles personnalisées", () => {
  const initial = new Set(["c"]);
  const { ids, box } = selectInBox(cards, { x: 400, y: 200 }, { x: 240, y: 150 }, initial);
  expect(box).toEqual({ x: 240, y: 150, width: 160, height: 50 });
  expect(ids).toEqual(new Set(["a", "b", "c"]));
  expect(initial).toEqual(new Set(["c"]));
});
