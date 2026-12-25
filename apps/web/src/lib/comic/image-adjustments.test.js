import { expect, spyOn, test } from "bun:test";
import { imageFilter, normalizeAdjustments } from "./image-adjustments";
import { adjustPixels } from "./image-pixels";
import * as images from "./images";
import { pasteLayerEntries } from "./layer-clipboard";
import { fillFrame, newPage, newPanel } from "./model";
import { paintPage } from "./paint";
import { decodeComicFile, encodeComicFile } from "./project-file";

test("les valeurs neutres sont omises et les deux niveaux ne se croisent jamais", () => {
  expect(normalizeAdjustments({ black: 0, white: 255, grayscale: false, blur: 0 })).toBeUndefined();
  expect(imageFilter()).toBe("none");
  expect(normalizeAdjustments({
    brightness: -180, hue: 300, saturation: 24.7, blur: NaN, contrast: Infinity, black: 110, white: 60,
  })).toEqual({ brightness: -100, hue: 180, saturation: 25, black: 110, white: 111 });
  expect(imageFilter({ black: 255, white: 0 })).not.toContain("Infinity");
});

test("le rendu de repli respecte les niveaux, la luminosité, la saturation et le canal alpha", () => {
  const values = new Uint8ClampedArray([10, 110, 210, 105, 0, 0, 255, 0]);
  adjustPixels(values, { black: 10, white: 210, brightness: -50 });
  expect([...values]).toEqual([0, 64, 128, 105, 0, 0, 128, 0]);
  adjustPixels(values, { saturation: -100 });
  expect(values[0]).toBe(values[1]);
  expect(values[1]).toBe(values[2]);
  const red = new Uint8ClampedArray([255, 0, 0, 200]);
  adjustPixels(red, { hue: 180 });
  expect([...red]).toEqual([0, 109, 109, 200]);
  adjustPixels(red, { grayscale: true });
  expect([...red]).toEqual([86, 86, 86, 200]);
});

test("l’aperçu réduit adapte le flou, sans filtrer les bordures ni le calque suivant", () => {
  const page = newPage("Port");
  const source = new Blob(["source"]);
  const layer = fillFrame(newPanel(page), source);
  page.layers = [
    { ...layer, adjustments: { brightness: 12, saturation: -20, hue: 15, blur: 8, grayscale: true } },
    fillFrame(newPanel(page), source),
  ];
  const calls = [], stack = [];
  const ctx = {
    filter: "none", setTransform() {}, clearRect() {}, fillRect() {}, translate() {}, scale() {}, rotate() {},
    getTransform: () => ({ a: 0, b: -0.5 }),
    save() { stack.push(this.filter); },
    restore() { this.filter = stack.pop(); },
    fill() {}, clip() {},
    drawImage() { calls.push(["image", this.filter]); },
    stroke() { calls.push(["border", this.filter]); },
  };
  const path = globalThis.Path2D;
  const decoded = spyOn(images, "decodedImage").mockReturnValue({ naturalWidth: 400, naturalHeight: 300 });
  try {
    globalThis.Path2D = class { roundRect() {} };
    paintPage({ getContext: () => ctx, width: page.width / 2, height: page.height / 2 }, page);
    expect(calls).toEqual([
      ["image", "brightness(112%) saturate(80%) hue-rotate(15deg) grayscale(100%) blur(4px)"],
      ["border", "none"], ["image", "none"], ["border", "none"],
    ]);
  } finally {
    globalThis.Path2D = path;
    decoded.mockRestore();
  }
});

test("un collage et une réouverture conservent les réglages et le fichier original", async () => {
  const page = newPage("Ville");
  const source = new Blob(["dessin"], { type: "image/png" });
  const adjustments = { contrast: 15, black: 10, white: 199, saturation: -40, blur: 2 };
  const layer = { ...fillFrame(newPanel(page), source), adjustments };
  const [copy] = pasteLayerEntries({ ...page, entries: [layer] }, page, 10);
  expect(copy.adjustments).toEqual(adjustments);
  const archive = encodeComicFile({ title: "L’orage", pages: [{ ...page, layers: [copy] }] });
  const [result] = (await decodeComicFile(archive)).pages[0].layers;
  expect(result.adjustments).toEqual(adjustments);
  expect(await result.source.text()).toBe("dessin");
});
