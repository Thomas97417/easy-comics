import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { act, cleanup, render, renderHook } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { newPage, newPanel, newText } from "@/lib/comic/model";
import { preparePage } from "@/lib/comic/paint";
import { CanvasArtwork } from "./canvas-artwork";
import { PageListButton } from "./page-list-button";
import { useDraftValue } from "@/hooks/use-draft-value";
import { useStudioTextDraft } from "./use-studio-text-draft";

let dom;
let previous;
let draws;

beforeEach(() => {
  dom = new JSDOM("<!doctype html>");
  draws = [];
  const globals = {
    window: dom.window,
    document: dom.window.document,
    IntersectionObserver: undefined,
    Path2D: class { roundRect() {} },
  };
  previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  dom.window.HTMLCanvasElement.prototype.getContext = function () {
    return this.context ??= {
      setTransform() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
      clearRect() {}, fillRect() {}, clip() {},
      fill() { draws.push(this.fillStyle); },
      drawImage: () => { if (this.isConnected) draws.push("snapshot"); },
      measureText: () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
      fillText(text) { draws.push(text); },
    };
  };
});

afterEach(() => {
  cleanup();
  dom.window.close();
  Object.assign(globalThis, previous);
});

test("un geste réutilise le fond et préserve les calques du dessus jusqu’à l’annulation", async () => {
  const page = newPage("Page 1");
  const panel = (fill) => ({ ...newPanel(page), border: 0, fill });
  const layers = [panel("red"), panel("blue"), panel("green")];
  page.layers = layers;
  const view = (draftLayers) => createElement(CanvasArtwork, { page, layers, draftLayers });
  const { rerender } = render(view(layers));
  await act(async () => {});
  expect(draws).toEqual(["red", "blue", "green"]);
  const move = (color) => [layers[0], { ...layers[1], fill: color }, layers[2]];
  draws.length = 0;
  rerender(view(move("orange")));
  rerender(view(move("yellow")));
  rerender(view(layers));
  expect(draws).toEqual([
    "red", "orange", "green",
    "snapshot", "yellow", "green",
    "red", "blue", "green",
  ]);
});

test("la fin du chargement d’une police ne repeint pas une ancienne page", async () => {
  const page = newPage("Page 1");
  page.layers = [newText(page, "text")];
  let resolve;
  const pending = new Promise((done) => { resolve = done; });
  document.fonts = { check: () => false, load: mock(() => pending) };
  const view = (page) => createElement(CanvasArtwork, { page, layers: page.layers, draftLayers: page.layers });
  const { rerender } = render(view(page));
  expect(draws).toEqual(["Ton texte"]);
  rerender(view(newPage("Page 2")));
  await act(async () => resolve([]));
  expect(draws).toEqual(["Ton texte"]);
  document.fonts.check = () => true;
  expect(preparePage(page, true)).toBeUndefined();
  expect(document.fonts.load).toHaveBeenCalledTimes(1);
  await preparePage(page);
  expect(document.fonts.load).toHaveBeenCalledTimes(2);
});

test("la miniature attend que la page approche de la zone visible", () => {
  let notify;
  globalThis.IntersectionObserver = class {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() {}
  };
  const { container } = render(createElement(PageListButton, { page: newPage("Page 1") }));
  act(() => notify([{ isIntersecting: false }]));
  expect(container.querySelector("canvas")).toBeNull();
  act(() => notify([{ isIntersecting: true }]));
  expect(container.querySelector("canvas").width).toBe(92);
});

test("la saisie reste locale, se valide une seule fois et ne suit pas une autre sélection", () => {
  const page = newPage("Page 1");
  const layer = newText(page, "text");
  const updateLayer = mock();
  const editor = { draftKey: "a", page, layer, updateLayer };
  const studio = renderHook((editor) => useStudioTextDraft(editor, page, true), { initialProps: editor });
  const { field } = studio.result.current;
  const preview = renderHook(() => useDraftValue(field));
  const initial = studio.result.current;
  act(() => field.onChange("Bonjour"));
  expect(preview.result.current).toBe("Bonjour");
  expect(studio.result.current).toBe(initial);
  expect(updateLayer).not.toHaveBeenCalled();
  act(() => {
    initial.commit();
    initial.commit();
  });
  expect(updateLayer).toHaveBeenCalledTimes(1);
  expect(updateLayer).toHaveBeenCalledWith(layer.id, { text: "Bonjour" });
  expect(preview.result.current).toBeNull();
  act(() => field.onChange("Autre texte"));
  studio.rerender({ ...editor, layer: newText(page, "bubble") });
  expect(studio.result.current.field.getSnapshot()).toBeNull();
});
