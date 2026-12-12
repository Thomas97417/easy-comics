import { paintBubble } from "./bubbles/paint";
import { textFont } from "./fonts";
import { getImagePlacement } from "./image-placement";
import { decodedImage, loadImage } from "./images";
import { flattenLayers } from "./layer-stack";
import type { ComicPage, ImageLayer, Layer } from "./model";
import { paintText } from "./paint-text";

export function preparePage(page: ComicPage, tolerateMissing = false) {
  const resources: Promise<unknown>[] = [];
  const fonts = new Map<string, string>();
  for (const layer of flattenLayers(page.layers)) {
    if (layer.hidden) continue;
    if (layer.kind === "image") resources.push(loadImage(layer.source));
    if (layer.kind === "text" || layer.kind === "bubble") {
      const font = textFont(layer.font, layer.fontSize);
      fonts.set(font, (fonts.get(font) ?? "") + layer.text);
    }
  }
  for (const [font, text] of fonts) resources.push(document.fonts.load(font, text));
  return tolerateMissing ? Promise.allSettled(resources) : Promise.all(resources);
}

function paintImage(context: CanvasRenderingContext2D, layer: ImageLayer) {
  const image = decodedImage(layer.source);
  if (!image) return;
  const { x, y, width, height } = getImagePlacement(layer, image);
  context.drawImage(image, x, y, width, height);
}

function paintLayer(context: CanvasRenderingContext2D, layer: Layer) {
  const { width, height } = layer;
  context.save();
  context.translate(layer.x + width / 2, layer.y + height / 2);
  context.rotate((layer.rotation * Math.PI) / 180);
  context.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
  context.translate(-width / 2, -height / 2);
  context.globalAlpha = layer.opacity / 100;

  if (layer.kind === "bubble") {
    paintBubble(context, layer);
    context.restore();
    return;
  }

  const border = Math.min(layer.border, width / 4, height / 4);
  const inset = border / 2;
  const radius =
    "radius" in layer ? Math.min(layer.radius, width / 2 - inset, height / 2 - inset) : 0;
  const path = new Path2D();
  path.roundRect(inset, inset, width - border, height - border, radius);

  if (layer.fill !== "transparent") {
    context.fillStyle = layer.fill;
    context.fill(path);
  }
  if (layer.kind !== "panel") {
    context.save();
    context.clip(path);
    if (layer.kind === "image") paintImage(context, layer);
    else paintText(context, layer, border);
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
  for (const layer of flattenLayers(page.layers)) {
    if (!layer.hidden) paintLayer(context, layer);
  }
  return true;
}
