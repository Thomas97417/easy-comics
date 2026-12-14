import { expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, useState } from "react";
import { useComicLayers } from "@/hooks/use-comic-layers";
import { newPage, newPanel } from "@/lib/comic/model";
import { LayerTree } from "./layer-tree";
import { useLayerPanel } from "./use-layer-panel";

test("les calques hors écran restent sélectionnables sans mesurer la liste à chaque dépliage", async () => {
  const dom = new JSDOM("<!doctype html>", { pretendToBeVisual: true });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
    ResizeObserver: class { observe() {} disconnect() {} },
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  const page = newPage("Page 1");
  const layers = Array.from({ length: 100 }, (_, i) => ({ ...newPanel(page), name: `Case ${i}` }));
  page.layers = [{ kind: "group", id: "group", name: "Scène", locked: false, layers }];
  const protectedIds = new Set();
  const changes = new Map();
  let editor;
  let measures = 0;
  const rect = dom.window.HTMLLIElement.prototype.getBoundingClientRect;
  dom.window.HTMLLIElement.prototype.getBoundingClientRect = function () {
    measures++;
    return rect.call(this);
  };
  Object.defineProperty(dom.window.HTMLUListElement.prototype, "clientHeight", { value: 300 });

  function Panel() {
    const [current, setPage] = useState(page);
    editor = { ...useComicLayers(current, setPage, protectedIds), protectedLayerIds: protectedIds };
    const layerPanel = useLayerPanel(editor);
    return createElement(LayerTree, {
      editor, layerPanel, layers: current.layers, changes, readOnly: false, onSelectionChange() {},
    });
  }

  try {
    const view = render(createElement(Panel));
    const list = view.getByRole("list");
    const button = (name) => view.getByRole("button", { name });
    const index = editor.layerIndex;
    fireEvent.click(button("Replier · Scène"));
    expect(list.querySelectorAll("li[data-sortable-id]")).toHaveLength(1);
    measures = 0;
    await act(async () => fireEvent.click(button("Déplier · Scène")));
    expect(measures).toBe(0);
    expect(list.querySelectorAll("li[data-sortable-id]").length).toBeLessThan(20);
    expect(view.queryByText("Case 0")).toBeNull();
    const group = button("Scène");
    fireEvent.click(group);
    expect(editor.selectedLayers).toHaveLength(100);
    act(() => group.focus());
    fireEvent.scroll(list, { target: { scrollTop: 3554 } });
    expect(document.activeElement).toBe(group);
    expect(button("Case 0").getAttribute("aria-pressed")).toBe("true");
    expect(button("Case 0").closest("li").getAttribute("aria-posinset")).toBe("101");
    fireEvent.click(button("Case 0"), { shiftKey: true });
    expect(editor.selectedLayers).toHaveLength(99);
    expect(editor.layerIndex).toBe(index);
    act(() => editor.updateLayer(layers[0].id, { name: "Nouvelle case" }));
    expect(editor.layerIndex).not.toBe(index);
    expect(button("Nouvelle case")).toBeTruthy();
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
