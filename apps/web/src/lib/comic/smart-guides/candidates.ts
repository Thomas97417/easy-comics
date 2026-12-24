import { nearbyDimensions } from "./dimensions";
import type { DimensionCandidate, DimensionGuide } from "./dimensions";
import { measureGutter, nearbyGutters } from "./gutters";
import type { GutterCandidate } from "./gutters";
import type { Geometry } from "../model";
import { marginTarget, measureMargins } from "./margins";
import type { MarginTarget } from "./margins";
import { measureSpacing } from "./spacing";
import type { Gutter, SpacingGuide, SpacingTarget } from "./spacing";
import { anchorPosition, anchors, axes, guideEpsilon, projectBounds, sizeForAxis } from "./targets";
import type { Anchor, Axis, Bounds, Projection, Range, Reference } from "./targets";

type AlignmentGuide = Range & { kind: "alignment"; axis: Axis; position: number };
export type SmartGuide = AlignmentGuide | SpacingGuide | DimensionGuide;

type AxisTargets = {
  page: Projection;
  snapToPage: boolean;
  inset: number;
  layers: Reference[];
  spacing: SpacingTarget[];
  gutters: Gutter[];
};
export type GuideTargets = Record<Axis, AxisTargets>;

type GuideAnchor = { axis: Axis; anchor: Anchor; position: number; proximity: number };
export type Candidate = DimensionCandidate | GutterCandidate |
  (GuideAnchor & (
    | { kind: "alignment"; reference: Projection }
    | { kind: "spacing"; target: SpacingTarget }
    | { kind: "spacing"; margin: MarginTarget }
  ));

export type GuideGeometry = { bounds: Bounds; geometry: Geometry };

export function excludeLayers(targets: GuideTargets, excluded: ReadonlySet<string>): GuideTargets {
  const along = (axis: Axis) => ({
    ...targets[axis],
    layers: targets[axis].layers.filter((layer) => !excluded.has(layer.id)),
  });
  return { x: along("x"), y: along("y") };
}

export function nearbyCandidates(
  { bounds, geometry }: GuideGeometry,
  targets: GuideTargets,
  excluded: ReadonlySet<string>,
  tolerance: number,
  matchDimensions: boolean,
  matchGutters: boolean,
) {
  const candidates: Candidate[] = [];

  for (const axis of axes) {
    const moving = projectBounds(bounds, axis);
    const { page, snapToPage, inset, layers, spacing, gutters } = targets[axis];
    if (inset > 0) {
      for (const anchor of [0, 1] as const) {
        const position = anchor === 0 ? page.start + inset : page.end - inset;
        if (Math.abs(position - anchorPosition(moving, anchor)) <= tolerance)
          candidates.push({ kind: "alignment", axis, anchor, position, reference: page, proximity: 0 });
      }
    }
    const references = snapToPage ? [page, ...layers] : layers;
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

    const margin = marginTarget(moving, layers, tolerance);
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
        excluded.has(first.id) ||
        excluded.has(second.id) ||
        Math.abs(position - anchorPosition(moving, anchor)) > tolerance
      ) {
        continue;
      }
      const proximity = Math.max(first.start - moving.end, moving.start - second.end, 0);
      candidates.push({ kind: "spacing", axis, anchor, position, target, proximity });
    }

    if (matchGutters)
      candidates.push(...nearbyGutters(axis, moving, layers, gutters, page, excluded, tolerance));
    if (matchDimensions)
      candidates.push(...nearbyDimensions(axis, moving, geometry, layers, tolerance));
  }
  return candidates;
}

export function guideCoordinate(candidate: Candidate, { bounds, geometry }: GuideGeometry) {
  if (candidate.kind === "dimension") return geometry[sizeForAxis[candidate.axis]];
  return anchorPosition(projectBounds(bounds, candidate.axis), candidate.anchor);
}

export function resolveGuide(
  candidate: Candidate,
  pose: GuideGeometry,
  targets: GuideTargets,
): SmartGuide | undefined {
  const { axis, position } = candidate;
  if (Math.abs(guideCoordinate(candidate, pose) - position) > guideEpsilon) return;

  if (candidate.kind === "dimension")
    return { kind: "dimension", axis, frames: [candidate.reference, pose.geometry] };

  const moving = projectBounds(pose.bounds, axis);

  if (candidate.kind === "spacing") {
    const { page, layers } = targets[axis];
    if ("margin" in candidate)
      return measureMargins(axis, candidate.margin, moving, layers, page);
    if ("gutter" in candidate) return measureGutter(candidate, moving, layers, page);
    return measureSpacing(axis, candidate.target, moving, layers, page);
  }

  return {
    kind: "alignment",
    axis,
    position,
    from: Math.min(candidate.reference.crossStart, moving.crossStart),
    to: Math.max(candidate.reference.crossEnd, moving.crossEnd),
  };
}
