import { canMoveLocation, copyLayerEntry, layerLocation, layerLocations, panelFrame, updateLayerContainer } from "../layer-stack";
import type { FrameLayer, ImagePlacement, LayerEntry, LayerGroup } from "../model";
import { pieceIndexes } from "@my-better-t-app/backend/panel-pieces";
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

// Content crossing a cut keeps its original position under each mask. A layer that
// is allowed outside a panel must stay unique, even when crossing the gutter.
function splitContents(group: LayerGroup, pieces: FrameLayer[]) {
  const boxes = pieces.map(rotatedBounds);
  const contents = pieces.map((): LayerEntry[] => []);
  for (const layer of group.layers.slice(1)) {
    if (layer.kind === "group") {
      for (const stack of contents) stack.push(layer);
      continue;
    }
    for (const index of pieceIndexes(boxes, layer)) contents[index].push(layer);
  }
  return contents;
}

export function cutGroup(entries: LayerEntry[], id: string) {
  const names = new Set(layerLocations(entries).map(({ entry }) => entry.name));
  let number = 1;
  while (names.has(`Découpe ${number}`)) number++;
  return { id, name: `Découpe ${number}` };
}

export function splitPanel(
  entries: LayerEntry[], id: string, parts: Point[][], placement?: ImagePlacement,
  { duplicate = copyLayerEntry, group: wrapper }: {
    duplicate?: (second: LayerEntry, first: LayerEntry) => LayerEntry;
    group?: Pick<LayerGroup, "id" | "name">;
  } = {},
) {
  if (parts.length < 2) return entries;
  return replacePanel(entries, id, (frame, group) => {
    const pieces = parts.map((points) => cropFrame(frame, points, placement));
    const contents = group && splitContents(group, pieces);
    const [first, ...others] = pieces.map((part, index) => {
      const piece = { ...part, name: frame.name + " " + (index + 1) };
      return group && contents
        ? { ...group, name: group.name + " " + (index + 1), layers: [piece, ...contents[index]] }
        : piece;
    });
    const layers = [first, ...others.map((other) => duplicate(other, first))];
    return wrapper ? [{ kind: "group", ...wrapper, locked: false, layers }] : layers;
  });
}
