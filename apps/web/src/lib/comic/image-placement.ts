import { clamp, rotate, scaleFromHandle } from "./geometry";
import type { Point, ResizeHandle } from "./geometry";
import type { Geometry, ImageLayer, ImagePlacement } from "./model";

export function getImagePlacement(
  layer: ImageLayer,
  image: Pick<HTMLImageElement, "naturalWidth" | "naturalHeight">,
): ImagePlacement {
  if (layer.imagePlacement) return layer.imagePlacement;
  const fit = layer.fit === "cover" ? Math.max : Math.min;
  const scale = fit(layer.width / image.naturalWidth, layer.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return { x: (layer.width - width) / 2, y: (layer.height - height) / 2, width, height };
}

function reflect(layer: ImageLayer, point: Point): Point {
  return { x: layer.flipX ? -point.x : point.x, y: layer.flipY ? -point.y : point.y };
}

export function imageSelectionBounds(layer: ImageLayer, image: ImagePlacement): Geometry {
  const center = { x: layer.width / 2, y: layer.height / 2 };
  const offset = reflect(layer, {
    x: image.x + image.width / 2 - center.x,
    y: image.y + image.height / 2 - center.y,
  });
  const position = rotate(offset, layer.rotation);
  return {
    x: layer.x + center.x + position.x - image.width / 2,
    y: layer.y + center.y + position.y - image.height / 2,
    width: image.width,
    height: image.height,
    rotation: layer.rotation,
  };
}

export function moveImage(layer: ImageLayer, image: ImagePlacement, delta: Point): ImagePlacement {
  if (delta.x === 0 && delta.y === 0) return image;
  const local = reflect(layer, rotate(delta, -layer.rotation));
  return { ...image, x: image.x + local.x, y: image.y + local.y };
}

export function scaleImage(image: ImagePlacement, factor: number, handle: Point = { x: 0, y: 0 }) {
  const longestSide = Math.max(image.width, image.height);
  const scale = clamp(factor, Math.min(1, 1 / longestSide), Math.max(1, 64_000 / longestSide));
  if (scale === 1) return image;
  const width = image.width * scale;
  const height = image.height * scale;
  return {
    x: image.x + ((image.width - width) * (1 - handle.x)) / 2,
    y: image.y + ((image.height - height) * (1 - handle.y)) / 2,
    width,
    height,
  };
}

export function resizeImageFromHandle(
  layer: ImageLayer,
  image: ImagePlacement,
  delta: Point,
  handle: ResizeHandle,
) {
  const scale = scaleFromHandle(image, rotate(delta, -layer.rotation), handle);
  return scaleImage(image, scale, reflect(layer, handle));
}
