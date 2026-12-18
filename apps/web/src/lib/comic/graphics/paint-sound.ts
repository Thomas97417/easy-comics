import { textFont } from "../fonts";
import type { SoundLayer } from "./styles";

// Measure the transformed ink, including the extrusion. A long word always fits its box.
export function paintSound(ctx: CanvasRenderingContext2D, layer: SoundLayer) {
  const { text, sound, textStroke, color, width, height } = layer;
  const chars = Array.from(text.trim().slice(0, 120));
  if (!chars.length) return;
  const stroke = textStroke?.enabled ? textStroke.width : 0;
  ctx.font = textFont(layer.font, 100);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  let x = 0,
    top = Infinity,
    bottom = -Infinity,
    left = Infinity,
    right = -Infinity;
  const slope = -sound.slant / 100;
  const letters = chars.map((char, index) => {
    const t = chars.length > 1 ? (index * 2) / (chars.length - 1) - 1 : 0;
    const size = 1 + (t * sound.taper) / 100;
    const y = t * t * sound.bend;
    const m = ctx.measureText(char);
    const ascent = m.actualBoundingBoxAscent * size,
      descent = m.actualBoundingBoxDescent * size;
    const base = y + (ascent - descent) / 2;
    top = Math.min(top, base - ascent);
    bottom = Math.max(bottom, base + descent);
    left = Math.min(left, x - m.actualBoundingBoxLeft * size + Math.min(-slope * ascent, slope * descent));
    right = Math.max(right, x + m.actualBoundingBoxRight * size + Math.max(-slope * ascent, slope * descent));
    const letter = { char, x, base, size };
    x += (m.width + 2) * size;
    return letter;
  });
  const w = right - left + sound.depth * 0.65,
    h = bottom - top + sound.depth;
  const scale = Math.min(Math.max(1, width - stroke * 2 - 2) / w, Math.max(1, height - stroke * 2 - 2) / h);
  if (!Number.isFinite(scale) || scale <= 0) return;
  ctx.translate((width - w * scale) / 2 - left * scale, (height - h * scale) / 2 - top * scale);
  ctx.scale(scale, scale);
  function draw(depth: number, ink: string, outline: boolean) {
    ctx.fillStyle = ctx.strokeStyle = ink;
    for (const letter of letters) {
      ctx.save();
      const { char, size, x, base } = letter;
      ctx.transform(size, 0, size * slope, size, x + depth * 0.65, base + depth);
      if (outline && stroke) {
        ctx.lineWidth = (2 * stroke) / (scale * size);
        ctx.strokeText(char, 0, 0);
      }
      ctx.fillText(char, 0, 0);
      ctx.restore();
    }
  }
  for (let i = Math.min(24, sound.depth); i > 0; i--) draw(i, sound.shadow, true);
  if (textStroke?.enabled) draw(0, textStroke.color, true);
  draw(0, color, false);
}
