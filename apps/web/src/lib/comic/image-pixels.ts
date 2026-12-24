import { clamp } from "./geometry";
import { normalizeAdjustments, type ImageAdjustments } from "./image-adjustments";
import type { ImagePlacement, ImageLayer } from "./model";

// Repli pour les canevas sans prise en charge de CanvasRenderingContext2D.filter.
export function adjustPixels(data: Uint8ClampedArray, values: ImageAdjustments) {
  const { black = 0, white = 255, brightness = 0, contrast = 0, saturation = 0, hue = 0, grayscale } = values;
  const levels = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const light = clamp((i - black) / (white - black), 0, 1) * (1 + brightness / 100);
    levels[i] = 127.5 + (Math.min(1, light) * 255 - 127.5) * (1 + contrast / 100);
  }
  const sin = Math.sin(hue * Math.PI / 180), cos = Math.cos(hue * Math.PI / 180);
  for (let i = 0; i < data.length; i += 4) {
    let r = levels[data[i]], g = levels[data[i + 1]], b = levels[data[i + 2]];
    if (saturation) {
      const l = 0.213 * r + 0.715 * g + 0.072 * b;
      r = clamp(r + (r - l) * saturation / 100, 0, 255);
      g = clamp(g + (g - l) * saturation / 100, 0, 255);
      b = clamp(b + (b - l) * saturation / 100, 0, 255);
    }
    if (hue) {
      const l = 0.213 * r + 0.715 * g + 0.072 * b;
      const green = 0.143 * r + 0.14 * g - 0.283 * b;
      const red = l + cos * (r - l) + sin * (b - l);
      b = clamp(l + cos * (b - l) - sin * (r - l), 0, 255);
      g = clamp(l + cos * (g - l) + sin * green, 0, 255);
      r = clamp(red, 0, 255);
    }
    if (grayscale) r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

// Deux passes à fenêtre glissante, pondérées par l’alpha pour les PNG détourés.
function blurLine(source: Uint8ClampedArray, target: Uint8ClampedArray, length: number, stride: number, radius: number) {
  const lines = source.length / (length * 4);
  for (let line = 0; line < lines; line++) {
    const start = line * (stride === 4 ? length * 4 : 4);
    let r = 0, g = 0, b = 0, a = 0;
    function add(index: number, factor: number) {
      const i = start + clamp(index, 0, length - 1) * stride;
      const alpha = source[i + 3] * factor;
      r += source[i] * alpha;
      g += source[i + 1] * alpha;
      b += source[i + 2] * alpha;
      a += alpha;
    }
    for (let j = -radius; j <= radius; j++) add(j, 1);
    for (let j = 0; j < length; j++) {
      const i = start + j * stride;
      target[i] = r / (a || 1);
      target[i + 1] = g / (a || 1);
      target[i + 2] = b / (a || 1);
      target[i + 3] = a / (radius * 2 + 1);
      add(j - radius, -1);
      add(j + radius + 1, 1);
    }
  }
}

export function paintAdjustedImage(ctx: CanvasRenderingContext2D, image: HTMLImageElement, layer: ImageLayer,
  placement: ImagePlacement, scale: number) {
  const settings = normalizeAdjustments(layer.adjustments);
  if (!settings) return;
  // Limiter le tampon à la partie cadrée, même pour une très longue bande importée.
  const canvas = document.createElement("canvas");
  const ratio = Math.min(scale, 4000 / Math.max(layer.width, layer.height));
  canvas.width = Math.max(1, Math.round(layer.width * ratio));
  canvas.height = Math.max(1, Math.round(layer.height * ratio));
  const buffer = canvas.getContext("2d", { willReadFrequently: true });
  const { x, y, width, height } = placement;
  if (!buffer) return ctx.drawImage(image, x, y, width, height);
  buffer.scale(canvas.width / layer.width, canvas.height / layer.height);
  buffer.drawImage(image, x, y, width, height);
  const pixels = buffer.getImageData(0, 0, canvas.width, canvas.height);
  adjustPixels(pixels.data, settings);
  if (settings.blur) {
    const radius = Math.max(1, Math.round(settings.blur * ratio));
    const temp = new Uint8ClampedArray(pixels.data.length);
    for (let i = 0; i < 3; i++) {
      blurLine(pixels.data, temp, canvas.width, 4, radius);
      blurLine(temp, pixels.data, canvas.height, canvas.width * 4, radius);
    }
  }
  buffer.putImageData(pixels, 0, 0);
  ctx.drawImage(canvas, 0, 0, layer.width, layer.height);
}
