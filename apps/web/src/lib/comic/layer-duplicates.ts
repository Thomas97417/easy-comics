import { layerLocations, movableLayerLocations } from "./layer-stack";
import type { LayerEntry } from "./model";

export function duplicateEntries(
  entries: LayerEntry[],
  selected: ReadonlySet<string>,
  ids: ReadonlyMap<string, string>,
) {
  const sources = movableLayerLocations(entries, selected);
  const copies = layerLocations(sources.map(({ entry }) => entry));
  if (
    !copies.length ||
    copies.length !== ids.size ||
    copies.some(({ entry }) => !ids.has(entry.id))
  )
    return entries;

  function copy(entry: LayerEntry): LayerEntry {
    const id = ids.get(entry.id)!;
    const name = `${entry.name} (copie)`;
    if (entry.kind === "group") return { ...entry, id, name, layers: entry.layers.map(copy) };
    return { ...entry, id, name, x: entry.x + 20, y: entry.y + 20 };
  }

  function duplicateStack(stack: LayerEntry[]): LayerEntry[] {
    const added: LayerEntry[] = [];
    const next = stack.map((entry) => {
      if (selected.has(entry.id)) {
        added.push(copy(entry));
        return entry;
      }
      if (entry.kind !== "group") return entry;
      const layers = duplicateStack(entry.layers);
      return layers === entry.layers ? entry : { ...entry, layers };
    });
    if (added.length) return [...next, ...added];
    return next.every((entry, i) => entry === stack[i]) ? stack : next;
  }

  return duplicateStack(entries);
}
