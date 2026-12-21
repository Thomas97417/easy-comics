import { centeredBounds } from "../geometry";
import { panelCenter } from "../panel-pieces";

type Size = { width: number; height: number };
type Frame = Parameters<typeof panelCenter>[0];

export function effectBounds(page: Size, frame?: Frame) {
  if (!frame) return centeredBounds(page, page.width * 0.78, Math.min(page.height * 0.72, page.width * 0.8));
  const { x, y, width, height } = frame;
  return { x, y, width, height };
}

export function soundBounds(page: Size, frame?: Frame) {
  if (!frame) return centeredBounds(page, 430, 180);
  const center = panelCenter(frame);
  const width = Math.min(frame.width * 0.78, frame.height * 1.65);
  const height = width * 0.42;
  return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

export function layoutBounds(page: { width: number; height: number; margin?: number }, layout: "strips" | "grid" | "split") {
  const columns = layout === "strips" ? 1 : 2;
  const rows = layout === "strips" ? 3 : layout === "grid" ? 2 : 1;
  const shorter = Math.min(page.width, page.height);
  const inset = Math.round(shorter * 0.045);
  const margin = page.margin ?? inset;
  const spaceX = page.width - 2 * margin;
  const spaceY = page.height - 2 * margin;
  const gutter = Math.max(0, Math.min(
    Math.round(inset * 0.45),
    columns > 1 ? spaceX - columns : Infinity,
    rows > 1 ? Math.floor((spaceY - rows) / (rows - 1)) : Infinity,
  ));
  // Very small sequences and maximum margins may leave less than a pixel per frame.
  const width = Math.floor((spaceX - (columns - 1) * gutter) / columns) || spaceX / columns;
  const height = Math.floor((spaceY - (rows - 1) * gutter) / rows) || spaceY / rows;
  return Array.from({ length: columns * rows }, (_, index) => ({
    x: margin + (index % columns) * (width + gutter),
    y: margin + Math.floor(index / columns) * (height + gutter),
    width,
    height,
  }));
}
