import { rotatedBounds } from "../geometry";
import type { Point } from "../geometry";
import type { Geometry } from "../model";
import { nearbyCandidates, resolveGuide } from "./candidates";
import type { Candidate, GuideTargets, SmartGuide } from "./candidates";
import { anchorPosition, projectBounds } from "./targets";
import type { Axis, Bounds } from "./targets";

const snapDistanceInPixels = 6;
const slopeEpsilon = 0.000001;

type Motion = {
  bounds: Bounds;
  samples: Record<Axis, Bounds>;
  fallback: Geometry;
  apply: (offset: Point, axes: readonly Axis[]) => Geometry;
};

type Constraint = {
  candidate: Candidate;
  normal: Point;
  difference: number;
  offset: Point;
  distance: number;
};

function makeConstraint(
  candidate: Candidate,
  motion: Motion,
  tolerance: number,
): Constraint | undefined {
  const { axis, anchor, position } = candidate;
  const current = anchorPosition(projectBounds(motion.bounds, axis), anchor);
  // Each sample moves the pointer by one page pixel along its axis.
  const normal = {
    x: anchorPosition(projectBounds(motion.samples.x, axis), anchor) - current,
    y: anchorPosition(projectBounds(motion.samples.y, axis), anchor) - current,
  };
  const length = Math.hypot(normal.x, normal.y);
  if (length < slopeEpsilon) return;
  const difference = position - current;
  const distance = Math.abs(difference) / length;
  if (distance > tolerance) return;
  const amount = difference / (length * length);
  return { candidate, normal, difference, distance, offset: { x: normal.x * amount, y: normal.y * amount } };
}

function intersect(first: Constraint, second: Constraint): Point | undefined {
  const a = first.normal;
  const b = second.normal;
  const determinant = a.x * b.y - a.y * b.x;
  if (Math.abs(determinant) < slopeEpsilon) return;
  return {
    x: (first.difference * b.y - second.difference * a.y) / determinant,
    y: (a.x * second.difference - b.x * first.difference) / determinant,
  };
}

function snapGeometry(
  motion: Motion,
  constraints: Constraint[],
  targets: GuideTargets,
  id: string,
  tolerance: number,
) {
  for (const first of constraints) {
    const axis = first.candidate.axis;
    let geometry = motion.apply(first.offset, [axis]);
    let bounds = rotatedBounds(geometry);
    if (!resolveGuide(first.candidate, bounds, targets, id)) continue;

    let second: Constraint | undefined;
    let pairDistance = Infinity;
    for (const other of constraints) {
      if (other.candidate.axis === axis) continue;
      const offset = intersect(first, other);
      if (!offset || Math.max(Math.abs(offset.x), Math.abs(offset.y)) > tolerance) continue;
      const distance = Math.hypot(offset.x, offset.y);
      if (distance >= pairDistance) continue;
      const pairedGeometry = motion.apply(offset, [axis, other.candidate.axis]);
      const pairedBounds = rotatedBounds(pairedGeometry);
      if (
        !resolveGuide(first.candidate, pairedBounds, targets, id) ||
        !resolveGuide(other.candidate, pairedBounds, targets, id)
      ) {
        continue;
      }
      second = other;
      pairDistance = distance;
      geometry = pairedGeometry;
      bounds = pairedBounds;
    }

    const matches = second ? [first.candidate, second.candidate] : [first.candidate];
    return { geometry, bounds, matches };
  }
}

export function solveSnap(motion: Motion, targets: GuideTargets, id: string, scale: number) {
  const tolerance = snapDistanceInPixels / scale;
  const candidates = nearbyCandidates(motion.bounds, targets, id, tolerance);
  const constraints = candidates
    .map((candidate) => makeConstraint(candidate, motion, tolerance))
    .filter((constraint) => constraint !== undefined)
    .sort((a, b) => {
      const distance = a.distance - b.distance;
      if (Math.abs(distance) > slopeEpsilon) return distance;
      if (a.candidate.kind !== b.candidate.kind) return a.candidate.kind === "spacing" ? -1 : 1;
      return a.candidate.proximity - b.candidate.proximity;
    });

  const snap = snapGeometry(motion, constraints, targets, id, tolerance);
  const geometry = snap?.geometry ?? motion.fallback;
  const bounds = snap?.bounds ?? rotatedBounds(geometry);
  const guides: SmartGuide[] = [];
  const groups = new Set<string>();

  // A proportional resize can change both gaps while their shared center stays fixed.
  const centeredSpacing = candidates.filter(({ kind, anchor, axis }) => {
    if (kind !== "spacing" || anchor !== 0.5) return false;
    const size = axis === "x" ? "width" : "height";
    return Object.values(motion.samples).some((sample) =>
      Math.abs(sample[size] - motion.bounds[size]) > slopeEpsilon,
    );
  });
  for (const candidate of [...(snap?.matches ?? []), ...constraints.map((item) => item.candidate), ...centeredSpacing]) {
    const group = `${candidate.kind}-${candidate.axis}`;
    if (groups.has(group)) continue;
    const guide = resolveGuide(candidate, bounds, targets, id);
    if (!guide) continue;
    groups.add(group);
    guides.push(guide);
  }
  return { geometry, guides };
}
