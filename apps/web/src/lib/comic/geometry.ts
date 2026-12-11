import type { Geometry } from "./model";

type Point = { x: number; y: number };
export type Corner = { x: -1 | 1; y: -1 | 1 };

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeAngle(value: number) {
  return (((value % 360) + 540) % 360) - 180;
}

function rotate(point: Point, angle: number): Point {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

export function resizeFromCorner(
  bounds: Geometry,
  delta: Point,
  corner: Corner,
  keepAspect: boolean,
) {
  const local = rotate(delta, -bounds.rotation);
  const dw = local.x * corner.x;
  const dh = local.y * corner.y;
  let width = clamp(Math.round(bounds.width + dw), 8, 8000);
  let height = clamp(Math.round(bounds.height + dh), 8, 8000);
  if (keepAspect) {
    const change =
      (dw * bounds.width + dh * bounds.height) / (bounds.width ** 2 + bounds.height ** 2);
    const scale = clamp(
      1 + change,
      Math.min(1, 8 / Math.min(bounds.width, bounds.height)),
      8000 / Math.max(bounds.width, bounds.height),
    );
    width = Math.max(1, Math.round(bounds.width * scale));
    height = Math.max(1, Math.round(bounds.height * scale));
  }
  const centerDelta = rotate(
    {
      x: (corner.x * (width - bounds.width)) / 2,
      y: (corner.y * (height - bounds.height)) / 2,
    },
    bounds.rotation,
  );
  return {
    x: Math.round(bounds.x + (bounds.width - width) / 2 + centerDelta.x),
    y: Math.round(bounds.y + (bounds.height - height) / 2 + centerDelta.y),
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
  const { x: cos, y: sin } = rotate({ x: 1, y: 0 }, layer.rotation);
  const width = Math.abs(cos) * layer.width + Math.abs(sin) * layer.height;
  const height = Math.abs(sin) * layer.width + Math.abs(cos) * layer.height;
  if (axis === "x")
    return { x: Math.round((page.width - width) * fraction + (width - layer.width) / 2) };
  return { y: Math.round((page.height - height) * fraction + (height - layer.height) / 2) };
}
