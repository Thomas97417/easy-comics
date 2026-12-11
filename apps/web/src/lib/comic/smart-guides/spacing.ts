import { anchors, guideEpsilon } from "./targets";
import type { Anchor, Axis, Projection, Range, Reference } from "./targets";

export type SpacingGuide = {
  kind: "spacing";
  axis: Axis;
  position: number;
  gaps: [Range, Range];
  distance: number;
};

export type SpacingTarget = {
  anchor: Anchor;
  position: number;
  first: Reference;
  second: Reference;
};

export function equalSpacingGuide(
  axis: Axis,
  position: number,
  gaps: [Range, Range],
  page: Projection,
): SpacingGuide | undefined {
  const distance = gaps[0].to - gaps[0].from;
  const otherDistance = gaps[1].to - gaps[1].from;
  if (
    distance <= guideEpsilon ||
    otherDistance <= guideEpsilon ||
    Math.abs(distance - otherDistance) > guideEpsilon ||
    gaps[0].from < page.start - guideEpsilon ||
    gaps[1].to > page.end + guideEpsilon
  ) {
    return;
  }
  return { kind: "spacing", axis, position, gaps, distance: (distance + otherDistance) / 2 };
}

export function spacingTargets(layers: Reference[], page: Projection) {
  const targets: SpacingTarget[] = [];
  const ordered = [...layers].sort((a, b) => a.start - b.start);

  for (const [layerIndex, first] of ordered.entries()) {
    for (let next = layerIndex + 1; next < ordered.length; next++) {
      const second = ordered[next];
      const gap = second.start - first.end;
      if (
        gap <= guideEpsilon ||
        Math.min(first.crossEnd, second.crossEnd, page.crossEnd) <=
          Math.max(first.crossStart, second.crossStart, page.crossStart)
      ) {
        continue;
      }

      const positions = [second.end + gap, (first.end + second.start) / 2, first.start - gap];
      for (const [index, anchor] of anchors.entries()) {
        const position = positions[index];
        if (position >= page.start && position <= page.end) {
          targets.push({ anchor, position, first, second });
        }
      }
    }
  }
  return targets;
}

export function measureSpacing(
  axis: Axis,
  { anchor, first, second }: SpacingTarget,
  moving: Projection,
  layers: Reference[],
  page: Projection,
  layerId: string,
): SpacingGuide | undefined {
  const row = [first, second];
  const insertion = anchor === 0 ? 2 : anchor === 0.5 ? 1 : 0;
  const [left, middle, right] = [...row.slice(0, insertion), moving, ...row.slice(insertion)];
  const crossStart = Math.max(left.crossStart, middle.crossStart, right.crossStart, page.crossStart);
  const crossEnd = Math.min(left.crossEnd, middle.crossEnd, right.crossEnd, page.crossEnd);
  if (crossEnd <= crossStart) return;

  const gaps: [Range, Range] = [
    { from: left.end, to: middle.start },
    { from: middle.end, to: right.start },
  ];
  const position = (crossStart + crossEnd) / 2;
  const guide = equalSpacingGuide(axis, position, gaps, page);
  if (!guide) return;

  const adjacent = [[left, middle], [middle, right]];
  const occupied = layers.some((layer) => {
    if (
      layer.id === layerId ||
      layer.id === first.id ||
      layer.id === second.id ||
      layer.crossStart >= position ||
      layer.crossEnd <= position
    ) {
      return false;
    }

    return gaps.some(({ from, to }, index) => {
      const [before, after] = adjacent[index];
      const coversBoth = layer.start <= before.start && layer.end >= after.end;
      return !coversBoth && layer.start < to - guideEpsilon && layer.end > from + guideEpsilon;
    });
  });
  if (occupied) return;

  return guide;
}
