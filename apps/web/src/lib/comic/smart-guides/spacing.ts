import { anchors, crossOverlap, guideEpsilon, isFrame } from "./targets";
import type { Anchor, Axis, Projection, Range, Reference } from "./targets";

export type Measurement = Range & { position: number };

export type SpacingGuide = {
  kind: "spacing";
  axis: Axis;
  gaps: Measurement[];
  distance?: number;
};

type Neighbors = { first: Reference; second: Reference };
export type SpacingTarget = Neighbors & { anchor: Anchor; position: number };
export type Gutter = Neighbors & { cross: Range; distance: number };

export function visibleMeasurement({ from, to, position }: Measurement, page: Projection) {
  return (
    to - from > guideEpsilon &&
    from >= page.start - guideEpsilon &&
    to <= page.end + guideEpsilon &&
    position >= page.crossStart && position <= page.crossEnd
  );
}

export function equalSpacingGuide(
  axis: Axis,
  gaps: [Measurement, Measurement],
  page: Projection,
): SpacingGuide | undefined {
  const distance = gaps[0].to - gaps[0].from;
  const otherDistance = gaps[1].to - gaps[1].from;
  if (
    Math.abs(distance - otherDistance) > guideEpsilon ||
    !gaps.every((gap) => visibleMeasurement(gap, page))
  ) {
    return;
  }
  return { kind: "spacing", axis, gaps, distance: (distance + otherDistance) / 2 };
}

export function spacingTargets(layers: Reference[], page: Projection) {
  const spacing: SpacingTarget[] = [];
  const gutters: Gutter[] = [];
  const ordered = [...layers].sort((a, b) => a.start - b.start);

  for (const [layerIndex, first] of ordered.entries()) {
    for (let next = layerIndex + 1; next < ordered.length; next++) {
      const second = ordered[next];
      const gap = second.start - first.end;
      if (gap <= guideEpsilon) continue;
      const cross = crossOverlap(first, second, page);
      if (!cross) continue;

      const positions = [second.end + gap, (first.end + second.start) / 2, first.start - gap];
      for (const [index, anchor] of anchors.entries()) {
        const position = positions[index];
        if (position >= page.start && position <= page.end) {
          spacing.push({ anchor, position, first, second });
        }
      }
      if (isFrame(first) && isFrame(second) && first.end >= page.start && second.start <= page.end) {
        gutters.push({ first, second, cross, distance: gap });
      }
    }
  }
  return { spacing, gutters };
}

export function gapIsClear(
  { from, to, position }: Measurement,
  before: Projection,
  after: Projection,
  layers: Reference[],
) {
  return !layers.some((layer) => {
    const coversBoth = layer.start <= before.start && layer.end >= after.end;
    return (
      !coversBoth &&
      layer.crossStart < position && layer.crossEnd > position &&
      layer.start < to - guideEpsilon && layer.end > from + guideEpsilon
    );
  });
}

export function measureSpacing(
  axis: Axis,
  { anchor, first, second }: SpacingTarget,
  moving: Projection,
  layers: Reference[],
  page: Projection,
): SpacingGuide | undefined {
  const row = [first, second];
  const insertion = anchor === 0 ? 2 : anchor === 0.5 ? 1 : 0;
  const [left, middle, right] = [...row.slice(0, insertion), moving, ...row.slice(insertion)];
  const cross = crossOverlap(left, middle, right, page);
  if (!cross) return;
  const position = (cross.from + cross.to) / 2;

  const gaps: [Measurement, Measurement] = [
    { from: left.end, to: middle.start, position },
    { from: middle.end, to: right.start, position },
  ];
  const guide = equalSpacingGuide(axis, gaps, page);
  if (!guide) return;
  if (!gapIsClear(gaps[0], left, middle, layers) || !gapIsClear(gaps[1], middle, right, layers))
    return;

  return guide;
}
