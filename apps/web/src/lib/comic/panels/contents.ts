import { canMoveLocation, copyLayerEntry, layerLocation, panelFrame, updateLayerContainer } from "../layer-stack";
import type { FrameLayer, ImagePlacement, LayerEntry, LayerGroup } from "../model";
import { rotatedBounds, type Point } from "../geometry";
import { cropFrame } from "./geometry";

export function isFrame(entry?: LayerEntry): entry is FrameLayer {
  return entry?.kind === "panel" || entry?.kind === "image";
}

export function panelTarget(entries: LayerEntry[], id: string) {
  const location = layerLocation(entries, id);
  if (!location || !isFrame(location.entry)) return;
  const frame = location.entry;
  const parent = location.ancestors.at(-1);
  const group = panelFrame(parent) === frame ? parent : undefined;
  const target = group ? layerLocation(entries, group.id)! : location;
  return { frame, group, target, editable: canMoveLocation(target) };
}

function replacePanel(
  entries: LayerEntry[],
  id: string,
  change: (frame: FrameLayer, group?: LayerGroup) => LayerEntry[],
) {
  const panel = panelTarget(entries, id);
  if (!panel?.editable) return entries;
  const { frame, group, target } = panel;
  const next = change(frame, group);
  return updateLayerContainer(entries, target.ancestors.at(-1)?.id ?? null, (stack) =>
    stack.flatMap((entry) => (entry === target.entry ? next : [entry])),
  );
}

export function insertInPanel(entries: LayerEntry[], frameId: string, contents: LayerEntry[], groupId: string) {
  return replacePanel(entries, frameId, (frame, group) => [
    {
      kind: "group",
      panel: true,
      id: group?.id ?? groupId,
      name: group?.name ?? frame.name,
      locked: false,
      layers: [...(group?.layers ?? [frame]), ...contents],
    },
  ]);
}

// Content crossing the cut keeps its original position under both masks. A layer that
// is allowed outside a panel must stay unique, even when crossing the gutter.
function splitContents(group: LayerGroup, pieces: FrameLayer[], index: number) {
  const boxes = pieces.map(rotatedBounds);
  return group.layers.slice(1).filter((layer) => {
    if (layer.kind === "group") return true;
    const rect = rotatedBounds(layer);
    const overlap = boxes.map(
      (box) =>
        Math.max(0, Math.min(box.x + box.width, rect.x + rect.width) - Math.max(box.x, rect.x)) *
        Math.max(0, Math.min(box.y + box.height, rect.y + rect.height) - Math.max(box.y, rect.y)),
    );
    if (!layer.overflow && overlap[index] > 0) return true;
    return index === (overlap[0] >= overlap[1] ? 0 : 1);
  });
}

export function splitPanel(
  entries: LayerEntry[], id: string, parts: Point[][], placement?: ImagePlacement,
  duplicate: (second: LayerEntry, first: LayerEntry) => LayerEntry = copyLayerEntry,
) {
  if (parts.length !== 2) return entries;
  return replacePanel(entries, id, (frame, group) => {
    const pieces = parts.map((points) => cropFrame(frame, points, placement));
    const [first, second] = pieces.map((part, index) => {
      const piece = { ...part, name: frame.name + " " + (index + 1) };
      return group
        ? { ...group, name: group.name + " " + (index + 1), layers: [piece, ...splitContents(group, pieces, index)] }
        : piece;
    });
    return [first, duplicate(second, first)];
  });
}
