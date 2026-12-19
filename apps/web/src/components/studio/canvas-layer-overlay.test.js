import { expect, spyOn, test } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useLayoutEffect, useRef, useState } from "react";
import { useComicLayers } from "@/hooks/use-comic-layers";
import { newEffect, tones } from "@/lib/comic/graphics/styles";
import { doubleLobes, lobeCenter, lobeJunction } from "@/lib/comic/bubbles/double-geometry";
import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import { newBubble } from "@/lib/comic/bubbles/presets";
import { selectionBounds } from "@/lib/comic/geometry";
import { fillFrame, newPage, newPanel, newText } from "@/lib/comic/model";
import { insertInPanel } from "@/lib/comic/panels/contents";
import { smartGuideTargets } from "@/lib/comic/smart-guides";
import { CanvasLayerOverlay } from "./canvas-layer-overlay";
import { CreationContext } from "./creation/creation-dialog";
import { useCanvasGesture } from "./use-canvas-gesture";

function mountBoard(scale = 1) {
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
      targets: smartGuideTargets(page, editor.selectedLayers), scale, selection: editor.selectedLayers,
      keepAspect: false, adjustingImage: false, onCommit: editor.updateLayers,
    });
    return createElement(CreationContext, { value: (tool) => actions.push(tool) },
      createElement("div", { ref, onPointerMove: gesture.move, onPointerUp: (event) => gesture.finish(event, true) },
        createElement(CanvasLayerOverlay, {
          editor, viewport: ref, onDim() {}, onProperties() {}, dragging: !!gesture.draft,
          entries: page.layers, layers: editor.layers, protectedLayerIds: protectedIds,
          selection: editor.selectedLayers, selected: editor.selectedLayers, primaryId: editor.layer?.id,
          scale, startGesture: gesture.start, onSelect: editor.selectEntry,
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

  async function close() {
    await act(async () => ui.unmount());
    layout.mockRestore();
    dom.window.close();
    Object.assign(globalThis, prior);
  }
  return { ui, frame, image, effect, drag, tap, target, actions, getEditor: () => editor, close };
}

test("les quatre coins permettent de faire pivoter une case et son contenu sans la redimensionner", async () => {
  const { ui, frame, getEditor, close } = mountBoard(0.5);
  try {
    act(() => getEditor().selectEntry(frame.id));
    const corners = ui.getAllByTitle(/^Faire pivoter · Coin/);
    expect(new Set(corners.map(node => node.style.cursor)).size).toBe(4);
    expect(ui.getAllByTitle(/^Redimensionner · Coin/)).toHaveLength(4);
    const corner = ui.getByTitle("Faire pivoter · Coin supérieur droit");
    const nextCursor = ui.getByTitle("Faire pivoter · Coin inférieur droit").style.cursor;

    // At 50% zoom the center is (60, 40). Shift snaps the drag to a quarter turn.
    for (const [type, clientX, clientY] of [["pointerdown", 122, 3], ["pointermove", 100, 100], ["pointerup", 100, 100]]) {
      const event = new window.MouseEvent(type, { bubbles: true, clientX, clientY, shiftKey: true });
      fireEvent(corner, Object.assign(event, { pointerId: 1, isPrimary: true }));
    }
    expect(getEditor().layer).toEqual({ ...frame, rotation: 90 });
    expect(getEditor().layers.map(layer => layer.rotation)).toEqual([90, 90, 90]);
    expect(corner.style.cursor).toBe(nextCursor);
    act(() => getEditor().setEntriesLocked(new Set([frame.id]), true));
    expect(ui.queryAllByTitle(/^Faire pivoter · Coin/)).toHaveLength(0);
  } finally {
    await close();
  }
});

test("saisir une réplique, un rond ou la jonction d’une double bulle au zoom de la planche", async () => {
  for (const scale of [0.5, 1.5]) {
    const { ui, target, getEditor, close } = mountBoard(scale);
    try {
      act(() => getEditor().appendLayers([newBubble(getEditor().page, "double")]));
      function parts() {
        const layer = getEditor().layer;
        const { box, style } = bubbleLayout(layer);
        return doubleLobes(box, style).map(part => selectionBounds(layer, part));
      }
      function pull(node, { x, y }, dx, dy) {
        const before = getEditor().layer;
        for (const type of ["pointerdown", "pointermove", "pointerup"]) {
          const event = new window.MouseEvent(type, {
            bubbles: true, altKey: true,
            clientX: scale * (type === "pointerdown" ? x : x + dx),
            clientY: scale * (type === "pointerdown" ? y : y + dy),
          });
          fireEvent(node, Object.assign(event, { pointerId: 1, isPrimary: true }));
          if (type !== "pointerup") expect(getEditor().layer).toEqual(before);
        }
      }
      const layer = getEditor().layer;
      const [first, second] = parts();
      pull(target(layer), lobeCenter(first), -12, 16);
      const [moved, fixed] = parts();
      expect(moved.x).toBeCloseTo(first.x - 12);
      expect(moved.y).toBeCloseTo(first.y + 16);
      expect(fixed.x).toBeCloseTo(second.x);
      expect(fixed.y).toBeCloseTo(second.y);
      const grip = ui.container.querySelector('[data-lobe-handle="1"]:not(.invisible)');
      pull(grip, { x: 200, y: 200 }, -20, -14);
      const [same, resized] = parts();
      for (const key of ["x", "y", "width", "height"]) expect(same[key]).toBeCloseTo(moved[key]);
      expect(resized.width).not.toBeCloseTo(second.width);
      expect(resized.height).not.toBeCloseTo(second.height);
      const custom = getEditor().layer.bubbleStyle;
      pull(target(layer), lobeJunction(parts()), 40, 20);
      expect(getEditor().layer.bubbleStyle).toEqual(custom);
      expect(parts()[0].x - same.x).toBeCloseTo(40, 0);
      expect(parts()[1].y - resized.y).toBeCloseTo(20, 0);
    } finally {
      await close();
    }
  }
});

test("la poignée et la queue elle-même font le tour de la bulle au zoom de la planche", async () => {
  for (const scale of [0.5, 1, 2]) {
    const { ui, getEditor, close } = mountBoard(scale);
    try {
      const layer = newText(getEditor().page, "bubble");
      act(() => getEditor().appendLayers([layer]));
      for (const [selector, side] of [["[data-tail-handle=move]", "right"], ["[data-tail-area]", "top"]]) {
        const node = ui.container.querySelector(selector);
        const grip = ui.container.querySelector("[data-tail-handle=move]");
        const x = parseFloat(grip.style.left), y = parseFloat(grip.style.top);
        const to = side === "right" ? [layer.width * scale, 55 * scale] : [165 * scale, 0];
        for (const [type, [clientX, clientY]] of [["pointerdown", [x, y]], ["pointermove", to], ["pointerup", to]]) {
          const event = new window.MouseEvent(type, { bubbles: true, clientX, clientY });
          fireEvent(node, Object.assign(event, { pointerId: 1, isPrimary: true }));
        }
        const result = getEditor().layer;
        expect(result.bubbleStyle.tailSide).toBe(side);
        expect(bubbleLayout(result).body).toEqual(bubbleLayout(layer).body);
        expect(result.x).toBe(layer.x);
        expect(result.y).toBe(layer.y);
      }
    } finally {
      await close();
    }
  }
});

test("le sélecteur permet de saisir un calque recouvert puis de revenir à la case", async () => {
  const { ui, frame, image, effect, drag, tap, target, actions, getEditor, close } = mountBoard();
  try {
    drag(effect, 110, 3);
    expect(getEditor().layer.id).toBe(frame.id);
    expect(getEditor().layers.map((item) => item.x)).toEqual([23, 23, 23]);
    drag(effect, 110, 27);
    expect(getEditor().layers.map((item) => item.x)).toEqual([50, 50, 50]);
    const at = { clientX: 110, clientY: 80 };
    await act(async () => fireEvent.doubleClick(target(effect), at));
    const choices = within(await ui.findByRole("dialog", { name: "Sélectionner un élément" }));
    expect(choices.getAllByRole("button", { pressed: false }).map(b => b.textContent)).toEqual(["PointsEffet graphique", "DécorImage"]);
    expect(getEditor().layer.id).toBe(frame.id);
    expect(actions).toEqual([]);
    fireEvent.click(choices.getByRole("button", { name: /Points/ }));
    expect(getEditor().layer.id).toBe(effect.id);
    expect(ui.container.querySelector(".studio-child-selection")).toBeTruthy();
    fireEvent.click(ui.getByRole("button", { name: "Modifier" }));
    expect(actions).toEqual(["editEffect"]);
    drag(effect, 110, -15);
    expect(getEditor().layers.map((item) => item.x)).toEqual([50, 50, 35]);
    drag(effect, 53, 20);
    expect(getEditor().layer.id).toBe(frame.id);
    expect(getEditor().layers.map((item) => item.x)).toEqual([70, 70, 55]);
    await act(async () => fireEvent.click(ui.getByRole("button", { name: "2 calques" })));
    const list = within(await ui.findByRole("dialog", { name: "Calques de la case" }));
    fireEvent.click(list.getByRole("button", { name: "Verrouiller · Points" }));
    expect(list.getByRole("button", { name: "Masquer · Points" }).disabled).toBe(true);
    fireEvent.click(list.getByRole("button", { name: "Déverrouiller · Points" }));
    expect(list.queryByRole("button", { name: /^(Monter|Descendre) ·/ })).toBeNull();
    expect(list.getByRole("button", { name: "Déplacer Points" })).toBeTruthy();
    fireEvent.click(list.getByRole("button", { name: "Masquer · Points" }));
    expect(getEditor().layers[2].hidden).toBe(true);
    fireEvent.click(list.getByRole("button", { name: "Afficher · Points" }));
    fireEvent.click(list.getByRole("button", { name: /Décor Image/ }));
    expect(getEditor().layer.id).toBe(image.id);
    fireEvent.click(ui.getByRole("button", { name: "Modifier" }));
    expect(actions).toEqual(["editEffect", image.id]);
    expect([...ui.container.querySelectorAll("[data-layer-id]")].at(-1)).toBe(target(image));
    drag(image, 110, 12);
    expect(getEditor().layers.map((item) => item.x)).toEqual([70, 82, 55]);
    tap(image, { altKey: true, pointerType: "mouse" });
    expect(getEditor().layer.id).toBe(effect.id);
    tap(effect, { altKey: true, pointerType: "mouse" });
    expect(getEditor().layer.id).toBe(image.id);
    fireEvent.click(ui.getByRole("button", { name: "Case" }));
    expect(getEditor().layer.id).toBe(frame.id);
    tap(effect);
    tap(effect);
    const touchMenu = within(await ui.findByRole("dialog", { name: "Sélectionner un élément" }));
    fireEvent.click(touchMenu.getByRole("button", { name: "Case entière" }));
    expect(getEditor().layer.id).toBe(frame.id);
    // At the left edge only the effect covers the frame.
    tap(effect, { x: 78 });
    tap(effect, { x: 78 });
    expect(ui.queryByRole("dialog")).toBeNull();
    expect(getEditor().layer.id).toBe(effect.id);
    expect(actions).toEqual(["editEffect", image.id]);
  } finally {
    await close();
  }
});

test("glisser un calque dans la liste de la case conserve la sélection et accepte un appui long", async () => {
  const { ui, frame, image, effect, getEditor, close } = mountBoard();
  try {
    act(() => getEditor().selectEntry(image.id));
    await act(async () => fireEvent.click(ui.getByRole("button", { name: "2 calques" })));
    const menu = within(await ui.findByRole("dialog", { name: "Calques de la case" }));
    const list = menu.getByRole("list", { name: "Calques de la case" });
    const order = () => getEditor().layers.map((layer) => layer.id);
    const handle = () => menu.getByRole("button", { name: "Déplacer Points" });
    const rect = (top, height) => new window.DOMRect(0, top, 340, height);
    list.getBoundingClientRect = () => rect(0, 96);
    for (const row of list.children) {
      row.getBoundingClientRect = () => rect([...list.children].indexOf(row) * 48, 48);
    }
    fireEvent.click(menu.getByRole("button", { name: "Verrouiller · Points" }));
    expect(menu.queryByRole("button", { name: "Déplacer Points" })).toBeNull();
    fireEvent.click(menu.getByRole("button", { name: "Déverrouiller · Points" }));
    const start = { clientX: 18, clientY: 24 };
    const end = { clientX: 18, clientY: 72 };
    const row = handle().closest("li");
    const dragging = () => expect(row.dataset.dragging).toBe("true");
    fireEvent.mouseDown(handle(), { button: 0, ...start });
    fireEvent.mouseMove(document, { ...start, clientY: 34 });
    await waitFor(dragging);
    fireEvent.mouseMove(document, end);
    await waitFor(() => expect(list.lastElementChild.style.transform).toBe("translateY(-48px)"));
    expect(order()).toEqual([frame.id, image.id, effect.id]);
    fireEvent.mouseUp(document, end);
    expect(order()).toEqual([frame.id, effect.id, image.id]);
    expect(getEditor().layer.id).toBe(image.id);
    expect(list.lastElementChild).toBe(row);
    fireEvent.touchStart(handle(), { touches: [end] });
    await waitFor(dragging);
    fireEvent.touchMove(handle(), { touches: [start] });
    fireEvent.touchEnd(handle());
    expect(order()).toEqual([frame.id, image.id, effect.id]);
    expect(getEditor().layer.id).toBe(image.id);
    expect(list.firstElementChild).toBe(row);
    fireEvent.mouseDown(handle(), { button: 0, ...start });
    fireEvent.mouseMove(document, { ...start, clientY: 34 });
    await waitFor(dragging);
    fireEvent.mouseMove(document, end);
    fireEvent.keyDown(handle(), { key: "Escape", code: "Escape" });
    expect(row.dataset.dragging).toBeUndefined();
    expect(ui.getByRole("dialog", { name: "Calques de la case" })).toBeTruthy();
    expect(order()).toEqual([frame.id, image.id, effect.id]);
  } finally {
    await close();
  }
});
