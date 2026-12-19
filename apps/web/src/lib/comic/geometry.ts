import type { Geometry, Layer } from "./model";

export type Point = { x: number; y: number };
export type ResizeHandle = { x: -1 | 1; y: -1 | 0 | 1 } | { x: 0; y: -1 | 1 };

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function distanceToSegmentSquared(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const x = point.x - a.x, y = point.y - a.y;
  const t = clamp((x * dx + y * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return (x - t * dx) ** 2 + (y - t * dy) ** 2;
}

export function normalizeAngle(value: number) {
  return (((value % 360) + 540) % 360) - 180;
}

export function rotate(point: Point, angle: number): Point {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

export function scaleFromHandle(
  bounds: Pick<Geometry, "width" | "height">,
  delta: Point,
  handle: ResizeHandle,
) {
  const width = handle.x * bounds.width;
  const height = handle.y * bounds.height;
  return 1 + (delta.x * width + delta.y * height) / (width ** 2 + height ** 2);
}

export function resizeFromHandle(
  bounds: Geometry,
  delta: Point,
  handle: ResizeHandle,
  keepAspect: boolean,
  precision: "whole" | "fractional" = "whole",
) {
  const round = precision === "whole" ? Math.round : (value: number) => value;
  const local = rotate(delta, -bounds.rotation);
  let { width, height } = bounds;
  if (keepAspect) {
    const scale = clamp(
      scaleFromHandle(bounds, local, handle),
      Math.min(1, 8 / Math.min(bounds.width, bounds.height)),
      8000 / Math.max(bounds.width, bounds.height),
    );
    width = Math.max(1, round(bounds.width * scale));
    height = Math.max(1, round(bounds.height * scale));
  } else {
    if (handle.x) width = clamp(round(width + local.x * handle.x), Math.min(8, width), 8000);
    if (handle.y) height = clamp(round(height + local.y * handle.y), Math.min(8, height), 8000);
  }
  const { x, y } = resizeFromSize(bounds, handle, { width, height });
  return { x: round(x), y: round(y), width, height };
}

export function resizeFromSize(
  bounds: Geometry,
  handle: ResizeHandle,
  { width, height }: Pick<Geometry, "width" | "height">,
) {
  const centerDelta = rotate(
    {
      x: (handle.x * (width - bounds.width)) / 2,
      y: (handle.y * (height - bounds.height)) / 2,
    },
    bounds.rotation,
  );
  return {
    x: bounds.x + (bounds.width - width) / 2 + centerDelta.x,
    y: bounds.y + (bounds.height - height) / 2 + centerDelta.y,
    width,
    height,
  };
}

export function rotatedBounds(layer: Geometry) {
  const { x: cos, y: sin } = rotate({ x: 1, y: 0 }, layer.rotation);
  const width = Math.abs(cos) * layer.width + Math.abs(sin) * layer.height;
  const height = Math.abs(sin) * layer.width + Math.abs(cos) * layer.height;
  return {
    x: layer.x + (layer.width - width) / 2,
    y: layer.y + (layer.height - height) / 2,
    width,
    height,
  };
}

export function alignToPage(
  layer: Geometry,
  page: { width: number; height: number },
  axis: "x" | "y",
  fraction: number,
) {
  const { width, height } = rotatedBounds(layer);
  if (axis === "x")
    return { x: Math.round((page.width - width) * fraction + (width - layer.width) / 2) };
  return { y: Math.round((page.height - height) * fraction + (height - layer.height) / 2) };
}

export function unionBounds(boxes: Omit<Geometry, "rotation">[]) {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - x;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) - y;
  return { x, y, width, height };
}

export function reflect(layer: Layer, point: Point): Point {
  return { x: layer.flipX ? -point.x : point.x, y: layer.flipY ? -point.y : point.y };
}

export function selectionBounds(layer: Layer, box: Omit<Geometry, "rotation">): Geometry {
  const center = { x: layer.width / 2, y: layer.height / 2 };
  const offset = reflect(layer, {
    x: box.x + box.width / 2 - center.x,
    y: box.y + box.height / 2 - center.y,
  });
  const position = rotate(offset, layer.rotation);
  return {
    x: layer.x + center.x + position.x - box.width / 2,
    y: layer.y + center.y + position.y - box.height / 2,
    width: box.width,
    height: box.height,
    rotation: layer.rotation,
  };
}

export function localOffset(layer: Layer, delta: Point) {
  return reflect(layer, rotate(delta, -layer.rotation));
}

export function pointInLayer(layer: Layer, point: Point) {
  const cx = layer.width / 2;
  const cy = layer.height / 2;
  const offset = localOffset(layer, { x: point.x - layer.x - cx, y: point.y - layer.y - cy });
  return { x: cx + offset.x, y: cy + offset.y };
}
