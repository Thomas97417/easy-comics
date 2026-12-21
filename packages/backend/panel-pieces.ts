import { framePoint, rotatedBounds, type FrameGeometry, type Geometry } from "./geometry";
import { cropOutline, rectangle, type Cut } from "./panel-shapes";

export function panelCenter(frame: FrameGeometry & { polygon?: Cut["from"][] }) {
  const points = frame.polygon ?? rectangle;
  return framePoint(frame, {
    x: points.reduce((n, p) => n + p.x, 0) / points.length,
    y: points.reduce((n, p) => n + p.y, 0) / points.length,
  });
}

export function cropPiece(frame: FrameGeometry, points: Cut["from"][]) {
  const { left, top, w, h, width, height, polygon } = cropOutline(frame, points);
  const center = framePoint(frame, { x: left + w / 2, y: top + h / 2 });
  return {
    left, top,
    width,
    height,
    x: center.x - width / 2,
    y: center.y - height / 2,
    polygon:
      polygon.length === 4 && polygon.every((p) => [0, 1].includes(p.x) && [0, 1].includes(p.y))
        ? undefined
        : polygon,
  };
}

export function pieceIndexes(boxes: ReturnType<typeof rotatedBounds>[], layer: Geometry & { overflow?: boolean }) {
  const rect = rotatedBounds(layer);
  const overlap = boxes.map(
    (box) =>
      Math.max(0, Math.min(box.x + box.width, rect.x + rect.width) - Math.max(box.x, rect.x)) *
      Math.max(0, Math.min(box.y + box.height, rect.y + rect.height) - Math.max(box.y, rect.y)),
  );
  const largest = Math.max(...overlap);
  if (layer.overflow || !largest) return [overlap.indexOf(largest)];
  return overlap.flatMap((area, i) => area > 0 ? [i] : []);
}
