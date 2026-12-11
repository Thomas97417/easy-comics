import { rotatedBounds } from "../geometry";
import type { Point } from "../geometry";
import { flattenLayers } from "../layer-stack";
import type { ComicPage, Geometry, LayerKind } from "../model";

export const axes = ["x", "y"] as const;
export const anchors = [0, 0.5, 1] as const;
export const guideEpsilon = 0.005;

export type Axis = keyof Point;
export type Anchor = (typeof anchors)[number];
export type Bounds = Omit<Geometry, "rotation">;
export type Range = { from: number; to: number };
export type Projection = { start: number; end: number; crossStart: number; crossEnd: number };
export type Reference = Projection & { id: string; kind: LayerKind };

export function projectBounds(bounds: Bounds, axis: Axis): Projection {
  const { x, y, width, height } = bounds;
  return axis === "x"
    ? { start: x, end: x + width, crossStart: y, crossEnd: y + height }
    : { start: y, end: y + height, crossStart: x, crossEnd: x + width };
}

export function anchorPosition({ start, end }: Projection, anchor: Anchor) {
  return start + (end - start) * anchor;
}

export function visibleLayerBounds({ width, height, layers }: ComicPage) {
  return flattenLayers(layers).flatMap((layer) => {
    if (layer.hidden) return [];
    const bounds = rotatedBounds(layer);
    if (
      bounds.x >= width ||
      bounds.y >= height ||
      bounds.x + bounds.width <= 0 ||
      bounds.y + bounds.height <= 0
    ) {
      return [];
    }
    return [{ ...bounds, id: layer.id, kind: layer.kind }];
  });
}
