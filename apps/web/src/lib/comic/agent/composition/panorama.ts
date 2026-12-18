import { cutPolygons, type Cut } from "@my-better-t-app/backend/panel-shapes";
import { getImagePlacement } from "../../image-placement";
import { decodedImage } from "../../images";
import type { FrameLayer } from "../../model";

export function flexibleCut(text: string) {
  // Don't reinterpret an explicit cut position, angle or a request for equal parts.
  const prompt = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/\b(egales?|egaux|symetriques?|equal|coin a coin)\b/.test(prompt)) return false;
  return !/(diagonale|coupe|separ(?:ation|e)|divise|decoup\w*|split|cut)[^.!?\n]{0,80}(\d\s*[%°]|\d\s*[,;:/]\s*\d|milieu|centre)/.test(prompt);
}

type Pixels = Pick<ImageData, "data" | "width" | "height">;

// Approximate visual prominence by distance from the image's mean colour.
// Only move a gutter if it crosses a concentration of high-contrast pixels.
export function saferCut<T extends Cut>(cut: T, pixels: Pixels, frame: { width: number; height: number }): T {
  const { from, to } = cut;
  const { width, height, data } = pixels;
  const axis = Math.abs(to.y - from.y) === 1 ? "x" : Math.abs(to.x - from.x) === 1 ? "y" : undefined;
  if (!axis || from[axis] === to[axis]) return cut;
  const other = axis === "x" ? "y" : "x";
  const n = width * height;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i]; g += data[i + 1]; b += data[i + 2];
  }
  const weights = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const i = 4 * p;
    weights[p] = (data[i] - r / n) ** 2 + (data[i + 1] - g / n) ** 2 + (data[i + 2] - b / n) ** 2;
  }
  const threshold = Math.max(3600, weights.slice().sort()[Math.floor(n * .94)]);
  const points: { offset: number; t: number; weight: number }[] = [];
  let total = 0;
  for (let p = 0; p < n; p++) {
    if (weights[p] < threshold || data[4 * p + 3] < 128) continue;
    const pos = { x: (p % width + .5) / width, y: (Math.floor(p / width) + .5) / height };
    const weight = weights[p] ** 2;
    points.push({ offset: pos[axis], t: Math.abs(pos[other] - from[other]), weight });
    total += weight;
  }
  if (points.length < n * .003) return cut;

  const span = axis === "x" ? frame.width : frame.height;
  const band = .05 + cut.gap / (2 * span);
  function risk(a: number, b: number) {
    let lost = 0;
    for (const point of points) {
      const distance = Math.abs(point.offset - a - point.t * (b - a));
      if (distance < band) lost += point.weight * (1 - (distance / band) ** 2);
    }
    return lost / total;
  }
  const initial = risk(from[axis], to[axis]);
  if (initial < .055) return cut;
  const mid = (from[axis] + to[axis]) / 2;
  let best = cut, score = initial * .65;
  for (const slope of [1, .8, .6]) {
    const half = slope * (to[axis] - from[axis]) / 2;
    for (let i = -11; i <= 11; i++) {
      const shift = i * .02, center = mid + shift;
      const a = center - half, b = center + half;
      if (Math.min(a, b) < .05 || Math.max(a, b) > .95 || Math.abs(center - .5) > .24) continue;
      const cost = risk(a, b) + Math.abs(shift) * .1 + (1 - slope) * .025;
      if (cost >= score) continue;
      const candidate = { ...cut, from: { ...from, [axis]: a }, to: { ...to, [axis]: b } };
      if (cutPolygons(frame, candidate).length !== 2) continue;
      best = candidate;
      score = cost;
    }
  }
  return best;
}

export function adjustCut<T extends Cut>(frame: FrameLayer, cut: T): T {
  if (frame.kind !== "image" || frame.polygon || frame.flipX || frame.flipY || typeof document === "undefined") return cut;
  const image = decodedImage(frame.source);
  if (!image) return cut;
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 240 / Math.max(frame.width, frame.height));
  canvas.width = Math.round(frame.width * ratio);
  canvas.height = Math.round(frame.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx || !canvas.width || !canvas.height) return cut;
  const box = getImagePlacement(frame, image);
  ctx.scale(canvas.width / frame.width, canvas.height / frame.height);
  ctx.drawImage(image, box.x, box.y, box.width, box.height);
  return saferCut(cut, ctx.getImageData(0, 0, canvas.width, canvas.height), frame);
}
