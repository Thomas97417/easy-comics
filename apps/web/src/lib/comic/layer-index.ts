import { layerLocations, panelFrame, type LayerLocation } from "./layer-stack";
import type { Layer, LayerEntry } from "./model";

// A single snapshot for the editor, the layer panel and drag validation.
export function indexLayers(entries: LayerEntry[]) {
  const locations = layerLocations(entries);
  const byId = new Map<string, LayerLocation>();
  const layers: Layer[] = [];
  const groupIds: string[] = [];
  const inheritedLocks = new Set<string>();
  const immovable = new Set<string>();

  for (const location of locations) {
    const { entry, ancestors } = location;
    byId.set(entry.id, location);
    const parent = ancestors.at(-1);
    const inherited = parent && (parent.locked || inheritedLocks.has(parent.id));
    if (inherited) inheritedLocks.add(entry.id);
    if (inherited || entry.locked) immovable.add(entry.id);
    // A locked child prevents moving its group but leaves its siblings editable.
    if (entry.locked && !inherited) {
      for (const ancestor of ancestors) immovable.add(ancestor.id);
    }
    if (entry.kind === "group") groupIds.push(entry.id);
    else layers.push(inherited && !entry.locked ? { ...entry, locked: true } : entry);
  }

  return { entries, locations, byId, layers, groupIds, inheritedLocks, immovable };
}

export type LayerIndex = ReturnType<typeof indexLayers>;

export function panelOwner(index: LayerIndex, id: string) {
  const parent = index.byId.get(id)?.ancestors.at(-1);
  return parent && panelFrame(parent)?.id === id ? parent.id : id;
}

// A selected mask carries all its artwork via panelEdits. Clipped images may be
// much larger than the case and must not enlarge the selection on the canvas.
export function canvasLayersFor(index: LayerIndex, ids: ReadonlySet<string>) {
  return index.layers.filter((layer) => {
    if (!ids.has(layer.id)) return false;
    return !index.byId.get(layer.id)?.ancestors.some((group) => {
      const frame = panelFrame(group);
      return frame && frame.id !== layer.id && ids.has(frame.id);
    });
  });
}

export function groupCanvasLayers(index: LayerIndex, id: string) {
  const { selectedEntryIds } = indexedSelection(index, new Set([id]));
  return canvasLayersFor(index, selectedEntryIds);
}

export function indexedSelection(index: LayerIndex, ids: ReadonlySet<string>) {
  const selectedEntries: LayerEntry[] = [];
  const selectedEntryIds = new Set<string>();
  for (const { entry, ancestors } of index.locations) {
    const parent = ancestors.at(-1);
    if (!parent || !selectedEntryIds.has(parent.id)) {
      if (!ids.has(entry.id)) continue;
      selectedEntries.push(entry);
    }
    selectedEntryIds.add(entry.id);
  }
  return { selectedEntries, selectedEntryIds };
}
