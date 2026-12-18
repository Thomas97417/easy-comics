import { expect, test } from "bun:test";
import { inspectComicFile } from "@my-better-t-app/backend/comic-file";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { readProject } from "../agent/project";
import { motion, newEffect, newSound, sounds } from "../graphics/styles";
import { layerLocations, panelFrame } from "../layer-stack";
import { dropLayerEntry, moveLayerEntry } from "../layer-move";
import { fillFrame, newPage, newPanel } from "../model";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { coverPage, newSequence, extendSequence, spaceBefore } from "../webtoon";
import { insertInPanel, splitPanel } from "./contents";
import { cropFrame, cutPolygons, cuts, framePoint, rectangle, shapes, validPolygon } from "./geometry";
import { panelHit, panelMasks, visibleTargets } from "./picking";
import { panelEdits } from "./transform";

const page = newPage("Planche");
const panel = newPanel(page, { x: 20, y: 30, width: 400, height: 300 });
const speed = newEffect(page, motion[0], panel);
const sound = newSound(page, sounds[0], panel);
const group = insertInPanel([panel], panel.id, [speed, sound], "case");

test("les bords suivent le polygone tourné à chaque zoom, même pour un calque qui déborde", () => {
  const frame = { ...panel, rotation: 35, flipX: true, polygon: shapes[3].points };
  const over = { ...sound, overflow: true };
  const entries = insertInPanel([frame], frame.id, [speed, over], "case");
  const layers = [frame, speed, over, newPanel(page)];
  for (const zoom of [0.25, 1, 2]) {
    const masks = panelMasks(entries, layers, zoom);
    const { parent, clips } = masks.get(over.id);
    expect(clips).toHaveLength(0);
    expect(masks.get(speed.id).clips).toHaveLength(1);
    expect(visibleTargets(layers, masks, speed)).toEqual([frame, over, speed, layers[3]]);
    const hit = (x, y) => {
      const p = framePoint(frame, { x, y });
      return panelHit(parent.points, { x: p.x * zoom, y: p.y * zoom }, 6);
    };
    expect(hit(0.25, 0.5)).toBe("edge");
    expect(hit(0.5, 0.6)).toBe("inside");
    expect(hit(0.05, 0.1)).toBe("outside");
  }
});

test("les quatre coupes laissent la gouttière demandée, sans modifier la case source", () => {
  for (const cut of cuts) {
    const parts = cutPolygons(panel, { ...cut, gap: 20 });
    expect(parts).toHaveLength(2);
    const dx = (cut.to.x - cut.from.x) * panel.width;
    const dy = (cut.to.y - cut.from.y) * panel.height;
    parts.forEach((points, i) => {
      const distances = points.map(
        (p) =>
          ((i ? -1 : 1) * (dx * (p.y - cut.from.y) * panel.height - dy * (p.x - cut.from.x) * panel.width)) /
          Math.hypot(dx, dy),
      );
      expect(Math.min(...distances)).toBeCloseTo(10);
    });
  }
  expect(panel.polygon).toBeUndefined();
  expect(cutPolygons(panel, { ...cuts[0], gap: 400 })).toEqual([]);
  expect(cutPolygons(panel, { from: rectangle[1], to: rectangle[1], gap: 0 })).toEqual([]);
});

test("une silhouette personnalisée reste découpable, les intersections sont refusées", () => {
  for (const { points } of shapes) {
    expect(validPolygon(points)).toBe(true);
    expect(cutPolygons({ ...panel, polygon: points }, { ...cuts[0], gap: 8 })).toHaveLength(2);
  }
  const [a, b, c, d] = rectangle;
  expect(validPolygon([a, c, b, d])).toBe(false);
  expect(validPolygon([a, b, b, c, d])).toBe(false);
});

test("une image recadrée, tournée et retournée reste raccord après la coupe", () => {
  const frame = { ...fillFrame(panel, new Blob()), rotation: 25, flipX: true, flipY: true };
  const placement = { x: -22, y: -70, width: 600, height: 550 };
  for (const points of cutPolygons(frame, { ...cuts[2], gap: 10 })) {
    const piece = cropFrame(frame, points, placement);
    const before = framePoint(frame, { x: placement.x / frame.width, y: placement.y / frame.height });
    const after = framePoint(piece, {
      x: piece.imagePlacement.x / piece.width,
      y: piece.imagePlacement.y / piece.height,
    });
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(piece.imagePlacement.width).toBe(placement.width);
  }
});

test("les deux cases restent indépendantes, les calques qui débordent ne sont pas dupliqués", () => {
  const entries = insertInPanel([panel], panel.id, [speed, { ...sound, overflow: true }], "case");
  const parts = cutPolygons(panel, { ...cuts[0], gap: 10 });
  const result = splitPanel(entries, panel.id, parts);
  const items = layerLocations(result).map(({ entry }) => entry);
  expect(result).toHaveLength(2);
  expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
  expect(items.filter((item) => item.overflow)).toHaveLength(1);
  expect(items.filter((item) => item.effect)).toHaveLength(2);
  for (const piece of result) expect(panelFrame(piece).width).toBeCloseTo(195, 8);
  const locked = [{ ...entries[0], locked: true }];
  expect(splitPanel(locked, panel.id, parts)).toBe(locked);
});

test("le masque reste au fond et les calques peuvent rejoindre ou quitter le groupe", () => {
  expect(moveLayerEntry(group, speed.id, -1)).toBe(group);
  expect(dropLayerEntry(group, panel.id, { parentId: null })).toBe(group);
  const detached = dropLayerEntry(group, sound.id, { parentId: null });
  expect(detached[1]).toBe(sound);
  expect(dropLayerEntry(detached, sound.id, { parentId: "case" })).toEqual(group);
});

test("le déplacement et le redimensionnement de la case entraînent son contenu une seule fois", () => {
  const edits = panelEdits(group, [{ id: panel.id, patch: { x: 40, width: 800, height: 600 } }]);
  expect(edits[1].patch).toMatchObject({ x: 40, y: 30, width: 800, height: 600 });
  expect(edits[2].patch.fontSize).toBeCloseTo(sound.fontSize * 2);
  const all = [panel, speed, sound].map((layer) => ({ id: layer.id, patch: { x: layer.x + 10 } }));
  expect(panelEdits(group, all)).toEqual(all);
});

test("en webtoon le masque contient les débordements et la case se décale en bloc", () => {
  const below = { ...speed, y: 1700, height: 900 };
  const page = { ...newSequence(0), layers: insertInPanel([panel], panel.id, [below], "case") };
  expect(extendSequence(page)).toBe(page);
  const shifted = spaceBefore(page, panel.y, 100);
  expect(shifted.layers[0].layers.map((item) => item.y)).toEqual([panel.y + 100, below.y + 100]);
  expect(spaceBefore(page, panel.y + 1, 100)).toBe(page);
  expect(
    extendSequence({ ...page, layers: insertInPanel([panel], panel.id, [{ ...below, overflow: true }], "case") })
      .height,
  ).toBe(2600);
});

test("archive, couverture webtoon et contexte IA préservent les contenus et l’original partagé", async () => {
  const image = fillFrame({ ...panel, polygon: shapes[1].points }, new Blob(["source"]));
  const entries = insertInPanel([image], image.id, [speed, sound], "case");
  const sequence = {
    ...newSequence(0),
    layers: splitPanel(entries, image.id, cutPolygons(image, { ...cuts[0], gap: 12 }), {
      x: 0,
      y: 0,
      width: image.width,
      height: image.height,
    }),
  };
  const file = encodeComicFile({ title: "Test", pages: [sequence], webtoon: true });
  const { manifest } = await inspectComicFile(file);
  expect(manifest.assets).toHaveLength(1);
  const decoded = await decodeComicFile(file);
  const cover = coverPage(decoded);
  expect(cover.layers[0].panel).toBe(true);
  expect(cover.layers[0].layers[1].effect).toEqual(speed.effect);
  expect(cover.layers[0].layers[2].sound).toEqual(sound.sound);
  const context = contextSchema.parse(readProject(decoded, decoded.pages[0], new Set([speed.id])));
  expect(context.layers.find((layer) => layer.id === speed.id)).toMatchObject({
    locked: false, kind: "effect", effect: speed.effect,
  });
  expect(context.layers.find((layer) => layer.id === sound.id).sound).toEqual(sound.sound);
});
