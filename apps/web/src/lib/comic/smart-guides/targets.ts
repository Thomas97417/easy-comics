import { rotatedBounds } from "../geometry";
import type { Point } from "../geometry";
import { layerLocations, panelFrame } from "../layer-stack";
import type { ComicPage, Geometry, Layer, LayerKind } from "../model";

export const axes = ["x", "y"] as const;
export const anchors = [0, 0.5, 1] as const;
export const guideEpsilon = 0.005;
export const snapDistanceInPixels = 6;
export const sizeForAxis = { x: "width", y: "height" } as const;

export type Axis = keyof Point;
export type Anchor = (typeof anchors)[number];
export type Bounds = Omit<Geometry, "rotation">;
export type Range = { from: number; to: number };
export type Projection = { start: number; end: number; crossStart: number; crossEnd: number };
export type GuideItem = Geometry & { id: string; kind: LayerKind | "card"; hidden?: boolean };
export type Reference = Projection & Pick<GuideItem, "id" | "kind"> & { geometry: Geometry };

export function roundGuideValue(value: number) {
  return Number(value.toFixed(3));
}

export function isFrame({ kind }: Pick<Reference, "kind">) {
  return kind === "panel" || kind === "image" || kind === "card";
}

export function projectBounds(bounds: Bounds, axis: Axis): Projection {
  const { x, y, width, height } = bounds;
  return axis === "x"
    ? { start: x, end: x + width, crossStart: y, crossEnd: y + height }
    : { start: y, end: y + height, crossStart: x, crossEnd: x + width };
}

export function anchorPosition({ start, end }: Projection, anchor: Anchor) {
  return start + (end - start) * anchor;
}

export function crossOverlap(...bounds: Projection[]): Range | undefined {
  const from = Math.max(...bounds.map((item) => item.crossStart));
  const to = Math.min(...bounds.map((item) => item.crossEnd));
  if (to > from) return { from, to };
}

export function nearestNeighbors(moving: Projection, layers: Reference[], tolerance = guideEpsilon) {
  let before: Reference | undefined;
  let after: Reference | undefined;
  for (const layer of layers) {
    if (!crossOverlap(moving, layer)) continue;
    if (layer.end <= moving.start + tolerance && (!before || layer.end > before.end))
      before = layer;
    if (layer.start >= moving.end - tolerance && (!after || layer.start < after.start))
      after = layer;
  }
  return { before, after };
}

export function visibleLayerBounds({ width, height, layers }: ComicPage, selection: Layer[]) {
  const moving = new Set(selection.map((layer) => layer.id));
  return layerLocations(layers).flatMap(({ entry: layer, ancestors }) => {
    if (layer.kind === "group" || layer.hidden) return [];
    // A case and its contents move together. Snapping to their old positions
    // would prevent small adjustments, especially with a full-size effect.
    for (const group of ancestors) {
      const frame = panelFrame(group);
      if (frame && frame !== layer && (frame.hidden || moving.has(frame.id))) return [];
    }
    const bounds = rotatedBounds(layer);
    if (
      bounds.x >= width ||
      bounds.y >= height ||
      bounds.x + bounds.width <= 0 ||
      bounds.y + bounds.height <= 0
    ) {
      return [];
    }
    return [{ bounds, layer }];
  });
}
