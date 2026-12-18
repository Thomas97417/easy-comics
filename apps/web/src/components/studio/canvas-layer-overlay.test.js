import { expect, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, fireEvent, render, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect, useRef, useState } from "react";
import { useComicLayers } from "@/hooks/use-comic-layers";
import { newEffect, tones } from "@/lib/comic/graphics/styles";
import { fillFrame, newPage, newPanel } from "@/lib/comic/model";
import { insertInPanel } from "@/lib/comic/panels/contents";
import { smartGuideTargets } from "@/lib/comic/smart-guides";
import { CanvasLayerOverlay } from "./canvas-layer-overlay";
import { CreationContext } from "./creation/creation-dialog";
import { useCanvasGesture } from "./use-canvas-gesture";

test("le sélecteur permet de saisir un calque recouvert puis de revenir à la case", async () => {
  const dom = new JSDOM("<!doctype html>", { pretendToBeVisual: true });
  const { window } = dom;
  const globals = {
    window, document: window.document, Node: window.Node, Element: window.Element, HTMLElement: window.HTMLElement,
    getComputedStyle: window.getComputedStyle.bind(window), MutationObserver: window.MutationObserver,
    requestAnimationFrame: window.requestAnimationFrame.bind(window), cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  };
  const prior = Object.fromEntries(Object.keys(globals).map(key => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  window.HTMLCanvasElement.prototype.getContext = () => null;
  Object.defineProperties(window.HTMLElement.prototype, {
    clientWidth: { value: 800 }, clientHeight: { value: 600 },
  });
  dom.window.HTMLElement.prototype.setPointerCapture = () => {};
  const initial = newPage("Cases");
  const frame = newPanel(initial, { x: 20, y: 30, width: 200, height: 100 });
  const image = { ...fillFrame(newPanel(initial, frame), new Blob()), name: "Décor" };
  const effect = newEffect(initial, tones[0], frame);
  initial.layers = insertInPanel([frame], frame.id, [image, effect], "case");
  const protectedIds = new Set();
  const actions = [];
  let editor;
  function Board() {
    const [page, change] = useState(initial);
    const ref = useRef(null);
    editor = { ...useComicLayers(page, change, protectedIds), protectedLayerIds: protectedIds, page };
    const gesture = useCanvasGesture(ref, {
      targets: smartGuideTargets(page, editor.selectedLayers), scale: 1, selection: editor.selectedLayers,
      keepAspect: false, adjustingImage: false, onCommit: editor.updateLayers,
    });
    return createElement(CreationContext, { value: (tool) => actions.push(tool) },
      createElement("div", { ref, onPointerMove: gesture.move, onPointerUp: (event) => gesture.finish(event, true) },
        createElement(CanvasLayerOverlay, {
          editor, viewport: ref, onDim() {}, onProperties() {}, dragging: !!gesture.draft,
          entries: page.layers, layers: editor.layers, protectedLayerIds: protectedIds,
          selection: editor.selectedLayers, selected: editor.selectedLayers, primaryId: editor.layer?.id,
          scale: 1, startGesture: gesture.start, onSelect: editor.selectEntry,
          onEditImage: (id) => actions.push(id), onImport: () => actions.push("import"),
        })));
  }

  const layout = spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  const ui = render(createElement(Board));
  const target = (layer) => ui.container.querySelector(`[data-layer-id="${layer.id}"]`);
  function drag(layer, x, dx) {
    const node = target(layer);
    for (const [type, clientX] of [["pointerdown", x], ["pointermove", x + dx], ["pointerup", x + dx]]) {
      const event = new dom.window.MouseEvent(type, { bubbles: true, clientX, clientY: 80 });
      fireEvent(node, Object.assign(event, { pointerId: 1, isPrimary: true }));
    }
  }

  function tap(layer, { altKey = false, pointerType = "touch", x = 110 } = {}) {
    const node = target(layer);
    for (const type of ["pointerdown", "pointerup"]) {
      const event = new dom.window.MouseEvent(type, { bubbles: true, clientX: x, clientY: 80, altKey });
      fireEvent(node, Object.assign(event, { pointerId: 2, isPrimary: true, pointerType }));
    }
  }

  try {
    drag(effect, 110, 3);
    expect(editor.layer.id).toBe(frame.id);
    expect(editor.layers.map((item) => item.x)).toEqual([23, 23, 23]);
    drag(effect, 110, 27);
    expect(editor.layers.map((item) => item.x)).toEqual([50, 50, 50]);
    const at = { clientX: 110, clientY: 80 };
    await act(async () => fireEvent.doubleClick(target(effect), at));
    const choices = within(await ui.findByRole("dialog", { name: "Sélectionner un élément" }));
    expect(choices.getAllByRole("button", { pressed: false }).map(b => b.textContent)).toEqual(["PointsEffet graphique", "DécorImage"]);
    expect(editor.layer.id).toBe(frame.id);
    expect(actions).toEqual([]);
    fireEvent.click(choices.getByRole("button", { name: /Points/ }));
    expect(editor.layer.id).toBe(effect.id);
    expect(ui.container.querySelector(".studio-child-selection")).toBeTruthy();
    fireEvent.click(ui.getByRole("button", { name: "Modifier" }));
    expect(actions).toEqual(["editEffect"]);
    drag(effect, 110, -15);
    expect(editor.layers.map((item) => item.x)).toEqual([50, 50, 35]);
    drag(effect, 53, 20);
    expect(editor.layer.id).toBe(frame.id);
    expect(editor.layers.map((item) => item.x)).toEqual([70, 70, 55]);
    await act(async () => fireEvent.click(ui.getByRole("button", { name: "2 calques" })));
    const list = within(await ui.findByRole("dialog", { name: "Calques de la case" }));
    fireEvent.click(list.getByRole("button", { name: "Verrouiller · Points" }));
    expect(list.getByRole("button", { name: "Masquer · Points" }).disabled).toBe(true);
    fireEvent.click(list.getByRole("button", { name: "Déverrouiller · Points" }));
    fireEvent.click(list.getByRole("button", { name: "Descendre · Points" }));
    expect(editor.layers.map((item) => item.id)).toEqual([frame.id, effect.id, image.id]);
    fireEvent.click(list.getByRole("button", { name: "Monter · Points" }));
    fireEvent.click(list.getByRole("button", { name: "Masquer · Points" }));
    expect(editor.layers[2].hidden).toBe(true);
    fireEvent.click(list.getByRole("button", { name: "Afficher · Points" }));
    fireEvent.click(list.getByRole("button", { name: /Décor Image/ }));
    expect(editor.layer.id).toBe(image.id);
    fireEvent.click(ui.getByRole("button", { name: "Modifier" }));
    expect(actions).toEqual(["editEffect", image.id]);
    expect([...ui.container.querySelectorAll("[data-layer-id]")].at(-1)).toBe(target(image));
    drag(image, 110, 12);
    expect(editor.layers.map((item) => item.x)).toEqual([70, 82, 55]);
    tap(image, { altKey: true, pointerType: "mouse" });
    expect(editor.layer.id).toBe(effect.id);
    tap(effect, { altKey: true, pointerType: "mouse" });
    expect(editor.layer.id).toBe(image.id);
    fireEvent.click(ui.getByRole("button", { name: "Case" }));
    expect(editor.layer.id).toBe(frame.id);
    tap(effect);
    tap(effect);
    const touchMenu = within(await ui.findByRole("dialog", { name: "Sélectionner un élément" }));
    fireEvent.click(touchMenu.getByRole("button", { name: "Case entière" }));
    expect(editor.layer.id).toBe(frame.id);
    // At the left edge only the effect covers the frame.
    tap(effect, { x: 78 });
    tap(effect, { x: 78 });
    expect(ui.queryByRole("dialog")).toBeNull();
    expect(editor.layer.id).toBe(effect.id);
    expect(actions).toEqual(["editEffect", image.id]);
  } finally {
    await act(async () => ui.unmount());
    layout.mockRestore();
    dom.window.close();
    Object.assign(globalThis, prior);
  }
});
