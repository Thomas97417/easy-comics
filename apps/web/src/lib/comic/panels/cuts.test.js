import { expect, test } from "bun:test";
import { layerLocations, panelFrame } from "../layer-stack";
import { fillFrame, newPage, newPanel, newText } from "../model";
import { insertInPanel, splitPanel } from "./contents";
import { moveCut, relatedCut, snapCutEnd } from "./cut-guides";
import { cutPolygons, cuts, framePoint, rectangle, shapes, validPolygon } from "./geometry";

const page = newPage("Planche");
const frame = newPanel(page, { x: 100, y: 200, width: 600, height: 300 });
const vertical = (x) => ({ from: { x, y: 0 }, to: { x, y: 1 }, gap: 12 });
const grid = [vertical(1 / 3), vertical(2 / 3), { ...cuts[1], gap: 12 }];

test("deux parallèles et une perpendiculaire traversent toute la case avec des espaces constants", () => {
  const parts = cutPolygons(frame, grid);
  expect(parts).toHaveLength(6);
  const pieces = splitPanel([frame], frame.id, parts);
  const bounds = pieces.map(({ x, y, width, height }) => [x, y, width, height].map(Math.round));
  expect(bounds).toEqual([
    [100, 200, 194, 144], [100, 356, 194, 144],
    [306, 200, 188, 144], [306, 356, 188, 144],
    [506, 200, 194, 144], [506, 356, 194, 144],
  ]);
  expect(pieces[0].id).toBe(frame.id);
  expect(pieces.map((p) => p.name)).toEqual([1, 2, 3, 4, 5, 6].map((n) => frame.name + " " + n));
});

test("une coupe superposée, dégénérée ou trop proche du bord invalide tout le lot", () => {
  for (const extra of [grid[0], vertical(0.01), vertical(0.36), { from: rectangle[1], to: rectangle[1], gap: 0 }]) {
    expect(cutPolygons(frame, [...grid, extra])).toEqual([]);
  }
  expect(cutPolygons(frame, [])).toEqual([]);
  expect(cutPolygons(frame, [grid[0]])).toEqual(cutPolygons(frame, grid[0]));
});

test("une intersection sur un sommet conserve le contour libre sans sommet en double", () => {
  const diamond = { ...frame, polygon: shapes.find((s) => s.id === "diamond").points };
  const parts = cutPolygons(diamond, cuts.slice(0, 2).map((cut) => ({ ...cut, gap: 0 })));
  expect(parts).toHaveLength(4);
  expect(parts.every((part) => part.length === 3 && validPolygon(part))).toBe(true);
});

test("une image tournée reste raccord, les masques sont indépendants et le débordement reste unique", () => {
  const image = { ...fillFrame(frame, new Blob()), flipX: true, rotation: 17 };
  const placement = { x: -40, y: -70, width: 800, height: 480 };
  const caption = { ...newText(page, "text"), overflow: true };
  const background = newPanel(page, { x: 0, y: 0, width: 900, height: 800 });
  const stack = insertInPanel([image], image.id, [background, caption], "group");
  const groups = splitPanel(stack, image.id, cutPolygons(image, grid), placement);
  const ids = layerLocations(groups).map(({ entry }) => entry.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(groups.flatMap((item) => item.layers).filter((l) => l.overflow)).toHaveLength(1);
  const origin = (layer, pos) => framePoint(layer, { x: pos.x / layer.width, y: pos.y / layer.height });
  const before = origin(image, placement);
  for (const group of groups) {
    const piece = panelFrame(group);
    expect(piece.source).toBe(image.source);
    expect(group.layers[1].x).toBe(background.x);
    const after = origin(piece, piece.imagePlacement);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  }
  expect(stack[0].layers).toEqual([image, background, caption]);
});

test("les guides mesurent les parallèles et perpendiculaires obliques en pixels, dans les deux sens", () => {
  const reference = { from: { x: 0, y: 0 }, to: { x: 1, y: 0.5 } };
  const origin = { x: 0.5, y: 0.5 };
  for (const sign of [-1, 1]) {
    const parallel = snapCutEnd(origin, { x: 0.5 + sign * 0.4, y: 0.51 + sign * 0.2 }, frame, [reference], 1);
    expect(parallel.guide).toEqual({ label: "Parallèle à la coupe 1", reference: 0 });
    expect(parallel.point.y - 0.5).toBeCloseTo((parallel.point.x - 0.5) / 2);
    const right = snapCutEnd(origin, { x: 0.505 - sign * 0.05, y: 0.5 + sign * 0.4 }, frame, [reference], 1);
    expect(right.guide).toEqual({ label: "Perpendiculaire à la coupe 1", reference: 0 });
    expect(right.point.y - 0.5).toBeCloseTo(-8 * (right.point.x - 0.5));
  }
  const free = { x: 0.9, y: 0.75 };
  expect(snapCutEnd(origin, free, frame, [reference], 1)).toEqual({ point: free, guide: undefined });
  expect(snapCutEnd(origin, { x: 0.9, y: 0.7 }, frame, [reference], 0).guide).toBeUndefined();
});

test("les raccourcis bisectent une zone libre et les repères de position sont débrayables", () => {
  const line = vertical(0.5);
  const parts = cutPolygons(frame, line);
  const parallel = relatedCut(line, frame, parts, false);
  expect(parallel.from.x).toBeCloseTo(0.245);
  expect(parallel.to.x).toBeCloseTo(0.245);
  const diagonal = { ...cuts[2], gap: 12 };
  const other = relatedCut(diagonal, frame, cutPolygons(frame, diagonal), true);
  expect(cutPolygons(frame, [diagonal, { ...other, gap: 12 }])).toHaveLength(4);
  const product = (other.to.x - other.from.x) * (diagonal.to.x - diagonal.from.x) * frame.width ** 2 +
    (other.to.y - other.from.y) * (diagonal.to.y - diagonal.from.y) * frame.height ** 2;
  expect(product).toBeCloseTo(0);
  const target = { x: 0.34, y: 0.8 };
  expect(moveCut(line, line.from, target, frame, true).line.from.x).toBeCloseTo(1 / 3);
  expect(moveCut(line, line.from, target, frame, false).line.from.x).toBeCloseTo(0.34);
});
