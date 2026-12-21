export { framePoint, type FrameGeometry } from "@my-better-t-app/backend/geometry";
import type { Point } from "../geometry";
import type { FrameLayer, ImagePlacement } from "../model";

import { cropPiece } from "@my-better-t-app/backend/panel-pieces";
export { panelCenter } from "@my-better-t-app/backend/panel-pieces";
export {
  rectangle,
  shapes,
  cuts,
  validPolygon,
  cutIntersection,
  cutPolygons,
  type Cut,
} from "@my-better-t-app/backend/panel-shapes";

export function cropFrame(frame: FrameLayer, points: Point[], placement?: ImagePlacement): FrameLayer {
  const { left, top, ...piece } = cropPiece(frame, points);
  const cropped = { ...frame, ...piece, radius: 0 };
  if (cropped.kind === "image" && placement) {
    cropped.imagePlacement = {
      ...placement,
      x: placement.x - left * frame.width,
      y: placement.y - top * frame.height,
    };
  }
  return cropped;
}
