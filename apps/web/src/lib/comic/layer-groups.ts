import { canMoveEntry, flattenLayers } from "./layer-stack";
import type { Layer, LayerEntry, LayerGroup } from "./model";

export function selectedLayerGroups(entries: LayerEntry[], ids: ReadonlySet<string>) {
  return entries.filter(
    (entry): entry is LayerGroup =>
      entry.kind === "group" && entry.layers.every((layer) => ids.has(layer.id)),
  );
}

export function canGroupLayers(entries: LayerEntry[], selected: Layer[]) {
  if (selected.length < 2 || selected.some((layer) => layer.locked)) return false;
  const ids = new Set(selected.map((layer) => layer.id));
  return !selectedLayerGroups(entries, ids).some((group) => group.layers.length === ids.size);
}

export function groupLayers(
  entries: LayerEntry[],
  ids: ReadonlySet<string>,
  group: Omit<LayerGroup, "layers">,
) {
  const layers = flattenLayers(entries).filter((layer) => ids.has(layer.id));
  if (layers.length !== ids.size || !canGroupLayers(entries, layers)) return entries;

  const next: LayerEntry[] = [];
  let insertionIndex = 0;
  for (const entry of entries) {
    if (entry.kind !== "group") {
      if (ids.has(entry.id)) insertionIndex = next.length;
      else next.push(entry);
      continue;
    }
    const remaining = entry.layers.filter((layer) => !ids.has(layer.id));
    if (remaining.length === entry.layers.length) {
      next.push(entry);
    } else {
      if (remaining.length) next.push({ ...entry, layers: remaining });
      insertionIndex = next.length;
    }
  }

  next.splice(insertionIndex, 0, { ...group, layers });
  return next;
}

export function ungroupLayers(entries: LayerEntry[], id: string) {
  const group = entries.find((entry) => entry.kind === "group" && entry.id === id);
  if (!group || group.kind !== "group" || !canMoveEntry(group)) return entries;
  return entries.flatMap((entry) => (entry === group ? group.layers : [entry]));
}
