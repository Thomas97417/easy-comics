// Use the very same closed path for the graphite and the fine broken strokes
// along its edges. This keeps the texture continuous through the tail.
export function strokePencil(ctx: CanvasRenderingContext2D, path: Path2D) {
  const width = ctx.lineWidth;
  const opacity = ctx.globalAlpha;
  ctx.save();
  ctx.globalAlpha = opacity * 0.82;
  ctx.lineWidth = width * 0.55;
  ctx.stroke(path);
  const grain = Math.min(5, width);
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.4;
    const offset = grain * (0.12 + 0.065 * i);
    ctx.save();
    ctx.translate(offset * Math.cos(angle), offset * Math.sin(angle));
    ctx.globalAlpha = opacity * (i < 5 ? 0.47 : 0.28);
    ctx.lineWidth = width * (i < 5 ? 0.42 : 0.16);
    ctx.setLineDash([9 + i, 3.7, 0.9, 1.8, 2.1, 2.7 + i, 16 + 3 * i, 4.1].map(n => n * grain / 3));
    ctx.lineDashOffset = grain * (i * 7.3);
    ctx.stroke(path);
    ctx.restore();
  }
  ctx.restore();
}
