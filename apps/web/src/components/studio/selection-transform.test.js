import { expect, test } from "bun:test";
import { act, fireEvent } from "@testing-library/react/pure";
import { cuts } from "@/lib/comic/panels/geometry";
import { mountBoard } from "./canvas-test-utils";

function split({ getEditor, frame }) {
  act(() => getEditor().selectLayer(frame.id));
  act(() => getEditor().cutPanel({ ...cuts[0], gap: 10 }));
  return getEditor().group;
}

function pull(handle, x, y, dx, dy) {
  for (const [type, clientX, clientY] of [
    ["pointerdown", x, y], ["pointermove", x + dx, y + dy], ["pointerup", x + dx, y + dy],
  ]) {
    const event = new window.MouseEvent(type, { bubbles: true, clientX, clientY });
    fireEvent(handle, Object.assign(event, { pointerId: 1, isPrimary: true }));
  }
}

test("les quatre coins agrandissent la découpe et sa gouttière à 50 % de zoom", async () => {
  const board = mountBoard(0.5);
  const { getEditor, ui, close } = board;
  try {
    split(board);
    expect(getEditor().canvasLayers).toHaveLength(2);
    expect(getEditor().selectedLayers).toHaveLength(6);
    expect(ui.getAllByTitle(/^Redimensionner la sélection/)).toHaveLength(4);
    pull(ui.getByTitle("Redimensionner la sélection · Coin inférieur droit"), 110, 65, 100, 50);
    const [left, right] = getEditor().canvasLayers;
    expect(left).toMatchObject({ x: 20, y: 30, width: 190, height: 200 });
    expect(right.x - left.x - left.width).toBeCloseTo(20);
    for (const group of getEditor().group.layers) {
      expect(group.layers[1].x).toBeCloseTo(20);
      expect(group.layers[1].width).toBeCloseTo(400);
    }

    // The center of the scaled selection is (110, 65) on the screen.
    pull(ui.getByTitle("Faire pivoter la sélection"), 110, -1, 66, 66);
    expect(getEditor().selectionFrame).toMatchObject({ rotation: 90, width: 400, height: 200 });
    expect(getEditor().layers.every((layer) => layer.rotation === 90)).toBe(true);
    expect(getEditor().canvasLayers[0].y).toBeCloseTo(-75);
    expect(getEditor().canvasLayers[1].y).toBeCloseTo(135);
    act(() => getEditor().ungroupSelection());
    expect(getEditor().group).toBeUndefined();
    expect(getEditor().canGroup).toBe(true);
    expect(ui.getAllByTitle(/^Redimensionner la sélection/)).toHaveLength(4);
    pull(ui.getByTitle("Faire pivoter la sélection"), 176, 65, -66, -66);
    expect(getEditor().layers.every((layer) => layer.rotation === 0)).toBe(true);
    act(() => getEditor().setEntriesLocked(new Set([getEditor().layers[1].id]), true));
    expect(ui.queryByTitle("Faire pivoter la sélection")).toBeNull();
  } finally {
    await close();
  }
});

test("le premier glissement déplace le groupe, le double-clic entre dans la case et Maj ajoute sa voisine", async () => {
  const board = mountBoard();
  const { getEditor, drag, tap, target, close, frame, image, actions } = board;
  try {
    const group = split(board);
    const right = group.layers[1].layers[0];
    act(() => getEditor().selectLayer(null));
    const hover = new window.MouseEvent("pointerover", { bubbles: true });
    fireEvent(target(image), Object.assign(hover, { pointerType: "mouse" }));
    const preview = board.ui.container.querySelector(".outline-blue-400");
    expect(preview.style.width).toBe("200px");
    drag(image, 70, 30);
    expect(getEditor().group.id).toBe(group.id);
    expect(getEditor().canvasLayers[0].x).toBeCloseTo(50);
    expect(getEditor().canvasLayers[1].x).toBeCloseTo(right.x + 30);
    fireEvent.doubleClick(target(image));
    expect(getEditor().layer.id).toBe(frame.id);
    expect(getEditor().parentGroup.id).toBe(group.id);
    expect(actions).toEqual([]);
    drag(image, 70, 10);
    expect(getEditor().layer.x).toBeCloseTo(60);
    expect(getEditor().layers.find((layer) => layer.id === right.id).x).toBeCloseTo(right.x + 30);
    tap(right, { shiftKey: true });
    expect(getEditor().selectedEntries.map(({ id }) => id)).toEqual(group.layers.map(({ id }) => id));
    expect(getEditor().parentGroup.id).toBe(group.id);
    tap(right, { shiftKey: true });
    expect(getEditor().frame.id).toBe(frame.id);
    act(() => getEditor().selectLayer(getEditor().parentGroup.id));
    tap(right);
    tap(right);
    expect(getEditor().layer.id).toBe(right.id);
    act(() => getEditor().cutPanel({ ...cuts[1], gap: 6 }));
    expect(getEditor().group.name).toBe("Découpe 2");
    expect(getEditor().parentGroup.id).toBe(group.id);
    act(() => getEditor().selectLayer(null));
    tap(right);
    expect(getEditor().group.id).toBe(group.id);
    tap(right);
    expect(getEditor().group.name).toBe("Découpe 2");
  } finally {
    await close();
  }
});
