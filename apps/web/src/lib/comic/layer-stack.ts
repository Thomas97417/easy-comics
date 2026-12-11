import type { Layer, LayerEntry, LayerGroup } from "./model";
import { moveById } from "./order";
import type { MoveTarget } from "./order";

export function flattenLayers(entries: LayerEntry[]): Layer[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== "group") return [entry];
    if (!entry.locked) return entry.layers;
    return entry.layers.map((layer) => (layer.locked ? layer : { ...layer, locked: true }));
  });
}

export function mapLayers(entries: LayerEntry[], update: (layer: Layer) => Layer | null) {
  function mapLayer(layer: Layer) {
    const next = update(layer);
    return next ? [next] : [];
  }

  const next = entries.flatMap<LayerEntry>((entry) => {
    if (entry.kind !== "group") return mapLayer(entry);
    if (entry.locked) return [entry];
    const layers = entry.layers.flatMap(mapLayer);
    if (!layers.length) return [];
    const unchanged =
      layers.length === entry.layers.length &&
      layers.every((layer, i) => layer === entry.layers[i]);
    return [unchanged ? entry : { ...entry, layers }];
  });
  return next.length === entries.length && next.every((entry, i) => entry === entries[i])
    ? entries
    : next;
}

export function updateGroup(
  entries: LayerEntry[],
  id: string,
  update: (group: LayerGroup) => LayerGroup,
) {
  const group = entries.find((entry) => entry.id === id);
  if (!group || group.kind !== "group") return entries;
  const next = update(group);
  return next === group ? entries : entries.map((entry) => (entry === group ? next : entry));
}

export function findLayerGroup(entries: LayerEntry[], id: string) {
  return entries.find(
    (entry): entry is LayerGroup =>
      entry.kind === "group" && entry.layers.some((layer) => layer.id === id),
  );
}

export function canMoveEntry(entry: LayerEntry) {
  return !entry.locked && (entry.kind !== "group" || entry.layers.every((layer) => !layer.locked));
}

export function moveLayerEntry(
  entries: LayerEntry[],
  id: string,
  target: MoveTarget,
  groupId?: string,
) {
  function move<T extends LayerEntry>(items: T[]) {
    const item = items.find((entry) => entry.id === id);
    return item && canMoveEntry(item) ? moveById(items, id, target) : items;
  }

  if (!groupId) return move(entries);
  return updateGroup(entries, groupId, (group) => {
    if (group.locked) return group;
    const layers = move(group.layers);
    return layers === group.layers ? group : { ...group, layers };
  });
}

export function copyLayerEntry(entry: LayerEntry): LayerEntry {
  const id = crypto.randomUUID();
  if (entry.kind === "group") {
    return {
      ...entry,
      id,
      layers: entry.layers.map((layer) => ({ ...layer, id: crypto.randomUUID() })),
    };
  }
  return { ...entry, id };
}
