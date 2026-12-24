import { cardLimits } from "@my-better-t-app/backend/story-plan";
import { clamp, resizeFromSize, unionBounds, type Point, type ResizeHandle } from "../geometry";
import { cardBox, cardWidth, type Beat } from "./plan";

export type Camera = Point & { scale: number };
export type Size = { width: number; height: number };

export function transformCard(beat: Beat, delta: Point, handle?: ResizeHandle) {
  if (!handle) return { x: Math.round(beat.x + delta.x), y: Math.round(beat.y + delta.y) };
  const box = cardBox(beat);
  return resizeFromSize({ ...box, rotation: 0 }, handle, {
    width: clamp(Math.round(box.width + delta.x * handle.x), cardLimits.width.min, cardLimits.width.max),
    height: clamp(Math.round(box.height + delta.y * handle.y), cardLimits.height.min, cardLimits.height.max),
  });
}

export function canvasPoint(camera: Camera, bounds: Pick<DOMRect, "left" | "top">, event: Pick<MouseEvent, "clientX" | "clientY">): Point {
  return {
    x: (event.clientX - bounds.left - camera.x) / camera.scale,
    y: (event.clientY - bounds.top - camera.y) / camera.scale,
  };
}

export function frameBeats(beats: Beat[], size: Size): Camera {
  if (!beats.length || !size.width || !size.height) return { x: 0, y: 0, scale: 1 };
  const { x, y, width, height } = unionBounds(beats.map(cardBox));
  const scale = clamp(Math.min((size.width - 80) / width, (size.height - 105) / height), .003, 1);
  return { scale, x: (size.width - width * scale) / 2 - x * scale, y: (size.height - height * scale) / 2 - y * scale - 12 };
}

export function zoomCamera(camera: Camera, factor: number, at: Point) {
  const scale = clamp(camera.scale * factor, Math.min(.12, camera.scale), 1.65);
  return { scale, x: at.x - (at.x - camera.x) * scale / camera.scale, y: at.y - (at.y - camera.y) * scale / camera.scale };
}

export const wireLabel = { width: 82, height: 20 };

export function wire(a: Point & Partial<Size>, b: Point & Partial<Size>, reciprocal = false) {
  const start = cardBox(a), end = cardBox(b);
  const ax = a.x + start.width / 2, ay = a.y + start.height / 2;
  const bx = b.x + end.width / 2, by = b.y + end.height / 2;
  const gapX = Math.abs(bx - ax) - (start.width + end.width) / 2;
  const gapY = Math.abs(by - ay) - (start.height + end.height) / 2;
  const vertical = gapX < 32 && gapY > gapX;
  const sign = (vertical ? by > ay : bx > ax) ? 1 : -1;
  const shift = reciprocal ? sign * 24 : 0;
  const x1 = ax + (vertical ? shift : sign * start.width / 2);
  const y1 = ay + (vertical ? sign * start.height / 2 : shift);
  const x2 = bx + (vertical ? shift : -sign * end.width / 2);
  const y2 = by + (vertical ? -sign * end.height / 2 : shift);
  const bend = !vertical && gapX > cardWidth + 110 && gapY < 0 ? sign * -140 : 0;
  const offsetX = vertical ? 0 : (x2 - x1) * .55;
  const offsetY = vertical ? (y2 - y1) * .55 : 0;
  const x = (x1 + x2) / 2, y = (y1 + y2) / 2 + bend * .75;
  const labelFits = [start, end].every(box =>
    Math.abs(x - box.x - box.width / 2) > (box.width + wireLabel.width) / 2 + 3 ||
    Math.abs(y - box.y - box.height / 2) > (box.height + wireLabel.height) / 2 + 3);
  return {
    path: `M${x1} ${y1} C${x1 + offsetX} ${y1 + offsetY + bend} ${x2 - offsetX} ${y2 - offsetY + bend} ${x2} ${y2}`,
    x, y, labelFits,
  };
}
