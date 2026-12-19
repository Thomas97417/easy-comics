import { expect, test } from "bun:test";
import { adaptWebtoon } from "../adapt-webtoon";
import { selectionBounds } from "../geometry";
import { newPage, newPanel } from "../model";
import { transformChild } from "../panels/transform";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { editDoubleBubble } from "./double-edit";
import { doubleLobes, doubleOutline, lobeCenter, lobeDistance, lobeJunction } from "./double-geometry";
import { bubbleLayout } from "./layout";
import { newBubble } from "./presets";
import { bubbleTailBase } from "./tail-base";
import { dragBubbleTail } from "./tail-edit";

const page = newPage("Test");
const bubble = newBubble(page, "double");

function parts(layer) {
  const { box, style } = bubbleLayout(layer);
  return doubleLobes(box, style).map(part => selectionBounds(layer, part));
}

function expectSame(actual, expected) {
  for (const key of ["x", "y", "width", "height"]) expect(actual[key]).toBeCloseTo(expected[key], 6);
}

test("l’autre bulle reste immobile après rotation, miroir et redimensionnement proportionnel", () => {
  for (const options of [
    { tailSide: "left", firstLobe: "left" }, { tailShape: "none" },
    { tailSide: "top", tailLength: undefined }, { tailInsetSide: "bottom" },
  ]) {
    let layer = { ...bubble, rotation: 37, flipX: true, bubbleStyle: { ...bubble.bubbleStyle, ...options } };
    for (const index of [0, 1]) {
      const before = parts(layer);
      const delta = { x: 7, y: -4 };
      layer = { ...layer, ...editDoubleBubble(layer, index, delta) };
      const part = before[index];
      expectSame(parts(layer)[index], { ...part, x: part.x + delta.x, y: part.y + delta.y });
      expectSame(parts(layer)[1 - index], before[1 - index]);
      layer = { ...layer, ...editDoubleBubble(layer, index, { x: 32, y: -10 }, { x: -1, y: -1 }, true) };
      const resized = parts(layer)[index];
      expect(resized.width).not.toBeCloseTo(part.width);
      expect(resized.width / resized.height).toBeCloseTo(part.width / part.height, 6);
      expectSame(parts(layer)[1 - index], before[1 - index]);
    }
  }
});

test("le contour reste fermé et les deux centres accessibles quand on tire dans toutes les directions", () => {
  const layer = { ...bubble, ...editDoubleBubble(bubble, 0, { x: 170, y: 120 }, { x: 1, y: -1 }) };
  const [a, b] = parts(layer).map(lobeCenter);
  for (const [x, y] of [[0, 0], [800, 0], [-800, 0], [0, 800], [0, -800], [600, -600]]) {
    const changed = { ...layer, ...editDoubleBubble(layer, 0, { x: b.x - a.x + x, y: b.y - a.y + y }) };
    expectSame(parts(changed)[1], parts(layer)[1]);
    const { box, style } = bubbleLayout(changed);
    const lobes = doubleLobes(box, style);
    const junction = lobeJunction(lobes);
    for (const i of [0, 1]) {
      expect(lobeDistance(lobes[i], junction)).toBeLessThan(1);
      expect(lobeDistance(lobes[i], lobeCenter(lobes[1 - i]))).toBeGreaterThanOrEqual(1 - 1e-8);
    }
    const path = doubleOutline(box, style);
    const inside = path.some(p => lobes.some(part => lobeDistance(part, p) < 1 - 1e-6));
    expect(inside).toBe(false);
    expect(path.filter(p => lobes.every(part => Math.abs(lobeDistance(part, p) - 1) < 1e-6))).toHaveLength(2);
  }
});

test("les deux tailles de texte sont enregistrées et suivent les changements d’échelle de la planche", async () => {
  const layer = { ...bubble, fontSize: 24, secondFontSize: 15 };
  const edited = { ...layer, ...editDoubleBubble(layer, 1, { x: -40, y: 30 }, { x: -1, y: 1 }) };
  const comic = { title: "Test", pages: [{ ...page, width: 540, layers: [edited] }] };
  const saved = await decodeComicFile(encodeComicFile(comic));
  expect(saved.pages[0].layers[0]).toMatchObject({ fontSize: 24, secondFontSize: 15 });
  const vertical = adaptWebtoon(saved, "whole");
  expect(vertical.pages[0].layers[0]).toMatchObject({ fontSize: 48, secondFontSize: 30 });
  const frame = newPanel(page);
  const smaller = { ...frame, width: frame.width / 2, height: frame.height / 2 };
  expect(transformChild(edited, frame, smaller)).toMatchObject({ fontSize: 12, secondFontSize: 7.5 });
});

test("la queue suit sa réplique et peut toujours faire le tour d’une double bulle enregistrée", async () => {
  const moved = { ...bubble, ...editDoubleBubble(bubble, 0, { x: -20, y: 24 }) };
  const layer = { ...moved, ...editDoubleBubble(moved, 1, { x: -72, y: 46 }, { x: -1, y: 1 }) };
  const comic = { title: "Test", pages: [{ ...page, layers: [layer] }] };
  expect(await decodeComicFile(encodeComicFile(comic))).toEqual(comic);
  const layout = bubbleLayout(layer);
  const base = bubbleTailBase(layout);
  const tip = bubbleLayout(bubble).tipOnLayer;
  expect(layer.x + layout.tipOnLayer.x).toBeCloseTo(bubble.x + tip.x - 20);
  expect(layer.y + layout.tipOnLayer.y).toBeCloseTo(bubble.y + tip.y + 24);
  for (let i = 0; i < 24; i++) {
    const target = base.contour.at(base.contour.length * i / 24);
    const bubbleStyle = dragBubbleTail(layer, "move", { x: target.x - base.center.x, y: target.y - base.center.y });
    const { center } = bubbleTailBase(bubbleLayout({ ...layer, bubbleStyle }));
    expect(center.x).toBeCloseTo(target.x, 6);
    expect(center.y).toBeCloseTo(target.y, 6);
  }
});
