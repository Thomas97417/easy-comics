import { expect, test } from "bun:test";
import { editCut, removeCut, translateCut } from "./cut-stops";
import { extendCut } from "./cut-guides";
import { cropFrame, cutPolygons, cuts } from "./geometry";

const frame = { width: 400, height: 200, rotation: 0, x: 0, y: 0 };
const vertical = (x) => ({ from: { x, y: 0 }, to: { x, y: 1 } });
const horizontal = (x, to, y = 0.5) => ({ from: { x, y }, to: { x: to, y } });
const pieces = (lines, gap = 16) => cutPolygons(frame, lines.map((line) => ({ ...line, gap })));

test("une jonction en T ne touche pas la moitié gauche, avec ou sans gouttière", () => {
  for (const gap of [0, 16]) {
    const [left] = pieces([vertical(0.5)], gap);
    for (const stroke of [horizontal(1, 0.5), horizontal(0.5, 1), horizontal(0.85, 0.65)]) {
      const result = pieces([vertical(0.5), stroke], gap);
      expect(result).toHaveLength(3);
      expect(result[0]).toEqual(left);
      for (const part of result.slice(1)) {
        const panel = cropFrame(frame, part);
        expect(panel.x).toBeCloseTo(200 + gap / 2);
        expect(panel.height).toBeCloseTo(100 - gap / 2);
      }
    }
  }
});

test("une coupe entre deux séparations ne divise que la bande centrale", () => {
  const columns = [vertical(0.25), vertical(0.75)];
  const lines = editCut(columns, 2, horizontal(0.4, 0.65));
  expect(extendCut(lines[2])).toEqual(horizontal(0.25, 0.75));
  const result = pieces(lines);
  expect(result).toHaveLength(4);
  expect(result[0]).toEqual(pieces(columns)[0]);
  expect(result[3]).toEqual(pieces(columns)[2]);
  expect(pieces(editCut(columns, 2, horizontal(0.4, 0.9)))).toHaveLength(5);
  expect(pieces(editCut(columns, 2, horizontal(0.1, 0.9)))).toHaveLength(6);
});

test("les jonctions suivent les déplacements sans créer de prolongements invisibles", () => {
  const right = editCut([vertical(0.5)], 1, horizontal(0.95, 0.49), 184);
  expect(right[1].to.x).toBeCloseTo(0.5);
  const shifted = translateCut(right, 0, vertical(0.6));
  expect(extendCut(shifted[1])).toEqual(horizontal(1, 0.6));
  const moved = translateCut(shifted, 1, horizontal(1, 0, 0.3));
  expect(extendCut(moved[1]).to.x).toBeCloseTo(0.6, 10);
  expect(moved[1].to.y).toBeCloseTo(0.3, 10);
  expect(pieces(moved)).toHaveLength(3);
  const left = editCut(moved, 2, { from: { x: 0.2, y: 0.15 }, to: { x: 0.2, y: 0.25 } });
  expect(extendCut(left[2])).toEqual(vertical(0.2));
  expect(pieces(left)).toHaveLength(4);
  const removed = removeCut(moved, 0);
  expect(extendCut(removed[0])).toEqual(horizontal(1, 0, 0.3));
  expect(pieces(removed)).toHaveLength(2);
});

test("déplacer la séparation au-delà d’un trait court conserve le côté choisi", () => {
  const right = editCut([vertical(0.5)], 1, horizontal(0.65, 0.55));
  const shifted = translateCut(right, 0, vertical(0.8));
  const result = pieces(shifted);
  expect(result).toHaveLength(3);
  expect(result[0]).toEqual(pieces([vertical(0.8)])[0]);
});

test("les coupes obliques et les jonctions successives conservent leurs limites", () => {
  const lines = editCut([cuts[2]], 1, horizontal(0.95, 0.65));
  expect(lines[1].to.x).toBeCloseTo(0.5);
  expect(pieces(lines)).toHaveLength(3);
  const third = editCut(lines, 2, { from: { x: 0.85, y: 0 }, to: { x: 0.85, y: 0.45 } });
  expect(third[2].toStop).toBe(1);
  expect(pieces(third)).toHaveLength(4);
  const changed = editCut(third, 1, horizontal(1, 0.6, 0.7));
  expect(changed[2].to.y).toBeCloseTo(0.7);
  expect(pieces(changed)).toHaveLength(4);
});
