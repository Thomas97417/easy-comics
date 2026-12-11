import { decodedImage, loadImage } from "./images";
import type { ComicPage, ImageLayer, Layer } from "./model";
import { paintText, textFont } from "./paint-text";

export function preparePage(page: ComicPage, tolerateMissing = false) {
  const resources: Promise<unknown>[] = [];
  const fonts = new Set<string>();
  for (const layer of page.layers) {
    if (layer.hidden) continue;
    if (layer.kind === "image") resources.push(loadImage(layer.source));
    if (layer.kind === "text" || layer.kind === "bubble") fonts.add(textFont(layer));
  }
  for (const font of fonts) resources.push(document.fonts.load(font));
  return tolerateMissing ? Promise.allSettled(resources) : Promise.all(resources);
}

function paintImage(context: CanvasRenderingContext2D, layer: ImageLayer) {
  const image = decodedImage(layer.source);
  if (!image) return;
  const widthRatio = layer.width / image.naturalWidth;
  const heightRatio = layer.height / image.naturalHeight;
  const scale =
    layer.fit === "cover" ? Math.max(widthRatio, heightRatio) : Math.min(widthRatio, heightRatio);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(image, (layer.width - width) / 2, (layer.height - height) / 2, width, height);
}

function bubblePath(width: number, height: number, tail: number, inset: number) {
  const path = new Path2D();
  const bottom = height - tail - inset;
  const right = width - inset;
  const radius = Math.max(0, Math.min(30, (bottom - inset) / 2, width / 4));
  path.moveTo(inset + radius, inset);
  path.arcTo(right, inset, right, bottom, radius);
  path.arcTo(right, bottom, inset, bottom, radius);
  path.lineTo(width * 0.35, bottom);
  path.lineTo(width * 0.22, height - inset);
  path.lineTo(width * 0.24, bottom);
  path.arcTo(inset, bottom, inset, inset, radius);
  path.arcTo(inset, inset, right, inset, radius);
  path.closePath();
  return path;
}

function paintLayer(context: CanvasRenderingContext2D, layer: Layer) {
  const { width, height } = layer;
  context.save();
  context.translate(layer.x + width / 2, layer.y + height / 2);
  context.rotate((layer.rotation * Math.PI) / 180);
  context.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
  context.translate(-width / 2, -height / 2);
  context.globalAlpha = layer.opacity / 100;

  const border = Math.min(layer.border, width / 4, height / 4);
  const inset = border / 2;
  const tail = layer.kind === "bubble" ? Math.min(height * 0.22, 26) : 0;
  const radius =
    "radius" in layer ? Math.min(layer.radius, width / 2 - inset, height / 2 - inset) : 0;
  const path = layer.kind === "bubble" ? bubblePath(width, height, tail, inset) : new Path2D();
  if (layer.kind !== "bubble")
    path.roundRect(inset, inset, width - border, height - border, radius);

  if (layer.fill !== "transparent") {
    context.fillStyle = layer.fill;
    context.fill(path);
  }
  if (layer.kind !== "panel") {
    context.save();
    context.clip(path);
    if (layer.kind === "image") paintImage(context, layer);
    else paintText(context, layer, height - tail);
    context.restore();
  }
  if (border > 0) {
    context.lineWidth = border;
    context.strokeStyle = layer.borderColor;
    context.lineJoin = "round";
    context.stroke(path);
  }
  context.restore();
}

export function paintPage(canvas: HTMLCanvasElement, page: ComicPage) {
  const context = canvas.getContext("2d");
  if (!context) return false;
  context.setTransform(canvas.width / page.width, 0, 0, canvas.height / page.height, 0, 0);
  context.clearRect(0, 0, page.width, page.height);
  context.fillStyle = page.background;
  context.fillRect(0, 0, page.width, page.height);
  context.imageSmoothingQuality = "high";
  for (const layer of page.layers) {
    if (!layer.hidden) paintLayer(context, layer);
  }
  return true;
}
