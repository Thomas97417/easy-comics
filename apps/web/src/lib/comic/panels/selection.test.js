import { expect, test } from "bun:test";
import { flattenLayers } from "../layer-stack";
import { newPage, newPanel, newText } from "../model";
import { insertInPanel } from "./contents";
import { shapes } from "./geometry";
import { panelMasks } from "./picking";
import { layersAtPoint, panelContents } from "./selection";

const page = newPage("Planche");
const frame = newPanel(page, { x: 0, y: 0, width: 200, height: 200 });
const background = { ...newText(page, "text"), x: 0, y: 0, width: 200, height: 200 };
const label = { ...newText(page, "text"), x: 50, y: 80, width: 100, height: 40, rotation: 90 };

test("le sélecteur tient compte de la rotation, des calques masqués et des autres cases", () => {
  const hidden = { ...background, id: "caché", hidden: true };
  const top = { ...label, locked: true };
  const other = newPanel(page);
  const stack = insertInPanel([frame, other], frame.id, [background, hidden, top], "case");
  const layers = flattenLayers(stack);
  const members = panelContents(layers, panelMasks(stack, layers, 0.4), frame);
  expect(members).toEqual([top, hidden, background]);
  expect(layersAtPoint(frame, members, { x: 100, y: 65 })).toEqual([top, background]);
  expect(layersAtPoint(frame, members, { x: 60, y: 100 })).toEqual([background]);
  expect(layersAtPoint(frame, members, { x: 250, y: 100 })).toEqual([]);
});

test("une case découpée respecte son masque et propose le contenu qui déborde au premier plan", () => {
  const triangle = { ...frame, polygon: shapes[3].points };
  const outside = { ...background, id: "devant", overflow: true };
  const stack = insertInPanel([triangle], triangle.id, [outside, background], "case");
  const layers = flattenLayers(stack);
  const members = panelContents(layers, panelMasks(stack, layers, 2), triangle);
  expect(layersAtPoint(triangle, members, { x: 100, y: 100 })).toEqual([outside, background]);
  expect(layersAtPoint(triangle, members, { x: 5, y: 5 })).toEqual([outside]);
  expect(layersAtPoint({ ...triangle, hidden: true }, members, { x: 5, y: 5 })).toEqual([]);
});
