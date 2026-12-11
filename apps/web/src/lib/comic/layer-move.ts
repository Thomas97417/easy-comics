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
  entries: LayerEntry[],
  id: string,
  { parentId, sibling }: LayerDestination,
) {
  const source = layerLocation(entries, id);
  if (!source || !canMoveLocation(source) || sibling?.id === id || parentId === id) return false;
  const parent = parentId === null ? undefined : layerLocation(entries, parentId);
  if (
    parentId !== null &&
    (parent?.entry.kind !== "group" ||
      parent.entry.locked ||
      parent.ancestors.some((ancestor) => ancestor.id === id || ancestor.locked))
  )
    return false;
  const stack = parent?.entry.kind === "group" ? parent.entry.layers : entries;
  return !sibling || stack.some((entry) => entry.id === sibling.id);
}

export function dropLayerEntry(entries: LayerEntry[], id: string, destination: LayerDestination) {
  const source = layerLocation(entries, id);
  if (!source || !canDropLayer(entries, id, destination)) return entries;
  const oldParent = source.ancestors.at(-1);
  const { parentId, sibling } = destination;
  const target = parentId === null ? undefined : layerLocation(entries, parentId)?.entry;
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
