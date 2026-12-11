import type { Geometry } from "../model";
import { isFrame, sizeForAxis } from "./targets";
import type { Axis, Projection, Reference } from "./targets";

export type DimensionGuide = { kind: "dimension"; axis: Axis; frames: [Geometry, Geometry] };

export type DimensionCandidate = {
  kind: "dimension";
  axis: Axis;
  position: number;
  proximity: number;
  reference: Geometry;
};

export function nearbyDimensions(
  axis: Axis,
  moving: Projection,
  geometry: Geometry,
  layers: Reference[],
  tolerance: number,
) {
  const size = sizeForAxis[axis];
  const candidates: DimensionCandidate[] = [];
  for (const layer of layers) {
    if (!isFrame(layer)) continue;
    const position = layer.geometry[size];
    if (Math.abs(geometry[size] - position) > tolerance) continue;
    const proximity = Math.hypot(
      Math.max(moving.start - layer.end, layer.start - moving.end, 0),
      Math.max(moving.crossStart - layer.crossEnd, layer.crossStart - moving.crossEnd, 0),
    );
    candidates.push({ kind: "dimension", axis, position, proximity, reference: layer.geometry });
  }
  return candidates;
}
