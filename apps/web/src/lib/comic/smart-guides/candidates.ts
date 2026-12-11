import { marginTarget, measureMargins } from "./margins";
import type { MarginTarget } from "./margins";
import { measureSpacing } from "./spacing";
import type { SpacingGuide, SpacingTarget } from "./spacing";
import { anchorPosition, anchors, axes, guideEpsilon, projectBounds } from "./targets";
import type { Anchor, Axis, Bounds, Projection, Range, Reference } from "./targets";

export type AlignmentGuide = Range & { kind: "alignment"; axis: Axis; position: number };
export type SmartGuide = AlignmentGuide | SpacingGuide;

type AxisTargets = { page: Projection; layers: Reference[]; spacing: SpacingTarget[] };
export type GuideTargets = Record<Axis, AxisTargets>;

type GuideAnchor = { axis: Axis; anchor: Anchor; position: number; proximity: number };
export type Candidate = GuideAnchor &
  (
    | { kind: "alignment"; reference: Projection }
    | { kind: "spacing"; target: SpacingTarget }
    | { kind: "spacing"; margin: MarginTarget }
  );

export function nearbyCandidates(
  bounds: Bounds,
  targets: GuideTargets,
  id: string,
  tolerance: number,
) {
  const candidates: Candidate[] = [];

  for (const axis of axes) {
    const moving = projectBounds(bounds, axis);
    const { page, layers, spacing } = targets[axis];
    const references = [page, ...layers.filter((layer) => layer.id !== id)];
    for (const reference of references) {
      const proximity = Math.max(
        reference.crossStart - moving.crossEnd,
        moving.crossStart - reference.crossEnd,
        0,
      );
      for (const target of anchors) {
        const position = anchorPosition(reference, target);
        if (position < page.start || position > page.end) continue;
        for (const anchor of anchors) {
          if (Math.abs(position - anchorPosition(moving, anchor)) <= tolerance) {
            candidates.push({ kind: "alignment", axis, anchor, position, reference, proximity });
          }
        }
      }
    }

    const margin = marginTarget(moving, layers, id, tolerance);
    if (margin && Math.abs(margin.position - anchorPosition(moving, margin.anchor)) <= tolerance) {
      candidates.push({
        kind: "spacing",
        axis,
        anchor: margin.anchor,
        position: margin.position,
        margin,
        proximity: 0,
      });
    }

    for (const target of spacing) {
      const { anchor, position, first, second } = target;
      if (
        first.id === id ||
        second.id === id ||
        Math.abs(position - anchorPosition(moving, anchor)) > tolerance
      ) {
        continue;
      }
      const proximity = Math.max(first.start - moving.end, moving.start - second.end, 0);
      candidates.push({ kind: "spacing", axis, anchor, position, target, proximity });
    }
  }
  return candidates;
}

export function resolveGuide(
  candidate: Candidate,
  bounds: Bounds,
  targets: GuideTargets,
  id: string,
): SmartGuide | undefined {
  const { axis, anchor, position } = candidate;
  const moving = projectBounds(bounds, axis);
  if (Math.abs(anchorPosition(moving, anchor) - position) > guideEpsilon) return;

  if (candidate.kind === "spacing") {
    const { page, layers } = targets[axis];
    if ("margin" in candidate)
      return measureMargins(axis, candidate.margin, moving, layers, page, id);
    return measureSpacing(axis, candidate.target, moving, layers, page, id);
  }

  return {
    kind: "alignment",
    axis,
    position,
    from: Math.min(candidate.reference.crossStart, moving.crossStart),
    to: Math.max(candidate.reference.crossEnd, moving.crossEnd),
  };
}
