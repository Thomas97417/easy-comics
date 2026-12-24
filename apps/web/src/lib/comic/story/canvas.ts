import { clamp, type Point } from "../geometry";
import { cardHeight, cardWidth, type Beat } from "./plan";

export type Camera = Point & { scale: number };
export type Size = { width: number; height: number };

export function canvasPoint(camera: Camera, bounds: Pick<DOMRect, "left" | "top">, event: Pick<MouseEvent, "clientX" | "clientY">): Point {
  return {
    x: (event.clientX - bounds.left - camera.x) / camera.scale,
    y: (event.clientY - bounds.top - camera.y) / camera.scale,
  };
}

export function frameBeats(beats: Beat[], size: Size): Camera {
  if (!beats.length || !size.width || !size.height) return { x: 0, y: 0, scale: 1 };
  const x = Math.min(...beats.map(b => b.x));
  const y = Math.min(...beats.map(b => b.y));
  const width = Math.max(...beats.map(b => b.x)) + cardWidth - x;
  const height = Math.max(...beats.map(b => b.y)) + cardHeight - y;
  const scale = clamp(Math.min((size.width - 80) / width, (size.height - 105) / height), .003, 1);
  return { scale, x: (size.width - width * scale) / 2 - x * scale, y: (size.height - height * scale) / 2 - y * scale - 12 };
}

export function zoomCamera(camera: Camera, factor: number, at: Point) {
  const scale = clamp(camera.scale * factor, Math.min(.12, camera.scale), 1.65);
  return { scale, x: at.x - (at.x - camera.x) * scale / camera.scale, y: at.y - (at.y - camera.y) * scale / camera.scale };
}

export function wire(a: Point, b: Point, reciprocal = false) {
  const vertical = Math.abs(b.x - a.x) < cardWidth + 32;
  const sign = (vertical ? b.y > a.y : b.x > a.x) ? 1 : -1;
  const dx = vertical ? 0 : sign * cardWidth / 2;
  const dy = vertical ? sign * cardHeight / 2 : 0;
  const shift = reciprocal ? sign * 24 : 0;
  const x1 = a.x + cardWidth / 2 + dx + (vertical ? shift : 0);
  const y1 = a.y + cardHeight / 2 + dy + (vertical ? 0 : shift);
  const x2 = b.x + cardWidth / 2 - dx + (vertical ? shift : 0);
  const y2 = b.y + cardHeight / 2 - dy + (vertical ? 0 : shift);
  const bend = !vertical && Math.abs(x2 - x1) > cardWidth + 110 && Math.abs(y2 - y1) < cardHeight ? sign * -140 : 0;
  const offsetX = vertical ? 0 : (x2 - x1) * .55;
  const offsetY = vertical ? (y2 - y1) * .55 : 0;
  return {
    path: `M${x1} ${y1} C${x1 + offsetX} ${y1 + offsetY + bend} ${x2 - offsetX} ${y2 - offsetY + bend} ${x2} ${y2}`,
    x: (x1 + x2) / 2, y: (y1 + y2) / 2 + bend * .75,
  };
}
