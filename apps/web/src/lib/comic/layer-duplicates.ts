import { flattenLayers } from "./layer-stack";
import type { Layer, LayerEntry } from "./model";

export function duplicateLayers(
  entries: LayerEntry[],
  layerIds: ReadonlyMap<string, string>,
  groupIds: ReadonlyMap<string, string>,
) {
  const sources = flattenLayers(entries).filter((layer) => layerIds.has(layer.id));
  if (
    !sources.length ||
    sources.length !== layerIds.size ||
    sources.some((layer) => layer.locked)
  ) {
    return entries;
  }

  function copyLayer(layer: Layer): Layer[] {
    const id = layerIds.get(layer.id);
    return id
      ? [{ ...layer, id, name: `${layer.name} (copie)`, x: layer.x + 20, y: layer.y + 20 }]
      : [];
  }

  const copies: LayerEntry[] = [];
  const stack = entries.map((entry) => {
    if (entry.kind !== "group") {
      copies.push(...copyLayer(entry));
      return entry;
    }
    const layers = entry.layers.flatMap(copyLayer);
    const id = groupIds.get(entry.id);
    if (id && layers.length === entry.layers.length) {
      copies.push({ ...entry, id, name: `${entry.name} (copie)`, layers });
      return entry;
    }
    return layers.length ? { ...entry, layers: [...entry.layers, ...layers] } : entry;
  });
  return [...stack, ...copies];
}
