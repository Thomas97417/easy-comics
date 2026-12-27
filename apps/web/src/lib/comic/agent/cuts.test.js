import { expect, test } from "bun:test";
import { frameGuide } from "@my-better-t-app/backend/agent/composition";
import { resolveCuts } from "@my-better-t-app/backend/agent/cuts";
import { validatePlan } from "@my-better-t-app/backend/agent/validate";
import { flattenLayers, layerLocations, panelFrame } from "../layer-stack";
import { fillFrame, newPage, newPanel, newText } from "../model";
import { insertInPanel } from "../panels/contents";
import { framePoint } from "../panels/geometry";
import { selectionFrame } from "../selection-transform";
import { compose } from "./compose";
import { saferPanelCut } from "./composition/panorama";
import { readProject } from "./project";
import { organizeStoryboard, storyboardCaseCount } from "./storyboard";

const page = { ...newPage("La course"), id: "p" };
const frame = { ...newPanel(page, { x: 100, y: 120, width: 900, height: 505 }), id: "view" };
const scope = { active: page.id, selection: [frame.id] };
const plan = (...commands) => ({ message: "Scène", commands: commands.map(c => ({ pageId: page.id, ...c })) });
const comic = layers => ({ title: "Test", pages: [{ ...page, layers }] });
const cut = {
  tool: "cutPanel", id: frame.id, groupId: "panorama", gap: 15, columns: 3,
  cuts: [{ through: { x: .85, y: .5 }, perpendicularTo: 2, toStop: 2 }],
  newIds: ["middle", "top", "bottom"],
};
const transform = { tool: "transformGroup", id: "panorama", scale: 1.2, dx: -25, dy: 80, rotation: 8 };
const ungroup = { tool: "ungroupLayers", id: "panorama" };

test("l’aperçu conserve tous les identifiants, cadrages, masques et copies après transformation", () => {
  const image = {
    ...fillFrame(frame, new Blob(["panorama"], { type: "image/png" })), rotation: 17, flipX: true,
    imagePlacement: { x: -40, y: -70, width: 1000, height: 630 },
  };
  const text = { ...newText(page, "text"), x: 0, y: 0, width: 1400, height: 950, fontSize: 40 };
  const source = comic(insertInPanel([image], image.id, [text], "mask"));
  const proposal = plan(cut, transform);
  const context = readProject(source, source.pages[0], new Set([frame.id]));
  expect(validatePlan(proposal, context).drawings).toHaveLength(0);
  const preview = compose(source, scope, proposal, new Map(), true);
  const result = compose(source, scope, proposal, new Map(), false, preview);
  expect(result.comic).toEqual(preview.comic);
  const [group] = result.pages[0].layers;
  expect(group).toMatchObject({ name: "Découpe 1", id: result.layerIds.get("panorama") });
  const pieces = group.layers.map(panelFrame);
  expect(pieces.map(p => p.id)).toEqual([image.id, ...cut.newIds.map(id => result.layerIds.get(id))]);
  const ids = layerLocations([group]).map(({ entry }) => entry.id);
  expect(new Set(ids).size).toBe(ids.length);
  const guide = frameGuide(proposal, context);
  const origin = layer => framePoint(layer, {
    x: layer.imagePlacement.x / layer.width, y: layer.imagePlacement.y / layer.height,
  });
  pieces.forEach((piece, index) => {
    expect(piece.rotation).toBe(25);
    expect(piece.source).toBe(image.source);
    expect(piece.x).toBeCloseTo(guide[index].x, 7);
    expect(piece.y).toBeCloseTo(guide[index].y, 7);
    expect(origin(piece).x).toBeCloseTo(origin(pieces[0]).x, 7);
    expect(origin(piece).y).toBeCloseTo(origin(pieces[0]).y, 7);
    expect(group.layers[index].layers[1].fontSize).toBeCloseTo(48);
  });
  expect(selectionFrame(pieces).width).toBeCloseTo(frame.width * 1.2);
  const separated = compose(source, scope, plan(cut, transform, ungroup), new Map(), false, result);
  expect(separated.pages[0].layers).toEqual(group.layers);
  expect(source.pages[0].layers[0].layers).toEqual([image, text]);
});

test("sans groupement les cases restent indépendantes et un calque partagé seulement à droite garde son alias", () => {
  const text = { ...newText(page, "text"), x: 800, y: 150, width: 120, height: 400 };
  const source = comic(insertInPanel([frame], frame.id, [text], "mask"));
  const proposal = plan({ ...cut, groupId: undefined, groupAfterCut: false },
    { tool: "updateLayer", id: text.id, patch: { text: "En haut" } });
  const result = compose(source, scope, proposal, new Map());
  const pieces = result.pages[0].layers;
  expect(pieces.map(p => p.layers.length)).toEqual([1, 1, 2, 2]);
  expect(pieces[2].layers[1]).toMatchObject({ id: text.id, text: "En haut" });
  expect(pieces[3].layers[1].id).not.toBe(text.id);
  expect(pieces[3].layers[1].text).toBe(text.text);
});

test("un groupe existant se transforme sans illustration et la dissociation préserve les masques", () => {
  const source = comic([frame]);
  const grouped = compose(source, scope, plan({ ...cut, groupId: undefined }), new Map());
  const [group] = grouped.pages[0].layers;
  const [sheet] = organizeStoryboard(plan(cut, transform).commands, source.pages);
  expect(storyboardCaseCount(sheet)).toBe(4);
  const value = plan({ ...transform, id: group.id }, { ...ungroup, id: group.id });
  const result = compose(grouped.comic, scope, value, new Map());
  expect(result.pages[0].layers).toHaveLength(4);
  const after = selectionFrame(result.pages[0].layers);
  expect(after.x + after.width / 2).toBeCloseTo(frame.x + frame.width / 2 - 25);
  expect(after.y + after.height / 2).toBeCloseTo(frame.y + frame.height / 2 + 80);
  expect(result.modifiedLayers.ids.size).toBe(5);
  group.layers[1].locked = true;
  expect(() => compose(grouped.comic, scope, value, new Map())).toThrow("verrous");
  const masked = comic(insertInPanel([frame], frame.id, [newText(page, "text")], "panorama"));
  expect(() => compose(masked, scope, plan(ungroup), new Map())).toThrow("masque");
  expect(flattenLayers(masked.pages[0].layers)).toHaveLength(2);
});

test("le contrôle de contraste déplace le trait libre et reconnecte la coupe perpendiculaire", () => {
  const data = new Uint8ClampedArray(40000);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  for (let y = 30; y < 40; y++) for (let x = 45; x < 55; x++) data.set([245, 196, 30], 4 * (y * 100 + x));
  const pixels = { width: 100, height: 100, data };
  const proposal = { ...cut, fixed: false, columns: undefined, newIds: ["up", "down"], cuts: [
    { from: { x: .5, y: 0 }, to: { x: .5, y: 1 } },
    { perpendicularTo: 1, through: { x: .8, y: .5 }, toStop: 1 },
  ] };
  const adjusted = saferPanelCut(proposal, pixels, frame);
  const [first, second] = resolveCuts(frame, adjusted);
  expect(Math.abs(first.from.x - .5)).toBeGreaterThan(.08);
  expect(first.to.x).toBe(first.from.x);
  expect(second.to.x).toBeCloseTo(first.from.x);
  expect(second.gap).toBe(15);
  const legacy = { ...proposal, fixed: undefined };
  expect(saferPanelCut(legacy, pixels, frame)).toBe(legacy);
  const fixed = { ...proposal, fixed: true };
  expect(saferPanelCut(fixed, pixels, frame)).toBe(fixed);
  expect(saferPanelCut(cut, pixels, frame)).toBe(cut);
});
