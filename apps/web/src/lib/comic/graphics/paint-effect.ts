import { clamp } from "../geometry";
import type { EffectLayer } from "../model";

export function paintEffect(ctx: CanvasRenderingContext2D, { width, height, effect }: EffectLayer) {
  const { pattern, color, centerX, centerY, angle } = effect;
  const density = clamp(effect.density, 1, 100) / 100;
  const weight = clamp(effect.weight, 1, 100) / 100;
  const length = Math.hypot(width, height);
  if (!Number.isFinite(length) || !length) return;
  const step = length / (12 + density * 110);
  // Fixed sequence so the canvas, every export slice and all thumbnails agree.
  let seed = 127;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineWidth = step * (0.035 + weight * 0.6);
  ctx.beginPath();
  const radial = pattern === "focus" || pattern === "burst";
  ctx.translate(width * (radial ? centerX / 100 : 0.5), height * (radial ? centerY / 100 : 0.5));
  ctx.rotate((angle * Math.PI) / 180);
  if (radial) {
    const count = Math.round(14 + density * (pattern === "burst" ? 65 : 240));
    const turn = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const r = (0.1 + random() * 0.22) * (1.25 - weight * 0.65) * Math.min(width, height);
      const half = length * turn * (0.035 + weight * 0.42) * (0.5 + random() * 0.5);
      ctx.moveTo(r, 0);
      ctx.lineTo(length, -half);
      ctx.lineTo(length, half);
      ctx.closePath();
      ctx.rotate(turn);
    }
    ctx.fill();
  } else if (pattern === "dots" || pattern === "fade") {
    const n = Math.ceil(length / (2 * step));
    const end = height / 2;
    for (let row = -n; row <= n; row++) {
      const y = row * step;
      const fade = pattern === "fade" ? clamp(0.5 + y / (2 * end), 0, 1) : 1;
      const r = step * (0.02 + 0.51 * weight) * fade;
      if (!r) continue;
      for (let col = -n; col <= n; col++) {
        const x = (col + (row % 2) * 0.5) * step;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, 2 * Math.PI);
      }
    }
    ctx.fill();
  } else if (pattern === "lines" || pattern === "cross") {
    for (let i = -length / 2; i < length / 2; i += step) {
      ctx.moveTo(-length, i);
      ctx.lineTo(length, i);
      if (pattern === "cross") {
        ctx.moveTo(i, -length);
        ctx.lineTo(i, length);
      }
    }
    ctx.stroke();
  } else {
    const rain = pattern === "rain";
    const count = (rain ? 550 : 200) * density + 12;
    for (let i = 0; i < count; i++) {
      const y = (random() - 0.5) * length;
      const x = rain ? (random() - 0.5) * length : (0.04 + random() * 0.4) * width * (i % 2 ? -1 : 1);
      const tail = rain ? x + length * (0.025 + 0.16 * random()) : Math.sign(x) * length;
      const half = length * (0.00025 + weight * 0.008 * random()) * (rain ? 0.26 : 1);
      ctx.moveTo(x, y);
      ctx.lineTo(tail, y + half);
      ctx.lineTo(tail, y - half);
      ctx.closePath();
    }
    ctx.fill();
  }
}
