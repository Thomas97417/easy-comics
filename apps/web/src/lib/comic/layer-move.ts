import { indexLayers, type LayerIndex } from "./layer-index";
import {
  canMoveLocation,
  layerLocation,
  removeLayerEntries,
  updateLayerContainer,
} from "./layer-stack";
import type { LayerEntry } from "./model";
import { moveById } from "./order";
import type { MoveTarget } from "./order";

export type LayerDestination = {
  parentId: string | null;
  sibling?: { id: string; side: "above" | "below" };
};

export function moveLayerEntry(entries: LayerEntry[], id: string, target: MoveTarget) {
  const source = layerLocation(entries, id);
  if (!source || !canMoveLocation(source)) return entries;
  return updateLayerContainer(entries, source.ancestors.at(-1)?.id ?? null, (stack) =>
    moveById(stack, id, target),
  );
}

export function canDropLayer(
  index: LayerIndex,
  id: string,
  { parentId, sibling }: LayerDestination,
) {
  if (!index.byId.has(id) || index.immovable.has(id) || sibling?.id === id || parentId === id) return false;
  const parent = parentId === null ? undefined : index.byId.get(parentId);
  if (
    parentId !== null &&
    (parent?.entry.kind !== "group" ||
      parent.entry.locked ||
      parent.ancestors.some((ancestor) => ancestor.id === id || ancestor.locked))
  )
    return false;
  if (!sibling) return true;
  const target = index.byId.get(sibling.id);
  return !!target && (target.ancestors.at(-1)?.id ?? null) === parentId;
}

export function dropLayerEntry(entries: LayerEntry[], id: string, destination: LayerDestination, snapshot?: LayerIndex) {
  const tree = snapshot?.entries === entries ? snapshot : indexLayers(entries);
  const source = tree.byId.get(id);
  if (!source || !canDropLayer(tree, id, destination)) return entries;
  const oldParent = source.ancestors.at(-1);
  const { parentId, sibling } = destination;
  const target = parentId === null ? undefined : tree.byId.get(parentId)?.entry;
  const destinationStack = target?.kind === "group" ? target.layers : entries;
  const remaining = destinationStack.filter((entry) => entry !== source.entry);
  const index = sibling
    ? remaining.findIndex((entry) => entry.id === sibling.id) + (sibling.side === "above" ? 1 : 0)
    : remaining.length;
  const next = [...remaining.slice(0, index), source.entry, ...remaining.slice(index)];

  if ((oldParent?.id ?? null) === parentId) {
    if (next.every((entry, i) => entry === destinationStack[i])) return entries;
    return updateLayerContainer(entries, parentId, () => next);
  }

  const withoutSource = removeLayerEntries(entries, new Set([id]));
  return updateLayerContainer(withoutSource, parentId, (stack) => [
    ...stack.slice(0, index),
    source.entry,
    ...stack.slice(index),
  ]);
}
