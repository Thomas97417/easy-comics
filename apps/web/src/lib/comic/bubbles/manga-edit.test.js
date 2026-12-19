import { expect, test } from "bun:test";
import { validPolygon } from "@my-better-t-app/backend/panel-shapes";
import { reflect, rotate } from "../geometry";
import { newPage } from "../model";
import { panelHit } from "../panels/picking";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { bubbleLayout } from "./layout";
import { mangaHandles, maxMangaPoints } from "./manga-curve";
import { drawManga, dragMangaPoint, reshapeManga } from "./manga-edit";
import { mangaTextArea } from "./manga-lettering";
import { newBubble } from "./presets";
import { bubbleTailBase, tailCoordinates } from "./tail-base";
import { dragBubbleTail, moveBubbleTail } from "./tail-edit";

const page = newPage("Test");
const layer = newBubble(page, "manga");
const notch = [[10, 10], [350, 10], [350, 74], [120, 74], [120, 224], [350, 224], [350, 304], [10, 304]]
  .map(([x, y]) => ({ x, y }));

function vertices(layer) {
  const { box, style } = bubbleLayout(layer);
  const cx = layer.width / 2, cy = layer.height / 2;
  return mangaHandles(box, style.mangaPoints, style.relief).map(p => {
    const d = rotate(reflect(layer, { x: p.x - cx, y: p.y - cy }), layer.rotation);
    return { x: layer.x + cx + d.x, y: layer.y + cy + d.y };
  });
}

test("les points suivent la souris même hors cadre après rotation et miroir", () => {
  const original = { ...layer, rotation: 28, flipX: true };
  const moved = { ...original, ...dragMangaPoint(original, 0, { x: -67, y: -37 }) };
  const before = vertices(original);
  expect(moved.width).toBeGreaterThan(original.width);
  for (const [i, p] of vertices(moved).entries()) {
    expect(p.x).toBeCloseTo(before[i].x - (i ? 0 : 67), 6);
    expect(p.y).toBeCloseTo(before[i].y - (i ? 0 : 37), 6);
  }
  expect(dragMangaPoint({ ...layer, locked: true }, 0, { x: 1, y: 1 })).toBeUndefined();
  expect(reshapeManga(layer, [notch[0], notch[6], notch[1], notch[7]])).toBeUndefined();
});

test("le dessin libre se referme dans les deux sens et conserve ses angles et son grain après sauvegarde", async () => {
  for (const stroke of [notch, [...notch].reverse()]) {
    const drawing = { ...layer, ...drawManga(layer, [...stroke, stroke[0]], 0.6) };
    const style = drawing.bubbleStyle;
    expect(style.mangaPoints).toHaveLength(notch.length);
    expect(style.mangaPoints.every(p => p.corner)).toBe(true);
    const path = bubbleTailBase(bubbleLayout(drawing)).outline;
    expect(validPolygon(path)).toBe(true);
    const plain = { ...drawing, bubbleStyle: { ...style, relief: 0 } };
    expect(bubbleTailBase(bubbleLayout(plain)).outline).not.toEqual(path);
    const comic = { title: "Test", pages: [{ ...page, layers: [drawing] }] };
    const saved = await decodeComicFile(encodeComicFile(comic));
    expect(bubbleTailBase(bubbleLayout(saved.pages[0].layers[0])).outline).toEqual(path);
  }
  expect(drawManga(layer, notch.slice(0, 2), 1)).toBeUndefined();
  const overshoot = [...notch, { x: 11, y: 22 }, { x: 10, y: -7 }, { x: 13, y: -10 }];
  expect(drawManga(layer, overshoot, 1)).toEqual(drawManga(layer, notch, 1));
  expect(drawManga(layer, [notch[0], notch[6], notch[1], notch[7]], 1)).toBeUndefined();
  const loop = Array.from({ length: 720 }, (_, i) => {
    const t = Math.PI * i / 360;
    return { x: 180 + 120 * Math.cos(t), y: 240 + 180 * Math.sin(t) };
  });
  const knots = drawManga(layer, loop, 1).bubbleStyle.mangaPoints;
  expect(knots.length).toBeLessThanOrEqual(maxMangaPoints);
  expect(knots.some(p => p.corner)).toBe(false);
});

test("le texte évite un creux central et la queue atteint même la face intérieure du contour", () => {
  const bubble = { ...layer, ...drawManga(layer, notch, 1) };
  const layout = bubbleLayout(bubble);
  const base = bubbleTailBase(layout);
  const { box } = layout;
  expect(panelHit(base.outline, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, 0)).toBe("outside");
  const area = mangaTextArea(layout, 0);
  for (let i = -10; i <= 10; i++) {
    const y = area.height * i / 20;
    const half = area.widthAt(Math.abs(y)) / 2;
    for (const dx of [-half, 0, half]) {
      expect(panelHit(base.outline, { x: area.cx + dx, y: area.cy + y }, 0)).toBe("inside");
    }
  }
  const old = tailCoordinates(base, layout.tipOnLayer);
  for (let i = 0; i < 32; i++) {
    const target = base.contour.at(base.contour.length * i / 32);
    const bubbleStyle = dragBubbleTail(bubble, "move", { x: target.x - base.center.x, y: target.y - base.center.y });
    const moved = bubbleLayout({ ...bubble, bubbleStyle });
    const next = bubbleTailBase(moved);
    expect(next.center.x).toBeCloseTo(target.x, 6);
    expect(next.center.y).toBeCloseTo(target.y, 6);
    expect(tailCoordinates(next, moved.tipOnLayer).outward).toBeCloseTo(old.outward, 6);
    const reset = moveBubbleTail({ ...bubble, bubbleStyle }, { mangaPoints: undefined });
    const restored = bubbleLayout({ ...bubble, bubbleStyle: reset });
    expect(reset.mangaTail).toBeUndefined();
    expect(tailCoordinates(bubbleTailBase(restored), restored.tipOnLayer).outward).toBeCloseTo(old.outward, 6);
  }
});
