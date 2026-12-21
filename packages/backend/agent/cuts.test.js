import { expect, test } from "bun:test";
import { direction } from "../panel-lines";
import { frameGuide } from "./composition";
import { cutParts, cutPresets, resolveCuts } from "./cuts";
import { refine } from "./direction";
import { reviewPlan } from "./review";
import { validatePlan } from "./validate";

const page = { id: "p", name: "Ouverture", width: 1000, height: 1400 };
const context = { active: "p", title: "Test", pages: [page], layers: [], selection: [] };
const bounds = { x: 50, y: 50, width: 900, height: 505 };
const layout = { tool: "createLayout", layout: "custom", frames: [{ id: "view", bounds }] };
const image = { tool: "generateImage", id: "view", prompt: "Un panorama" };
const horizontal = { through: { x: .85, y: .5 }, perpendicularTo: 2, toStop: 2 };
const cut = {
  tool: "cutPanel", id: "view", groupId: "panorama", gap: 15,
  columns: 3, cuts: [horizontal], newIds: ["middle", "top", "bottom"],
};
const transform = { tool: "transformGroup", id: "panorama", scale: 1.2, dx: 60, dy: 80, rotation: 8 };
const ungroup = { tool: "ungroupLayers", id: "panorama" };
const plan = (...commands) => ({ message: "Scène", commands: commands.map(c => ({ pageId: "p", ...c })) });
const check = (...steps) => validatePlan(plan(layout, ...steps), context);
const vertical = { from: { x: .5, y: 0 }, to: { x: .5, y: 1 } };

test("tous les exemples proposés à l’agent peuvent s’appliquer directement à un cadre", () => {
  for (const example of cutPresets.examples) {
    const command = { tool: "cutPanel", id: "view", ...example };
    const frames = frameGuide(plan(layout, command), context);
    expect(frames.map(f => f.id)).toEqual(["view", ...example.newIds]);
  }
});

test("trois colonnes égales et un arrêt à droite donnent quatre cadres pour un seul dessin", () => {
  const proposal = plan(layout, image, cut, transform, ungroup);
  expect(validatePlan(proposal, context).drawings).toHaveLength(1);
  const guide = frameGuide(plan(layout, image, cut), context);
  expect(guide.map(({ id, x, y, width, height }) => [id, ...[x, y, width, height].map(Math.round)])).toEqual([
    ["view", 50, 50, 290, 505], ["middle", 355, 50, 290, 505],
    ["top", 660, 50, 290, 245], ["bottom", 660, 310, 290, 245],
  ]);
  expect(frameGuide(proposal, context)[3].rotation).toBe(8);
  const after = check(cut, transform, ungroup, { tool: "generateImage", id: "bottom", prompt: "Zoom" });
  expect(after.drawings[0].aspect).toBeCloseTo(290 / 245);
  expect(reviewPlan(proposal, page, ["2"]).excluded).toEqual(["2", "3", "4"]);
  const caption = { tool: "addText", text: "Vite", bounds, id: "t", panelId: "bottom" };
  expect(reviewPlan(plan(layout, cut, caption), page, ["1"]).excluded).toEqual(["1", "2"]);
});

test("les contraintes obliques sont exactes en pixels sur un panorama rectangulaire", () => {
  const command = { ...cut, columns: undefined, newIds: ["a", "b", "c", "d", "e"], cuts: [
    { from: { x: .25, y: 0 }, to: { x: .4, y: 1 } },
    { parallelTo: 1, through: { x: .7, y: .5 } },
    { perpendicularTo: 1, through: { x: .5, y: .5 } },
  ] };
  const [a, b, c] = resolveCuts(bounds, command).map(line => direction(line, bounds));
  expect(a.x * b.y - a.y * b.x).toBeCloseTo(0, 7);
  expect(a.x * c.x + a.y * c.y).toBeCloseTo(0, 7);
  expect(cutParts(bounds, command)).toHaveLength(6);
  expect(check(command).drawings).toHaveLength(0);
});

test("une grille conserve l’ordre par colonne et les deux extrémités peuvent rejoindre une séparation", () => {
  const grid = { ...cut, columns: 2, rows: 2, cuts: undefined };
  const frames = frameGuide(plan(layout, grid), context);
  expect(frames[1].y).toBeGreaterThan(frames[0].y);
  expect(frames[2].x).toBeGreaterThan(frames[0].x);
  const middle = { ...cut, cuts: [{ ...horizontal, fromStop: 2, toStop: 1 }] };
  const parts = frameGuide(plan(layout, middle), context);
  expect(parts.map(part => Math.round(part.height))).toEqual([505, 245, 245, 505]);
  // The missing corner of a right triangle must not be assigned a fourth ID.
  const triangle = { ...bounds, polygon: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] };
  expect(cutParts(triangle, { ...grid, newIds: ["bottom", "right"] })).toHaveLength(3);
  expect(cutParts(triangle, grid)).toHaveLength(0);
});

test("refuse avant génération les jonctions impossibles, les doublons, les groupes invalides et les verrous", () => {
  for (const patch of [
    { newIds: ["one"] }, { newIds: ["a", "a", "b"] }, { groupId: "middle" },
    { groupAfterCut: false }, { cuts: [{ ...horizontal, toStop: 3 }] },
    { cuts: [{ ...horizontal, parallelTo: 1 }] }, { cuts: [{ ...horizontal, perpendicularTo: 4 }] },
    { cuts: [{ ...vertical, toStop: 1 }] }, { columns: 16, rows: 16 }, { secondId: "also" },
  ]) expect(() => check(image, { ...cut, ...patch })).toThrow();
  for (const operation of [transform, ungroup]) {
    expect(() => check(cut, { ...operation, id: "middle" })).toThrow();
    expect(() => check(cut, ungroup, operation)).toThrow();
    expect(() => check(cut, { tool: "updateLayer", id: "top", patch: { locked: true } }, operation)).toThrow("verrous");
  }
  expect(() => check(cut, { ...transform, scale: 0 })).toThrow();
  expect(() => check(cut, { ...transform, scale: 90 })).toThrow();
});

test("le directeur peut déplacer une coupe libre sans perdre l’arrêt ni réinterpréter un choix explicite", () => {
  const command = { ...cut, columns: undefined, cuts: [vertical, { ...horizontal, perpendicularTo: 1, toStop: 1 }],
    newIds: ["top", "bottom"] };
  const proposal = plan(layout, image, command);
  const reply = { message: "Éviter le visage", changes: [
    { id: "top", cut: { index: 1, from: { x: .43, y: 0 }, to: { x: .43, y: 1 } } },
  ] };
  const revised = refine(proposal, context, reply).plan;
  expect(resolveCuts(bounds, revised.commands[2])[1].to.x).toBeCloseTo(.43);
  expect(proposal.commands[2].cuts[0].from.x).toBe(.5);
  for (const instruction of ["Deux cases de même largeur", "Coupe à 45 degrés", "Au milieu, une séparation verticale"])
    expect(refine(proposal, context, reply, instruction).plan).toBeUndefined();
  expect(refine(plan(layout, image, { ...command, fixed: true }), context, reply).plan).toBeUndefined();
});
