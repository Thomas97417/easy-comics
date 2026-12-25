import { rotatedBounds } from "../geometry";
import type { Geometry } from "../model";
import type { GuideItem } from "./targets";

export function selectionGeometry(layers: GuideItem[]): Geometry | undefined {
  const visible = layers.filter((layer) => !layer.hidden);
  if (visible.length < 2) return visible[0];

  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const layer of visible) {
    const { x, y, width, height } = rotatedBounds(layer);
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top, rotation: 0 };
}
