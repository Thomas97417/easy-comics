import { rotatedBounds } from "./geometry";
import type { Point } from "./geometry";
import type { ComicPage, Layer } from "./model";

const snapDistance = 6;
const axes = ["x", "y"] as const;
const dimensions = { x: "width", y: "height" } as const;

type Axis = keyof Point;
type Bounds = ReturnType<typeof rotatedBounds>;
export type AlignmentGuide = { axis: Axis; position: number; from: number; to: number };
type Target = Omit<AlignmentGuide, "axis"> & { layerId?: string };
type Targets = Record<Axis, Target[]>;

function anchors(start: number, size: number) {
  return [start, start + size / 2, start + size];
}

function addTargets(targets: Targets, bounds: Bounds, page: Bounds, layerId?: string) {
  for (const axis of axes) {
    const other = axis === "x" ? "y" : "x";
    const from = bounds[other];
    const to = from + bounds[dimensions[other]];
    for (const position of anchors(bounds[axis], bounds[dimensions[axis]])) {
      if (position >= 0 && position <= page[dimensions[axis]]) {
        targets[axis].push({ position, from, to, layerId });
      }
    }
  }
}

export function alignmentTargets({ width, height, layers }: ComicPage): Targets {
  const page = { x: 0, y: 0, width, height };
  const targets: Targets = { x: [], y: [] };
  addTargets(targets, page, page);
  for (const layer of layers) {
    if (layer.hidden) continue;
    const bounds = rotatedBounds(layer);
    if (
      bounds.x >= width ||
      bounds.y >= height ||
      bounds.x + bounds.width <= 0 ||
      bounds.y + bounds.height <= 0
    ) continue;
    addTargets(targets, bounds, page, layer.id);
  }
  return targets;
}

function nearestAlignment(
  axis: Axis,
  position: Point,
  bounds: Bounds,
  targets: Target[],
  layerId: string,
  tolerance: number,
) {
  const other = axis === "x" ? "y" : "x";
  const from = position[other] + bounds[other];
  const to = from + bounds[dimensions[other]];
  const offsets = anchors(bounds[axis], bounds[dimensions[axis]]);
  let nearest: { position: number; target: Target } | undefined;
  let nearestDistance = tolerance;
  let nearestGap = Infinity;

  for (const target of targets) {
    if (target.layerId === layerId) continue;
    const gap = Math.max(target.from - to, from - target.to, 0);
    for (const offset of offsets) {
      const aligned = target.position - offset;
      const distance = Math.abs(aligned - position[axis]);
      if (distance > nearestDistance || (distance === nearestDistance && gap >= nearestGap))
        continue;
      nearest = { position: aligned, target };
      nearestDistance = distance;
      nearestGap = gap;
    }
  }
  return nearest;
}

export function snapLayerPosition(layer: Layer, position: Point, targets: Targets, scale: number) {
  const bounds = rotatedBounds({ ...layer, x: 0, y: 0 });
  const tolerance = snapDistance / scale;
  const matches = {
    x: nearestAlignment("x", position, bounds, targets.x, layer.id, tolerance),
    y: nearestAlignment("y", position, bounds, targets.y, layer.id, tolerance),
  };
  const snapped = { x: Math.round(position.x), y: Math.round(position.y) };
  for (const axis of axes) {
    const match = matches[axis];
    if (match) snapped[axis] = Number(match.position.toFixed(3));
  }

  const guides: AlignmentGuide[] = [];
  for (const axis of axes) {
    const match = matches[axis];
    if (!match) continue;
    const { position, from, to } = match.target;
    const other = axis === "x" ? "y" : "x";
    const start = snapped[other] + bounds[other];
    guides.push({
      axis,
      position,
      from: Math.min(from, start),
      to: Math.max(to, start + bounds[dimensions[other]]),
    });
  }
  return { position: snapped, guides };
}
