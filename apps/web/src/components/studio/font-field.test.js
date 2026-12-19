import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect, useState } from "react";
import { comicFonts, textFont } from "@/lib/comic/fonts";
import { newPage, newText } from "@/lib/comic/model";
import { CanvasArtwork } from "./canvas-artwork";
import { TextAppearance } from "./text-appearance";
import { useStudioTextDraft } from "./use-studio-text-draft";

let previous, layoutEffect;

beforeEach(() => {
  const { window } = new JSDOM("<!doctype html>", { pretendToBeVisual: true });
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: undefined,
    Path2D: class { roundRect() {} moveTo() {} lineTo() {} closePath() {} },
  };
  previous = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  layoutEffect = spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  document.fonts = { check: () => true };
  window.HTMLCanvasElement.prototype.getContext = function () {
    return this.context ??= {
      setTransform() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
      clearRect() {}, fillRect() {}, clip() {}, fill() {}, stroke() {},
      measureText: () => ({
        width: 10, actualBoundingBoxLeft: 0, actualBoundingBoxRight: 10,
        actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2,
      }),
      fillText(text) { this.drawn = { text, font: this.font }; },
    };
  };
});

afterEach(async () => {
  await act(async () => cleanup());
  layoutEffect.mockRestore();
  window.close();
  Object.assign(globalThis, previous);
});

function studio(kind) {
  const original = newPage("Test");
  const layer = { ...newText(original, kind), text: "THIS IS IT…" };
  const change = mock();
  function Board() {
    const [current, setLayer] = useState(layer);
    const page = { ...original, layers: [current] };
    const { field } = useStudioTextDraft({ layer: current, page, draftKey: "test" }, page, true);
    return createElement("div", {},
      createElement(TextAppearance, {
        layer: current, draft: field,
        onChange(patch) { change(patch); setLayer({ ...current, ...patch }); },
      }),
      createElement(CanvasArtwork, { page, layers: page.layers, draftLayers: page.layers, textDraft: field }),
    );
  }
  const ui = render(createElement(Board));
  const canvas = ui.getByRole("img").getContext("2d");
  const check = (font) => expect(canvas.drawn).toEqual({ text: layer.text, font: textFont(font, layer.fontSize) });
  const item = name => ui.getByRole("menuitem", { name });
  async function open() {
    fireEvent.mouseDown(ui.getByRole("button", { name: "Police" }), { button: 0 });
    return ui.findByRole("menu");
  }
  return { change, check, item, open, ui, layer };
}

test("les 50 choix restent accessibles et seuls les aperçus visibles demandent leur police", async () => {
  const observed = new Set();
  const disconnect = mock();
  let notify;
  globalThis.IntersectionObserver = class {
    constructor(callback) { notify = callback; }
    observe(target) { observed.add(target); }
    unobserve(target) { observed.delete(target); }
    disconnect = disconnect;
  };
  const { open, ui, change, check } = studio("bubble");
  await open();
  const items = ui.getAllByRole("menuitem");
  expect(items).toHaveLength(50);
  expect(items.map(item => item.dataset.value).sort()).toEqual(Object.keys(comicFonts).sort());
  expect(observed.size).toBe(50);
  expect([...observed].every(label => !label.style.fontFamily)).toBe(true);
  const first = ui.getByText("Comic Relief");
  const last = ui.getByText("Playfair Display");
  notify([
    { target: first, isIntersecting: true, intersectionRatio: 0.4 },
    { target: last, isIntersecting: false, intersectionRatio: 0 },
  ]);
  expect(first.style.fontFamily).toContain("Comic Relief");
  expect(observed.has(first)).toBe(false);
  expect(last.style.fontFamily).toBe("");
  expect(change).not.toHaveBeenCalled();
  notify([{ target: last, isIntersecting: true, intersectionRatio: 1 }]);
  expect(last.style.fontFamily).toContain("Playfair Display");
  fireEvent.click(last);
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  expect(disconnect).toHaveBeenCalled();
  expect(change).toHaveBeenCalledWith({ font: "playfair-display" });
  check("playfair-display");
});

for (const kind of ["text", "bubble"]) {
  test(`la police survolée est temporaire sur le canevas (${kind}), le clic valide une fois`, async () => {
    const { change, check, item, open, ui, layer } = studio(kind);
    const menu = await open();
    fireEvent.pointerOver(item("Bangers"));
    check("bangers");
    fireEvent.pointerOut(item("Bangers"), { relatedTarget: item("Patrick Hand") });
    fireEvent.pointerOver(item("Patrick Hand"));
    check("patrick-hand");
    fireEvent.pointerOut(item("Patrick Hand"));
    check(layer.font);
    fireEvent.pointerOver(item("Anton"));
    check("anton");
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
    check(layer.font);
    expect(change).not.toHaveBeenCalled();

    await open();
    fireEvent.pointerOver(item("Kalam"));
    fireEvent.click(item("Kalam"));
    await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
    check("kalam");
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith({ font: "kalam" });
  });
}

test("les flèches prévisualisent aussi la police et Échap annule sans modifier le texte", async () => {
  const { change, check, open, ui, layer } = studio("text");
  const menu = await open();
  await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true));
  check(layer.font);
  fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
  await waitFor(() => check("body"));
  fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
  await waitFor(() => check("caption"));
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  await waitFor(() => expect(ui.queryByRole("menu")).toBeNull());
  check(layer.font);
  expect(change).not.toHaveBeenCalled();
});
