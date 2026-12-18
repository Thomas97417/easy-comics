import type { FrameLayer, Layer, LayerEntry, LayerGroup } from "./model";

export function panelFrame(group?: LayerGroup): FrameLayer | undefined {
  const frame = group?.panel && group.layers[0];
  return frame && (frame.kind === "panel" || frame.kind === "image") ? frame : undefined;
}

// Children inside a clipping mask cannot expand the page or bridge the gutter
// between adjacent panels. Only the frame and explicitly overflowing layers count.
export function layoutLayers(entries: LayerEntry[]): Layer[] {
  return entries.flatMap((entry): Layer[] => {
    if (entry.kind !== "group") return [entry];
    const frame = panelFrame(entry);
    if (!frame) return layoutLayers(entry.layers);
    return [frame, ...entry.layers.slice(1).filter((child): child is Layer => child.kind !== "group" && !!child.overflow)];
  });
}

export type LayerLocation = { entry: LayerEntry; ancestors: LayerGroup[] };

export function layerLocations(entries: LayerEntry[], ancestors: LayerGroup[] = []): LayerLocation[] {
  const locations: LayerLocation[] = [];
  function visit(stack: LayerEntry[], ancestors: LayerGroup[]) {
    for (const entry of stack) {
      locations.push({ entry, ancestors });
      if (entry.kind === "group") visit(entry.layers, [...ancestors, entry]);
    }
  }
  visit(entries, ancestors);
  return locations;
}

export function layerLocation(
  entries: LayerEntry[],
  id: string,
  ancestors: LayerGroup[] = [],
): LayerLocation | undefined {
  for (const entry of entries) {
    if (entry.id === id) return { entry, ancestors };
    if (entry.kind === "group") {
      const location = layerLocation(entry.layers, id, [...ancestors, entry]);
      if (location) return location;
    }
  }
}

export function selectedLayerEntries(
  entries: LayerEntry[],
  ids: ReadonlySet<string>,
): LayerEntry[] {
  return entries.flatMap((entry) => {
    if (ids.has(entry.id)) return [entry];
    return entry.kind === "group" ? selectedLayerEntries(entry.layers, ids) : [];
  });
}

export function flattenLayers(entries: LayerEntry[], inheritedLock = false): Layer[] {
  const layers: Layer[] = [];
  function visit(stack: LayerEntry[], locked: boolean) {
    for (const entry of stack) {
      if (entry.kind === "group") visit(entry.layers, locked || entry.locked);
      else layers.push(locked && !entry.locked ? { ...entry, locked: true } : entry);
    }
  }
  visit(entries, inheritedLock);
  return layers;
}

function replaceEntries(entries: LayerEntry[], replace: (entry: LayerEntry) => LayerEntry[]) {
  const next = entries.flatMap(replace);
  return next.length === entries.length && next.every((entry, i) => entry === entries[i])
    ? entries
    : next;
}

function withLayers(group: LayerGroup, layers: LayerEntry[]): LayerGroup {
  if (group.layers === layers) return group;
  if (group.panel && layers[0]?.id !== group.layers[0]?.id) return { ...group, panel: undefined, layers };
  return { ...group, layers };
}

export function mapLayers(entries: LayerEntry[], update: (layer: Layer) => Layer): LayerEntry[] {
  return replaceEntries(entries, (entry) => {
    if (entry.kind !== "group") return [update(entry)];
    return [entry.locked ? entry : withLayers(entry, mapLayers(entry.layers, update))];
  });
}

export function updateGroup(
  entries: LayerEntry[],
  id: string,
  update: (group: LayerGroup) => LayerGroup,
): LayerEntry[] {
  return replaceEntries(entries, (entry) => {
    if (entry.kind !== "group") return [entry];
    if (entry.id === id) return [update(entry)];
    return [entry.locked ? entry : withLayers(entry, updateGroup(entry.layers, id, update))];
  });
}

export function updateLayerContainer(
  entries: LayerEntry[],
  parentId: string | null,
  update: (stack: LayerEntry[]) => LayerEntry[],
) {
  if (parentId === null) return update(entries);
  return updateGroup(entries, parentId, (group) =>
    group.locked ? group : withLayers(group, update(group.layers)),
  );
}

export function setEntriesLocked(
  entries: LayerEntry[],
  ids: ReadonlySet<string>,
  locked: boolean,
): LayerEntry[] {
  return replaceEntries(entries, (entry) => {
    if (ids.has(entry.id)) return [entry.locked === locked ? entry : { ...entry, locked }];
    if (entry.kind !== "group" || entry.locked) return [entry];
    return [withLayers(entry, setEntriesLocked(entry.layers, ids, locked))];
  });
}

export function removeLayerEntries(
  entries: LayerEntry[],
  ids: ReadonlySet<string>,
  pruneEmpty = false,
): LayerEntry[] {
  return replaceEntries(entries, (entry) => {
    if (ids.has(entry.id)) return [];
    if (entry.kind !== "group") return [entry];
    const layers = removeLayerEntries(entry.layers, ids, pruneEmpty);
    if (pruneEmpty && layers !== entry.layers && !layers.length) return [];
    return [withLayers(entry, layers)];
  });
}

export function canMoveEntry(entry: LayerEntry): boolean {
  return !entry.locked && (entry.kind !== "group" || entry.layers.every(canMoveEntry));
}

export function canMoveLocation({ entry, ancestors }: LayerLocation) {
  return canMoveEntry(entry) && !ancestors.some((ancestor) => ancestor.locked);
}

export function movableLayerLocations(entries: LayerEntry[], ids: ReadonlySet<string>) {
  if (!ids.size) return [];
  const locations = layerLocations(entries).filter(({ entry }) => ids.has(entry.id));
  return locations.length === ids.size &&
    locations.every(
      (location) =>
        canMoveLocation(location) && !location.ancestors.some((ancestor) => ids.has(ancestor.id)),
    )
    ? locations
    : [];
}

export function copyLayerEntry(entry: LayerEntry): LayerEntry {
  const id = crypto.randomUUID();
  if (entry.kind === "group") {
    return {
      ...entry,
      id,
      layers: entry.layers.map(copyLayerEntry),
    };
  }
  return { ...entry, id };
}
