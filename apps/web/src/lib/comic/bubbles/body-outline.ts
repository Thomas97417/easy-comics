import type { Point } from "../geometry";
import { doubleOutline } from "./double-geometry";
import { mangaOutline } from "./manga";
import { mangaCurve } from "./manga-curve";
import type { BubbleBounds } from "./layout";
import type { BubbleShape, BubbleStyle } from "./style";

const turn = 2 * Math.PI;

export function outlineRelief({ shape, relief }: BubbleStyle) {
  if (shape === "cloud") return 0.035 + relief * 0.0014;
  if (shape === "burst") return 0.09 + relief * 0.0026;
  return 0;
}

export function hasSquareCorners(shape: BubbleShape, radius: number) {
  return shape === "rectangle" || (shape === "rounded" && radius === 0);
}

export function bubbleBodyOutline(box: BubbleBounds, style: BubbleStyle, radius: number, relief = outlineRelief(style)) {
  if (style.shape === "double") return doubleOutline(box, style);
  if (style.shape === "manga") return style.mangaPoints
    ? mangaCurve(box, style.mangaPoints, style.relief) : mangaOutline(box, style.relief);
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  if (hasSquareCorners(style.shape, radius)) {
    return [
      { x: right, y: bottom },
      { x: box.x, y: bottom },
      { x: box.x, y: box.y },
      { x: right, y: box.y },
    ];
  }
  if (style.shape === "rounded") {
    const corners = [
      { x: right - radius, y: bottom - radius },
      { x: box.x + radius, y: bottom - radius },
      { x: box.x + radius, y: box.y + radius },
      { x: right - radius, y: box.y + radius },
    ];
    return corners.flatMap((center, corner) =>
      Array.from({ length: 13 }, (_, step) => {
        const angle = (turn * (corner + step / 12)) / 4;
        return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
      }),
    );
  }

  const vertices = style.shape === "burst" ? 32 : 144;
  return Array.from({ length: vertices }, (_, index) => {
    const angle = (turn * index) / vertices;
    const valley = style.shape === "burst" ? index % 2 : (1 - Math.cos(12 * angle)) / 2;
    const radius = 1 - relief * valley;
    return {
      x: box.x + (box.width / 2) * (1 + radius * Math.cos(angle)),
      y: box.y + (box.height / 2) * (1 + radius * Math.sin(angle)),
    };
  });
}

export function traceOutline(path: Path2D, points: Point[]) {
  path.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) path.lineTo(point.x, point.y);
  path.closePath();
}
