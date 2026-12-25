import { expect, test } from "bun:test";
import { entriesToCopy, pasteLayerEntries } from "./layer-clipboard";
import { indexLayers } from "./layer-index";
import { layerLocations, panelFrame } from "./layer-stack";
import { fillFrame, newPage, newPanel, newText } from "./model";
import { decodeComicFile, encodeComicFile } from "./project-file";
import { protectedLayers } from "./protected-edits";

const page = newPage("Scène");
const frame = { ...newPanel(page, { x: 100, y: 200, width: 800, height: 600 }),
  polygon: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.9, y: 1 }, { x: 0, y: 1 }] };
const image = {
  ...fillFrame(newPanel(page, { x: -300, y: -50, width: 1500, height: 1200 }), new Blob(["dessin"])),
  imagePlacement: { x: -50, y: 0, width: 1700, height: 1200 }, locked: true,
};
const line = { ...newText(page, "bubble"), overflow: true, fontSize: 24, secondFontSize: 18 };
const panel = { kind: "group", panel: true, name: "Scène", id: "panel", locked: false, layers: [frame, image, line] };
const title = { ...newText(page, "text"), hidden: true };
const group = { kind: "group", name: "Prologue", id: "group", locked: false, layers: [panel, title] };
page.layers = [group];
const index = indexLayers(page.layers);
const clipboard = { width: page.width, height: page.height, entries: [group] };

test("la copie d’un cadre conserve la case sans dupliquer ses enfants ni inclure de cible protégée", () => {
  const copy = (...selection) => entriesToCopy(index, selection, new Set());
  expect(copy(frame)).toEqual([panel]);
  expect(copy(line)).toEqual([line]);
  expect(copy(title, line, frame)).toEqual([panel, title]);
  expect(copy(group, frame, line)).toEqual([group]);
  expect(copy()).toEqual([]);
  const protectedIds = protectedLayers(page, new Set([image.id]));
  expect(entriesToCopy(index, [frame], protectedIds)).toEqual([]);
  expect(entriesToCopy(index, [group], protectedIds)).toEqual([]);
  expect(entriesToCopy(index, [line], protectedIds)).toEqual([line]);
});

test("chaque collage recrée toute la hiérarchie et partage le fichier image dans l’archive", async () => {
  const [first] = pasteLayerEntries(clipboard, page, 0);
  const [second] = pasteLayerEntries(clipboard, page, 20);
  const entries = layerLocations([group, first, second]).map(({ entry }) => entry);
  expect(new Set(entries.map(({ id }) => id)).size).toBe(entries.length);
  expect(first.layers[0].panel).toBe(true);
  expect(panelFrame(first.layers[0]).polygon).toEqual(frame.polygon);
  expect(first.layers[0].layers[1]).toMatchObject({ locked: true, imagePlacement: image.imagePlacement });
  expect(first.layers[0].layers[2]).toMatchObject({ overflow: true, text: line.text });
  expect(first.layers[1].hidden).toBe(true);
  expect(second.layers[0].layers[1].x).toBe(image.x + 20);
  expect(second.layers[0].layers[1].source).toBe(image.source);
  expect(second.layers[0].layers[2].y).toBe(line.y + 20);
  const comic = await decodeComicFile(encodeComicFile({ title: "Test", pages: [{ ...page, layers: [first, second] }] }));
  const [a, b] = comic.pages[0].layers;
  expect(a.layers[0].layers[1].source).toBe(b.layers[0].layers[1].source);
  expect(await a.layers[0].layers[1].source.text()).toBe("dessin");
});

test("une petite page reçoit la case entière, indépendamment de la taille de l’image masquée", () => {
  const [copy] = pasteLayerEntries({ ...clipboard, entries: [panel] }, { width: 400, height: 300 }, 0);
  const [mask, art, speech] = copy.layers;
  expect(mask).toMatchObject({ x: 0, y: 0, width: 400, height: 300, polygon: frame.polygon });
  expect(art).toMatchObject({ x: -200, y: -125, imagePlacement: { x: -25, width: 850 } });
  expect(speech).toMatchObject({ fontSize: 12, secondFontSize: 9, x: (line.x - frame.x) / 2 });
  expect(image.imagePlacement.width).toBe(1700);
});
