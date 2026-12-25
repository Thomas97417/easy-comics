import { expect, test } from "bun:test";
import { newPage, newPanel } from "../model";
import { smartGuideTargets, snapLayerPosition } from "./index";

test("les bords, le centre et les marges restent des repères sur une planche", () => {
  const page = { ...newPage("Planche", { width: 1000, height: 1400 }), margin: 40 };
  const panel = newPanel(page, { x: 120, y: 120, width: 200, height: 300 });
  const scene = smartGuideTargets(page);
  expect(snapLayerPosition(panel, { x: 3, y: 43 }, scene, 1).patch).toEqual({ x: 0, y: 40 });
  expect(snapLayerPosition(panel, { x: 405, y: 554 }, scene, 1).patch).toEqual({ x: 400, y: 550 });
});
