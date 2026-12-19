import { scaledFontSizes } from "../../fonts";
import { rotatedBounds, type Point } from "../../geometry";
import type { FrameLayer, TextLayer } from "../../model";
import { panelCenter } from "../../panels/geometry";

export type Ink = Array<Point & { light: number }>;
export type Surface = {
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  mask?: Uint8ClampedArray;
  occupied: Uint8Array;
  background: Uint8ClampedArray;
};

export function light(pixels: Uint8ClampedArray, index: number) {
  return pixels[index] * .2126 + pixels[index + 1] * .7152 + pixels[index + 2] * .0722;
}

// Ink coordinates are offsets from the centre of the text, already rotated.
// Compare them to the painted page and the exact clipping path, not the frame's box.
function inspect(surface: Surface, ink: Ink, center: Point, checkContrast: boolean) {
  const { width, height, scaleX, scaleY, mask, occupied, background } = surface;
  let clipped = 0, overlap = 0, focus = 0, faint = 0;
  for (const point of ink) {
    const x = Math.floor(center.x * scaleX + point.x);
    const y = Math.floor(center.y * scaleY + point.y);
    const i = y * width + x;
    if (x < 0 || y < 0 || x >= width || y >= height || (mask && mask[4 * i + 3] < 235)) clipped++;
    else if (occupied[i] === 2) overlap++;
    else if (occupied[i] === 1) focus++;
    else if (checkContrast && Math.abs(light(background, 4 * i) - point.light) < 44) faint++;
  }
  const problem = clipped ? "texte rogné" : overlap ? "chevauchement" : focus > ink.length * .12 ?
    "point d’impact masqué" : faint > ink.length * .55 ? "contraste faible" : "";
  const penalty = (clipped * 1800 + overlap * 800 + focus * 16 + faint * 2) / ink.length;
  return { problem, penalty: penalty + (clipped || overlap ? 8 : problem ? 2 : 0) };
}

function candidates(layer: TextLayer, frame: FrameLayer | undefined, surface: Surface) {
  const start = { x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 };
  const box = frame ? rotatedBounds(frame) : {
    x: 0, y: 0, width: surface.width / surface.scaleX, height: surface.height / surface.scaleY,
  };
  const positions = [start];
  if (frame) positions.push(panelCenter(frame));
  // Try small corrections first, then sample the whole available silhouette.
  for (const fraction of [.06, .14]) {
    for (const sign of [-1, 1]) {
      positions.push({ x: start.x + sign * box.width * fraction, y: start.y });
      positions.push({ x: start.x, y: start.y + sign * box.height * fraction });
    }
  }
  for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) {
    positions.push({ x: box.x + box.width * x / 8, y: box.y + box.height * y / 8 });
  }
  return { start, positions, diagonal: Math.hypot(box.width, box.height) };
}

export function fitLettering(
  original: TextLayer, frame: FrameLayer | undefined, surface: Surface, render: (label: TextLayer) => Ink,
) {
  const { start, positions, diagonal } = candidates(original, frame, surface);
  const checkContrast = original.kind === "text" && !original.textStroke?.enabled && original.fill === "transparent";
  const first = render(original);
  if (!first.length) return { layer: original, problem: "texte non mesurable", reason: "" };
  const initial = inspect(surface, first, start, checkContrast);
  let best = { layer: original, problem: initial.problem, reason: "", score: initial.penalty };
  if (!initial.problem) return best;
  const scales = original.kind === "text" && original.sound ? [1, .9, .8, .68, .55, .44] : [1, .9, .8];
  for (const scale of scales) {
    if (scale < 1 && (Math.min(original.height, original.width) * scale < 20 || best.score < (1 - scale) * 3)) break;
    const label = scale === 1 ? original : {
      ...original, width: original.width * scale, height: original.height * scale, ...scaledFontSizes(original, scale),
    };
    const ink = scale === 1 ? first : render(label);
    if (!ink.length) continue;
    for (const center of positions) {
      const travel = Math.hypot(start.x - center.x, start.y - center.y) / diagonal;
      const result = inspect(surface, ink, center, checkContrast);
      const score = result.penalty + travel * 3 + (1 - scale) * 3;
      if (score >= best.score) continue;
      const layer = { ...label, x: center.x - label.width / 2, y: center.y - label.height / 2 };
      best = { layer, reason: initial.problem, problem: result.problem, score };
    }
  }
  return best;
}
