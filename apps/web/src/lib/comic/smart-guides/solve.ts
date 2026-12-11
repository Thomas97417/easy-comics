import { rotatedBounds } from "../geometry";
import type { Point } from "../geometry";
import type { Geometry } from "../model";
import { excludeLayers, guideCoordinate, nearbyCandidates, resolveGuide } from "./candidates";
import type { Candidate, GuideGeometry, GuideTargets, SmartGuide } from "./candidates";
import { sizeForAxis, snapDistanceInPixels } from "./targets";
import type { Axis } from "./targets";

const slopeEpsilon = 0.000001;

type Motion = {
  proposed: Geometry;
  samples: Record<Axis, Geometry>;
  fallback: Geometry;
  matchDimensions?: boolean;
  matchGutters: boolean;
  apply: (offset: Point, axes: readonly Axis[]) => Geometry;
};

type Constraint = {
  candidate: Candidate;
  normal: Point;
  difference: number;
  offset: Point;
  distance: number;
};

function guideGeometry(geometry: Geometry): GuideGeometry {
  return { geometry, bounds: rotatedBounds(geometry) };
}

function makeConstraint(
  candidate: Candidate,
  proposed: GuideGeometry,
  samples: Record<Axis, GuideGeometry>,
  tolerance: number,
): Constraint | undefined {
  const current = guideCoordinate(candidate, proposed);
  // Each sample moves the pointer by one page pixel along its axis.
  const normal = {
    x: guideCoordinate(candidate, samples.x) - current,
    y: guideCoordinate(candidate, samples.y) - current,
  };
  const length = Math.hypot(normal.x, normal.y);
  if (length < slopeEpsilon) return;
  const difference = candidate.position - current;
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
  tolerance: number,
) {
  for (const first of constraints) {
    const axis = first.candidate.axis;
    let pose = guideGeometry(motion.apply(first.offset, [axis]));
    if (!resolveGuide(first.candidate, pose, targets)) continue;

    let second: Constraint | undefined;
    let pairDistance = Infinity;
    for (const other of constraints) {
      if (other.candidate.axis === axis) continue;
      const offset = intersect(first, other);
      if (!offset || Math.max(Math.abs(offset.x), Math.abs(offset.y)) > tolerance) continue;
      const distance = Math.hypot(offset.x, offset.y);
      if (distance >= pairDistance) continue;
      const pairedPose = guideGeometry(motion.apply(offset, [axis, other.candidate.axis]));
      if (
        !resolveGuide(first.candidate, pairedPose, targets) ||
        !resolveGuide(other.candidate, pairedPose, targets)
      ) {
        continue;
      }
      second = other;
      pairDistance = distance;
      pose = pairedPose;
    }

    const matches = second ? [first.candidate, second.candidate] : [first.candidate];
    return { pose, matches };
  }
}

export function solveSnap(
  motion: Motion,
  scene: GuideTargets,
  excluded: ReadonlySet<string>,
  scale: number,
) {
  const tolerance = snapDistanceInPixels / scale;
  const targets = excludeLayers(scene, excluded);
  const proposed = guideGeometry(motion.proposed);
  const samples = { x: guideGeometry(motion.samples.x), y: guideGeometry(motion.samples.y) };
  const candidates = nearbyCandidates(
    proposed, targets, excluded, tolerance, !!motion.matchDimensions, motion.matchGutters,
  );
  const constraints = candidates
    .map((candidate) => makeConstraint(candidate, proposed, samples, tolerance))
    .filter((constraint) => constraint !== undefined)
    .sort((a, b) => {
      const distance = a.distance - b.distance;
      if (Math.abs(distance) > slopeEpsilon) return distance;
      const alignment = Number(a.candidate.kind === "alignment") - Number(b.candidate.kind === "alignment");
      return alignment || a.candidate.proximity - b.candidate.proximity;
    });

  const snap = snapGeometry(motion, constraints, targets, tolerance);
  const pose = snap?.pose ?? guideGeometry(motion.fallback);
  const guides: SmartGuide[] = [];
  const groups = new Set<string>();

  // A proportional resize can change both gaps while their shared center stays fixed.
  const centeredSpacing = candidates.filter((candidate) => {
    if (candidate.kind !== "spacing" || candidate.anchor !== 0.5) return false;
    const size = sizeForAxis[candidate.axis];
    return Object.values(samples).some(({ bounds }) =>
      Math.abs(bounds[size] - proposed.bounds[size]) > slopeEpsilon,
    );
  });
  for (const candidate of [...(snap?.matches ?? []), ...constraints.map((item) => item.candidate), ...centeredSpacing]) {
    const group = `${candidate.kind}-${candidate.axis}`;
    if (groups.has(group)) continue;
    const guide = resolveGuide(candidate, pose, targets);
    if (!guide) continue;
    groups.add(group);
    guides.push(guide);
  }
  return { geometry: pose.geometry, guides };
}
