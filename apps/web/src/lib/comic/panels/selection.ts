import { rotate, type Point } from "../geometry";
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

function contains(layer: Layer, point: Point) {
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
  const inside = contains(frame, point);
  return members.filter((item) => !item.hidden && (inside || item.overflow) && contains(item, point));
}
