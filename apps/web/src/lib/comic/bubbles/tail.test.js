import { expect, test } from "bun:test";
import { rotate } from "../geometry";
import { newPage, newText } from "../model";
import { bubbleLayout } from "./layout";
import { classicBubbleStyle } from "./style";
import { bubbleTailBase, tailCoordinates } from "./tail-base";
import { dragBubbleTail, moveBubbleTail } from "./tail-edit";
import { traceAttachedTail, traceTailEdges } from "./tail-outline";

const bubble = newText(newPage("Test"), "bubble");

function expectPoint(actual, expected) {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
}

test("un tour complet conserve la base, la direction locale, la longueur et le corps", () => {
  for (const shape of ["rounded", "rectangle", "oval", "cloud", "burst", "manga", "double"]) {
    const layer = {
      ...bubble, flipX: true, rotation: 53,
      bubbleStyle: { ...classicBubbleStyle, shape, tailShape: "curved", tailWidth: 16, tailReach: 41 },
    };
    const layout = bubbleLayout(layer);
    const base = bubbleTailBase(layout);
    const before = tailCoordinates(base, layout.tipOnLayer);
    for (let i = 0; i < 48; i++) {
      const target = base.contour.at(base.contour.length * i / 48);
      const delta = rotate({ x: base.center.x - target.x, y: target.y - base.center.y }, layer.rotation);
      const bubbleStyle = dragBubbleTail(layer, "move", delta);
      const next = bubbleLayout({ ...layer, bubbleStyle });
      const moved = bubbleTailBase(next);
      expectPoint(moved.center, target);
      expect(next.body).toEqual(layout.body);
      expect(moved.width).toBeCloseTo(base.width);
      const after = tailCoordinates(moved, next.tipOnLayer);
      expect(after.outward).toBeCloseTo(before.outward);
      expect(after.along).toBeCloseTo(before.along);
    }
  }
});

test("l’attache traverse un coin sans coude ni trait sous la queue", () => {
  const layer = { ...bubble, bubbleStyle: { ...classicBubbleStyle, shape: "rectangle" } };
  const bubbleStyle = moveBubbleTail(layer, { tailPosition: 100 });
  const layout = bubbleLayout({ ...layer, bubbleStyle });
  const base = bubbleTailBase(layout);
  expect(base.start.segment).not.toBe(base.end.segment);
  const points = [];
  const add = (x, y) => points.push({ x, y });
  const path = { moveTo: add, lineTo: add };
  traceAttachedTail(path, base);
  traceTailEdges(path, base, layout.tipOnLayer, "pointed");
  expect(points).toHaveLength(7);
  expectPoint(points[0], base.end);
  expectPoint(points.at(-3), base.start);
  expectPoint(points.at(-2), layout.tipOnLayer);
  expectPoint(points.at(-1), base.end);
});

test("chaque rond garde l’autre attache et la pointe fixes, même à la jonction du contour", () => {
  const layer = { ...bubble, bubbleStyle: { ...classicBubbleStyle, shape: "rectangle", tailPosition: 99 } };
  const layout = bubbleLayout(layer);
  const base = bubbleTailBase(layout);
  for (const point of ["start", "end"]) {
    const fixed = point === "start" ? "end" : "start";
    const target = base.contour.at(base[point].offset + (point === "start" ? -50 : 50));
    const bubbleStyle = dragBubbleTail(layer, "base-" + point, {
      x: target.x - base[point].x, y: target.y - base[point].y,
    });
    const next = bubbleLayout({ ...layer, bubbleStyle });
    expectPoint(next.tipOnLayer, layout.tipOnLayer);
    expectPoint(bubbleTailBase(next)[fixed], base[fixed]);
    expectPoint(bubbleTailBase(next)[point], target);
  }
});

test("le losange peut toujours viser librement après le déplacement d’une ancienne bulle", () => {
  const layer = { ...bubble, bubbleStyle: moveBubbleTail(bubble, { tailSide: "left", tailPosition: 50 }) };
  const layout = bubbleLayout(layer);
  const { x, y } = layout.tipOnLayer;
  const bubbleStyle = dragBubbleTail(layer, "tip", { x: -72, y: 145 });
  const next = bubbleLayout({ ...layer, bubbleStyle });
  expectPoint(next.tipOnLayer, { x: x - 72, y: y + 145 });
  expectPoint(bubbleTailBase(next).center, bubbleTailBase(layout).center);
  expect(next.body).toEqual(bubbleLayout(bubble).body);
});
