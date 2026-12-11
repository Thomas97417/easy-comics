import { equalSpacingGuide, gapIsClear } from "./spacing";
import type { Gutter, Measurement } from "./spacing";
import { anchorPosition, crossOverlap, isFrame, nearestNeighbors } from "./targets";
import type { Axis, Projection, Range, Reference } from "./targets";

export type GutterCandidate = {
  kind: "spacing";
  axis: Axis;
  anchor: 0 | 1;
  position: number;
  proximity: number;
  gutter: Gutter;
  neighbor: Reference;
};

function crossDistance(a: Range, b: Range) {
  return Math.max(a.from - b.to, b.from - a.to);
}

export function nearbyGutters(
  axis: Axis,
  moving: Projection,
  layers: Reference[],
  gutters: Gutter[],
  page: Projection,
  excluded: ReadonlySet<string>,
  tolerance: number,
) {
  const { before, after } = nearestNeighbors(moving, layers.filter(isFrame), tolerance);
  const candidates: GutterCandidate[] = [];

  for (const [anchor, neighbor] of [[0, before], [1, after]] as const) {
    if (!neighbor) continue;
    const cross = crossOverlap(moving, neighbor, page);
    if (!cross) continue;
    const edge = anchorPosition(moving, anchor);
    for (const gutter of gutters) {
      const position = anchor === 0 ? neighbor.end + gutter.distance : neighbor.start - gutter.distance;
      if (Math.abs(edge - position) > tolerance) continue;
      const { first, second } = gutter;
      if (excluded.has(first.id) || excluded.has(second.id) || first === neighbor || second === neighbor)
        continue;

      const distance = crossDistance(cross, gutter.cross);
      if (distance < 0) continue;
      candidates.push({ kind: "spacing", axis, anchor, position, proximity: distance, gutter, neighbor });
    }
  }
  return candidates;
}

export function measureGutter(
  { axis, anchor, gutter, neighbor }: GutterCandidate,
  moving: Projection,
  layers: Reference[],
  page: Projection,
) {
  const cross = crossOverlap(moving, neighbor, page);
  if (!cross || crossDistance(cross, gutter.cross) < 0) return;

  const before = anchor === 0 ? neighbor : moving;
  const after = anchor === 0 ? moving : neighbor;
  const source: Measurement = {
    from: gutter.first.end,
    to: gutter.second.start,
    position: (gutter.cross.from + gutter.cross.to) / 2,
  };
  const current: Measurement = {
    from: before.end,
    to: after.start,
    position: (cross.from + cross.to) / 2,
  };
  if (!gapIsClear(source, gutter.first, gutter.second, layers) || !gapIsClear(current, before, after, layers))
    return;

  return equalSpacingGuide(axis, [source, current], page);
}
