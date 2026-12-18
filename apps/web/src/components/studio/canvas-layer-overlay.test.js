import { expect, test } from "bun:test";
import { fireEvent, render } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useRef, useState } from "react";
import { useComicLayers } from "@/hooks/use-comic-layers";
import { newEffect, tones } from "@/lib/comic/graphics/styles";
import { fillFrame, newPage, newPanel } from "@/lib/comic/model";
import { insertInPanel } from "@/lib/comic/panels/contents";
import { smartGuideTargets } from "@/lib/comic/smart-guides";
import { CanvasLayerOverlay } from "./canvas-layer-overlay";
import { CreationContext } from "./creation/creation-dialog";
import { useCanvasGesture } from "./use-canvas-gesture";

test("le glisser déplace la case, le double-clic accède au contenu et le bord reprend la case", () => {
  const dom = new JSDOM("<!doctype html>");
  const prior = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  dom.window.HTMLElement.prototype.setPointerCapture = () => {};
  const initial = newPage("Cases");
  const frame = newPanel(initial, { x: 20, y: 30, width: 200, height: 100 });
  const image = fillFrame(newPanel(initial, frame), new Blob());
  const effect = newEffect(initial, tones[0], frame);
  initial.layers = insertInPanel([frame], frame.id, [image, effect], "case");
  const protectedIds = new Set();
  const actions = [];
  let editor;
  function Board() {
    const [page, change] = useState(initial);
    const ref = useRef(null);
    editor = useComicLayers(page, change, protectedIds);
    const gesture = useCanvasGesture(ref, {
      targets: smartGuideTargets(page, editor.selectedLayers), scale: 1, selection: editor.selectedLayers,
      keepAspect: false, adjustingImage: false, onCommit: editor.updateLayers,
    });
    return createElement(CreationContext, { value: (tool) => actions.push(tool) },
      createElement("div", { ref, onPointerMove: gesture.move, onPointerUp: (event) => gesture.finish(event, true) },
        createElement(CanvasLayerOverlay, {
          entries: page.layers, layers: editor.layers, protectedLayerIds: protectedIds,
          selection: editor.selectedLayers, selected: editor.selectedLayers, primaryId: editor.layer?.id,
          scale: 1, startGesture: gesture.start, onSelect: editor.selectEntry,
          onEditImage: (id) => actions.push(id), onImport: () => actions.push("import"),
        })));
  }

  const ui = render(createElement(Board));
  const target = (layer) => ui.container.querySelector(`[data-layer-id="${layer.id}"]`);
  function drag(layer, x, dx) {
    const node = target(layer);
    for (const [type, clientX] of [["pointerdown", x], ["pointermove", x + dx], ["pointerup", x + dx]]) {
      const event = new dom.window.MouseEvent(type, { bubbles: true, clientX, clientY: 80 });
      fireEvent(node, Object.assign(event, { pointerId: 1, isPrimary: true }));
    }
  }

  try {
    drag(effect, 110, 3);
    expect(editor.layer.id).toBe(frame.id);
    expect(editor.layers.map((item) => item.x)).toEqual([23, 23, 23]);
    drag(effect, 110, 27);
    expect(editor.layers.map((item) => item.x)).toEqual([50, 50, 50]);
    fireEvent.doubleClick(target(effect));
    expect(editor.layer.id).toBe(effect.id);
    expect(actions).toEqual(["editEffect"]);
    drag(effect, 110, -15);
    expect(editor.layers.map((item) => item.x)).toEqual([50, 50, 35]);
    drag(effect, 53, 20);
    expect(editor.layer.id).toBe(frame.id);
    expect(editor.layers.map((item) => item.x)).toEqual([70, 70, 55]);
    fireEvent.doubleClick(target(image));
    expect(actions).toEqual(["editEffect", image.id]);
    expect(editor.layer.id).toBe(image.id);
    expect([...ui.container.querySelectorAll("[data-layer-id]")].at(-1)).toBe(target(image));
    drag(image, 110, 12);
    expect(editor.layers.map((item) => item.x)).toEqual([70, 82, 55]);
  } finally {
    ui.unmount();
    dom.window.close();
    Object.assign(globalThis, prior);
  }
});
