import { expect, test } from "bun:test";
import { indexLayers } from "@/lib/comic/layer-index";
import { newPage, newPanel } from "@/lib/comic/model";
import { layerPreviewIndex, rowGap, visibleLayerRows } from "./layer-tree-rows";
import { layerWindow } from "./use-layer-window";

const page = newPage("Page 1");
const panel = (id) => ({ ...newPanel(page), id });
const children = Array.from({ length: 100 }, (_, i) => panel(String(i)));
const group = { kind: "group", name: "Scène", id: "scene", locked: false, layers: children };
const tree = indexLayers([panel("bottom"), group, panel("top")]);
const layout = visibleLayerRows(tree, new Set(), null);
const rendered = (items) => items.filter((item) => typeof item !== "number");

test("la fenêtre couvre toute la liste et conserve sa hauteur, le focus et la source du déplacement", () => {
  const seen = new Set();
  for (let top = 0; top < layout.height; top += 9) {
    const items = layerWindow(layout, top, 18, ["top", "bottom"]);
    const rows = rendered(items);
    expect(rows.length).toBeLessThan(19);
    expect(rows[0].entry.id).toBe("top");
    expect(rows.at(-1).entry.id).toBe("bottom");
    let height = 0;
    for (const item of items) {
      if (typeof item === "number") height += item + rowGap;
      else {
        expect(item.top).toBe(height);
        seen.add(item.entry.id);
        height += item.height + rowGap;
      }
    }
    expect(height).toBe(layout.height);
  }
  expect(seen.size).toBe(layout.rows.length);
});

test("replier un groupe en bas de liste recale la fenêtre sans laisser de vide", () => {
  const folded = visibleLayerRows(tree, new Set(["scene"]), null);
  const dragged = visibleLayerRows(tree, new Set(), "scene");
  const expected = ["top", "scene", "bottom"];
  for (const state of [folded, dragged]) {
    const items = layerWindow(state, layout.height - 18, 18, ["30"]);
    expect(rendered(items).map(({ entry }) => entry.id)).toEqual(expected);
  }
});

test("le rang de dépôt inclut les enfants hors écran du groupe survolé", () => {
  const below = { parentId: null, sibling: { id: "scene", side: "below" } };
  expect(layerPreviewIndex(layout, "top", below)).toBe(101);
  expect(layerPreviewIndex(layout, "bottom", { parentId: "scene" })).toBe(2);
  expect(layerPreviewIndex(layout, "bottom", { parentId: "missing" })).toBeUndefined();
});
