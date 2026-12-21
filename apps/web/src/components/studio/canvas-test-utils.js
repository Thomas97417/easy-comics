import { spyOn } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, fireEvent, render } from "@testing-library/react/pure";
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

export function mountBoard(scale = 1) {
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
  dom.window.Element.prototype.setPointerCapture = () => {};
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
      targets: smartGuideTargets(page, editor.canvasLayers), scale, selection: editor.canvasLayers,
      keepAspect: false, adjustingImage: false, onCommit: editor.updateLayers,
    });
    return createElement(CreationContext, { value: (tool) => actions.push(tool) },
      createElement("div", { ref, onPointerMove: gesture.move, onPointerUp: (event) => gesture.finish(event, true) },
        createElement(CanvasLayerOverlay, {
          editor, viewport: ref, onDim() {}, onProperties() {}, dragging: !!gesture.draft,
          entries: page.layers, layers: editor.layers, protectedLayerIds: protectedIds,
          selection: editor.canvasLayers, selected: editor.canvasLayers, primaryId: editor.group?.panel ? editor.frame?.id : editor.layer?.id,
          scale, startGesture: gesture.start, onSelect: (id, toggle) => editor.selectEntry(id, toggle, "canvas"),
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

  function tap(layer, { altKey = false, shiftKey = false, pointerType = "touch", x = 110 } = {}) {
    const node = target(layer);
    for (const type of ["pointerdown", "pointerup"]) {
      const event = new dom.window.MouseEvent(type, { bubbles: true, clientX: x, clientY: 80, altKey, shiftKey });
      fireEvent(node, Object.assign(event, { pointerId: 2, isPrimary: true, pointerType }));
    }
  }

  async function close() {
    await act(async () => ui.unmount());
    layout.mockRestore();
    dom.window.close();
    Object.assign(globalThis, prior);
  }
  return { ui, frame, image, effect, drag, tap, target, actions, getEditor: () => editor, close };
}
