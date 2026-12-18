import { rotate, type Point } from "../geometry";
import type { LayerIndex } from "../layer-index";
import { panelFrame } from "../layer-stack";
import type { FrameLayer, Layer } from "../model";
import { isFrame } from "./contents";
import { framePoint } from "./geometry";
import { panelHit, type PanelMasks } from "./picking";

// Return the painted stack from front to back, independent of which target
// was temporarily raised to let the user drag a selected layer.
export function panelContents(layers: Layer[], masks: PanelMasks, frame: FrameLayer) {
  const members = layers.filter((layer) => masks.get(layer.id)?.parent.frame.id === frame.id).reverse();
  return [...members.filter((item) => item.overflow), ...members.filter((item) => !item.overflow)];
}

// Each group has its own stacking order. Overflow content is always painted
// above the mask, so a drop must never move a layer between the two stacks.
export function panelLayerMoves(members: Layer[], index: LayerIndex, protectedIds: ReadonlySet<string>) {
  const moves = new Map<string, ReadonlySet<string>>();
  const parents = new Set(members.map((item) => index.byId.get(item.id)?.ancestors.at(-1)));
  for (const parent of parents) {
    if (!parent) continue;
    const frame = panelFrame(parent);
    const inside = new Set<string>();
    const outside = new Set<string>();
    for (const entry of parent.layers) {
      if (entry === frame || entry.kind === "group" || protectedIds.has(entry.id)) continue;
      const targets = frame && entry.overflow ? outside : inside;
      targets.add(entry.id);
    }
    for (const targets of [inside, outside]) {
      if (targets.size < 2) continue;
      for (const id of targets) {
        if (!index.immovable.has(id)) moves.set(id, targets);
      }
    }
  }
  return moves;
}

export function layerContainsPoint(layer: Layer, point: Point) {
  if (isFrame(layer) && layer.polygon) {
    return (
      panelHit(
        layer.polygon.map((p) => framePoint(layer, p)),
        point,
        0,
      ) !== "outside"
    );
  }
  const halfWidth = layer.width / 2,
    halfHeight = layer.height / 2;
  const local = rotate({ x: point.x - layer.x - halfWidth, y: point.y - layer.y - halfHeight }, -layer.rotation);
  const x = halfWidth - Math.abs(local.x),
    y = halfHeight - Math.abs(local.y);
  if (x < 0 || y < 0) return false;
  const radius = isFrame(layer) ? Math.min(layer.radius, halfWidth, halfHeight) : 0;
  return !radius || x >= radius || y >= radius || Math.hypot(radius - x, radius - y) <= radius;
}

export function layersAtPoint(frame: FrameLayer, members: Layer[], point: Point) {
  if (frame.hidden) return [];
  const inside = layerContainsPoint(frame, point);
  return members.filter((item) => !item.hidden && (inside || item.overflow) && layerContainsPoint(item, point));
}
