import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect, useState } from "react";
import { readFontPreferences, rememberFont, toggleFavoriteFont } from "@/lib/comic/font-preferences";
import { comicFonts, textFont } from "@/lib/comic/fonts";
import { newPage, newText } from "@/lib/comic/model";
import { CanvasArtwork } from "./canvas-artwork";
import { TextAppearance } from "./text-appearance";
import { useStudioTextDraft } from "./use-studio-text-draft";

let previous, layoutEffect;

beforeEach(() => {
  const { window } = new JSDOM("<!doctype html>", { pretendToBeVisual: true, url: "https://trame.test" });
  window.HTMLElement.prototype.attachEvent = () => {};
  window.HTMLElement.prototype.detachEvent = () => {};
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
  const item = name => ui.getByRole("button", { name });
  async function open() {
    fireEvent.click(item("Police"));
    return ui.findByRole("dialog", { name: "Choisir une police" });
  }
  return { change, check, item, open, ui, layer };
}

function search(ui, value) {
  const input = ui.getByRole("searchbox");
  input.focus();
  fireEvent.input(input, { target: { value } });
  fireEvent.keyUp(input, { key: value.at(-1) });
  return input;
}

function choices(menu) {
  return Array.from(menu.querySelectorAll("button[data-value]"), button => button.dataset.value);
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
  const menu = await open();
  expect(choices(menu)).toHaveLength(50);
  expect(choices(menu).sort()).toEqual(Object.keys(comicFonts).sort());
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
  search(ui, "playfair");
  expect(disconnect).toHaveBeenCalled();
  const result = ui.getByText("Playfair Display");
  expect(observed.has(result)).toBe(true);
  expect(result.style.fontFamily).toBe("");
  notify([{ target: result, isIntersecting: true, intersectionRatio: 1 }]);
  expect(result.style.fontFamily).toContain("Playfair Display");
  fireEvent.click(result);
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  expect(disconnect).toHaveBeenCalled();
  expect(change).toHaveBeenCalledWith({ font: "playfair-display" });
  check("playfair-display");
});

test("la recherche accepte un nom, une famille ou une catégorie sans accent et Entrée valide le résultat", async () => {
  const { open, ui, item, change, check } = studio("text");
  const menu = await open();
  search(ui, "LEGENDES");
  expect(choices(menu)).toEqual(["cinzel", "medievalsharp", "uncial-antiqua", "pirata-one", "almendra"]);
  search(ui, "barlow");
  expect(choices(menu)).toEqual(["display"]);
  search(ui, "introuvable");
  expect(choices(menu)).toEqual([]);
  expect(ui.getByRole("status").textContent).toContain("Aucune police");
  fireEvent.click(item("Effacer la recherche"));
  expect(choices(menu)).toHaveLength(50);
  expect(change).not.toHaveBeenCalled();
  const input = search(ui, "BD relief");
  expect(choices(menu)).toEqual(["comic-relief"]);
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  expect(change).toHaveBeenCalledTimes(1);
  check("comic-relief");
});

test("l’étoile ne change pas le calque et les choix se retrouvent dans les autres sélecteurs", async () => {
  const bubble = studio("bubble");
  const menu = await bubble.open();
  fireEvent.pointerOver(bubble.item("Bangers"));
  fireEvent.pointerOut(bubble.item("Bangers"));
  search(bubble.ui, "kalam");
  fireEvent.click(bubble.item("Ajouter Kalam aux favoris"));
  fireEvent.click(bubble.item("Récentes"));
  expect(choices(menu)).toEqual([]);
  fireEvent.click(bubble.item("Favoris"));
  expect(choices(menu)).toEqual(["kalam"]);
  bubble.check(bubble.layer.font);
  expect(bubble.change).not.toHaveBeenCalled();
  fireEvent.click(bubble.item("Kalam"));
  await waitFor(() => expect(bubble.ui.queryByRole("dialog")).toBeNull());
  bubble.ui.unmount();

  const text = studio("text");
  const picker = await text.open();
  fireEvent.click(text.item("Favoris"));
  expect(choices(picker)).toEqual(["kalam"]);
  fireEvent.click(text.item("Retirer Kalam des favoris"));
  expect(choices(picker)).toEqual([]);
  fireEvent.click(text.item("Récentes"));
  expect(choices(picker)).toEqual(["kalam"]);
  expect(text.change).not.toHaveBeenCalled();
  expect(readFontPreferences()).toEqual({ favorites: [], recent: ["kalam"] });
});

test("les huit derniers choix distincts et les favoris sont propres à chaque compte et au mode invité", () => {
  const ids = Object.keys(comicFonts).slice(0, 10);
  for (const id of ids) rememberFont(id, "lea");
  rememberFont(ids[4], "lea");
  toggleFavoriteFont("kalam", "lea");
  expect(readFontPreferences("lea")).toEqual({
    favorites: ["kalam"],
    recent: [ids[4], ...ids.slice(2).reverse().filter(id => id !== ids[4])],
  });
  expect(readFontPreferences("hugo")).toEqual({ favorites: [], recent: [] });
  expect(readFontPreferences()).toEqual({ favorites: [], recent: [] });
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
    await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
    check(layer.font);
    expect(change).not.toHaveBeenCalled();

    await open();
    fireEvent.pointerOver(item("Kalam"));
    fireEvent.click(item("Kalam"));
    await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
    check("kalam");
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith({ font: "kalam" });
  });
}

test("les flèches prévisualisent aussi la police et Échap annule sans modifier le texte", async () => {
  const { change, check, open, ui, layer } = studio("text");
  await open();
  await waitFor(() => expect(document.activeElement).toBe(ui.getByRole("searchbox", { name: "Rechercher une police" })));
  check(layer.font);
  fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
  await waitFor(() => check("display"));
  fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
  await waitFor(() => check("body"));
  fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
  await waitFor(() => check("caption"));
  fireEvent.keyDown(document.activeElement, { key: "Escape" });
  await waitFor(() => expect(ui.queryByRole("dialog")).toBeNull());
  check(layer.font);
  expect(change).not.toHaveBeenCalled();
});
