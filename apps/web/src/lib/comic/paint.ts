import { paintBubble } from "./bubbles/paint";
import { textFont } from "./fonts";
import { getImagePlacement } from "./image-placement";
import { decodedImage, loadImage } from "./images";
import { flattenLayers } from "./layer-stack";
import type { ComicPage, ImageLayer, ImagePlacement, Layer } from "./model";
import { paintText } from "./paint-text";

export function preparePage(page: ComicPage, tolerateMissing = false) {
  const resources: Promise<unknown>[] = [];
  const fonts = new Map<string, string>();
  for (const layer of flattenLayers(page.layers)) {
    if (layer.hidden) continue;
    if (layer.kind === "image" && (!tolerateMissing || !decodedImage(layer.source))) {
      resources.push(loadImage(layer.source));
    }
    if (layer.kind === "text" || layer.kind === "bubble") {
      const font = textFont(layer.font, layer.fontSize);
      fonts.set(font, (fonts.get(font) ?? "") + layer.text);
    }
  }
  for (const [font, text] of fonts) {
    if (!tolerateMissing || !document.fonts.check?.(font, text)) {
      resources.push(document.fonts.load(font, text));
    }
  }
  // A preview only needs a second paint when resources are still loading.
  if (tolerateMissing && !resources.length) return;
  return tolerateMissing ? Promise.allSettled(resources) : Promise.all(resources);
}

function paintImage(context: CanvasRenderingContext2D, layer: ImageLayer) {
  const image = decodedImage(layer.source);
  if (!image) return;
  const { x, y, width, height } = getImagePlacement(layer, image);
  context.drawImage(image, x, y, width, height);
}

function paintLayer(context: CanvasRenderingContext2D, layer: Layer & { clip?: ImagePlacement }) {
  const { width, height } = layer;
  context.save();
  if (layer.clip) {
    const box = layer.clip;
    context.beginPath();
    context.rect(box.x, box.y, box.width, box.height);
    context.clip();
  }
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

function paintLayers(context: CanvasRenderingContext2D, layers: Layer[], start = 0) {
  for (let index = start; index < layers.length; index++) {
    if (!layers[index].hidden) paintLayer(context, layers[index]);
  }
}

export function paintPage(canvas: HTMLCanvasElement, page: ComicPage, top = 0, height = page.height) {
  const context = canvas.getContext("2d");
  if (!context) return false;
  const scaleY = canvas.height / height;
  context.setTransform(canvas.width / page.width, 0, 0, scaleY, 0, -top * scaleY);
  context.clearRect(0, top, page.width, height);
  context.fillStyle = page.background;
  context.fillRect(0, top, page.width, height);
  context.save();
  if (top + height > page.height) {
    context.beginPath();
    context.rect(0, 0, page.width, page.height);
    context.clip();
  }
  context.imageSmoothingQuality = "high";
  paintLayers(context, flattenLayers(page.layers));
  context.restore();
  return true;
}

// Snapshot the layers below the first edit directly from the visible canvas so
// text uses the same font metrics. Keep upper layers in their original order.
export function createDraftPainter(page: ComicPage, layers: Layer[], first: number) {
  // Limit the temporary RGBA buffer to 16 MiB on large custom pages.
  if (first <= 0 || page.width * page.height > 4 * 1024 * 1024) return;
  let background: HTMLCanvasElement | undefined;
  return (canvas: HTMLCanvasElement, draft: Layer[]) => {
    const context = canvas.getContext("2d");
    if (!context) return;
    if (background) {
      context.clearRect(0, 0, page.width, page.height);
      context.drawImage(background, 0, 0);
    } else {
      paintPage(canvas, { ...page, layers: layers.slice(0, first) });
      const buffer = document.createElement("canvas");
      buffer.width = canvas.width;
      buffer.height = canvas.height;
      const copy = buffer.getContext("2d");
      if (copy) {
        copy.drawImage(canvas, 0, 0);
        background = buffer;
      }
    }
    paintLayers(context, draft, first);
  };
}
