import { expect, test } from "bun:test";
import { indexLayers, indexedSelection } from "./layer-index";
import { canDropLayer, dropLayerEntry } from "./layer-move";
import { canMoveLocation, flattenLayers, layerLocations, selectedLayerEntries } from "./layer-stack";
import { newPage, newPanel } from "./model";

const page = newPage("Page 1");
const panel = (id, locked = false) => ({ ...newPanel(page), id, locked });
const group = (id, layers, locked = false) => ({ kind: "group", name: id, id, layers, locked });
const entries = [
  panel("loose"),
  group("outer", [
    group("inner", [panel("a"), panel("b")]),
    group("locked", [panel("c"), panel("d")], true),
    panel("e", true),
  ]),
];

test("l’index conserve l’ordre et distingue un parent verrouillé d’un enfant verrouillé", () => {
  const tree = indexLayers(entries);
  expect(tree.layers).toEqual(flattenLayers(entries));
  expect(tree.groupIds).toEqual(["outer", "inner", "locked"]);
  expect([...tree.inheritedLocks]).toEqual(["c", "d"]);
  for (const location of layerLocations(entries)) {
    expect(tree.byId.get(location.entry.id)).toEqual(location);
    expect(!tree.immovable.has(location.entry.id)).toBe(canMoveLocation(location));
  }
  expect(tree.immovable.has("outer")).toBe(true);
  expect(tree.immovable.has("inner")).toBe(false);
  expect(tree.layers[1]).toBe(entries[1].layers[0].layers[0]);
});

test("la sélection indexée conserve toutes les branches sans compter deux fois les enfants", () => {
  const tree = indexLayers(entries);
  for (const selection of [[], ["a", "missing"], ["inner", "a", "loose"], ["outer", "inner", "d"]]) {
    const ids = new Set(selection);
    const expected = selectedLayerEntries(entries, ids);
    const { selectedEntries, selectedEntryIds } = indexedSelection(tree, ids);
    expect(selectedEntries).toEqual(expected);
    expect([...selectedEntryIds]).toEqual(layerLocations(expected).map(({ entry }) => entry.id));
  }
});

test("le dépôt respecte les verrous, le parent de la cible et les changements pendant le geste", () => {
  const tree = indexLayers(entries);
  const target = { parentId: "outer", sibling: { id: "inner", side: "above" } };
  expect(canDropLayer(tree, "loose", target)).toBe(true);
  expect(canDropLayer(tree, "loose", { ...target, parentId: null })).toBe(false);
  expect(canDropLayer(tree, "loose", { parentId: "locked" })).toBe(false);
  expect(canDropLayer(tree, "c", { parentId: null })).toBe(false);
  const moved = dropLayerEntry(entries, "loose", target, tree);
  expect(moved[0].layers.map(({ id }) => id)).toEqual(["inner", "loose", "locked", "e"]);
  const locked = [panel("loose", true), entries[1]];
  expect(dropLayerEntry(locked, "loose", target, tree)).toBe(locked);
  const nested = indexLayers([group("first", [group("second", [panel("x")])])]);
  expect(canDropLayer(nested, "first", { parentId: "second" })).toBe(false);
});
