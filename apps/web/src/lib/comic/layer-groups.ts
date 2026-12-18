import {
  canMoveLocation,
  layerLocation,
  panelFrame,
  movableLayerLocations,
  removeLayerEntries,
  updateLayerContainer,
} from "./layer-stack";
import type { LayerEntry, LayerGroup } from "./model";

export function groupLayers(
  entries: LayerEntry[],
  ids: ReadonlySet<string>,
  group: Omit<LayerGroup, "layers">,
) {
  const sources = movableLayerLocations(entries, ids);
  if (sources.length < 2 || sources.some(({ entry, ancestors }) =>
    panelFrame(ancestors.at(-1))?.id === entry.id)) return entries;

  const commonAncestors = sources[0].ancestors;
  let depth = 0;
  while (
    commonAncestors[depth] &&
    sources.every(({ ancestors }) => ancestors[depth] === commonAncestors[depth])
  ) {
    depth++;
  }
  const parent = commonAncestors[depth - 1];
  const stack = parent?.layers ?? entries;
  const branches = new Set(sources.map(({ entry, ancestors }) => ancestors[depth]?.id ?? entry.id));
  const top = stack.reduce(
    (index, entry, current) => (branches.has(entry.id) ? current : index),
    -1,
  );
  const preceding = new Set(stack.slice(0, top + 1).map((entry) => entry.id));
  const remaining = removeLayerEntries(entries, ids);

  return updateLayerContainer(remaining, parent?.id ?? null, (items) => {
    const index = items.filter((entry) => preceding.has(entry.id)).length;
    return [
      ...items.slice(0, index),
      { ...group, layers: sources.map(({ entry }) => entry) },
      ...items.slice(index),
    ];
  });
}

export function ungroupLayers(entries: LayerEntry[], id: string) {
  const location = layerLocation(entries, id);
  if (!location || location.entry.kind !== "group" || !canMoveLocation(location)) return entries;
  const group = location.entry;
  return updateLayerContainer(entries, location.ancestors.at(-1)?.id ?? null, (stack) =>
    stack.flatMap((entry) => (entry === group ? group.layers : [entry])),
  );
}
