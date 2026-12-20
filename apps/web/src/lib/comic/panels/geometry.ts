import { rotate, type Point } from "../geometry";
import type { FrameLayer, Geometry, ImagePlacement } from "../model";

import { cropOutline, rectangle } from "@my-better-t-app/backend/panel-shapes";
export {
  rectangle,
  shapes,
  cuts,
  validPolygon,
  cutIntersection,
  cutPolygons,
  type Cut,
} from "@my-better-t-app/backend/panel-shapes";

export type FrameGeometry = Geometry & Pick<FrameLayer, "flipX" | "flipY">;

export function framePoint(frame: FrameGeometry, point: Point) {
  const offset = rotate(
    {
      x: (point.x - 0.5) * frame.width * (frame.flipX ? -1 : 1),
      y: (point.y - 0.5) * frame.height * (frame.flipY ? -1 : 1),
    },
    frame.rotation,
  );
  return { x: frame.x + frame.width / 2 + offset.x, y: frame.y + frame.height / 2 + offset.y };
}

export function panelCenter(frame: FrameLayer) {
  const points = frame.polygon ?? rectangle;
  return framePoint(frame, {
    x: points.reduce((n, p) => n + p.x, 0) / points.length,
    y: points.reduce((n, p) => n + p.y, 0) / points.length,
  });
}

export function cropFrame(frame: FrameLayer, points: Point[], placement?: ImagePlacement): FrameLayer {
  const { left, top, w, h, width, height, polygon } = cropOutline(frame, points);
  const center = framePoint(frame, { x: left + w / 2, y: top + h / 2 });
  const cropped = {
    ...frame,
    width,
    height,
    x: center.x - width / 2,
    y: center.y - height / 2,
    radius: 0,
    polygon:
      polygon.length === 4 && polygon.every((p) => [0, 1].includes(p.x) && [0, 1].includes(p.y))
        ? undefined
        : polygon,
  };
  if (cropped.kind === "image" && placement) {
    cropped.imagePlacement = {
      ...placement,
      x: placement.x - left * frame.width,
      y: placement.y - top * frame.height,
    };
  }
  return cropped;
}
