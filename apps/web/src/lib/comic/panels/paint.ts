import type { Layer, LayerEntry, FrameLayer } from "../model";
import { panelFrame } from "../layer-stack";

export function positionLayer(context: CanvasRenderingContext2D, layer: Layer) {
  const { width, height } = layer;
  context.translate(layer.x + width / 2, layer.y + height / 2);
  context.rotate((layer.rotation * Math.PI) / 180);
  context.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
  context.translate(-width / 2, -height / 2);
}

export function outline(layer: Layer, inset: number) {
  const { width, height } = layer;
  const path = new Path2D();
  if ("polygon" in layer && layer.polygon?.length) {
    layer.polygon.forEach(({ x, y }, i) => {
      if (!i) path.moveTo(x * width, y * height);
      else path.lineTo(x * width, y * height);
    });
    path.closePath();
  } else {
    const radius = "radius" in layer ? Math.min(layer.radius, width / 2 - inset, height / 2 - inset) : 0;
    path.roundRect(inset, inset, width - inset * 2, height - inset * 2, radius);
  }
  return path;
}

export function strokeFrame(ctx: CanvasRenderingContext2D, layer: Layer, path: Path2D, border: number) {
  if (!border) return;
  const polygon = "polygon" in layer && layer.polygon?.length;
  if (polygon) ctx.clip(path);
  ctx.lineWidth = polygon ? 2 * border : border;
  ctx.strokeStyle = layer.borderColor;
  ctx.lineJoin = "round";
  ctx.stroke(path);
}

type Painter = (context: CanvasRenderingContext2D, layer: Layer) => void;

function paintPanel(ctx: CanvasRenderingContext2D, frame: FrameLayer, contents: LayerEntry[], paint: Painter) {
  if (frame.hidden) return;
  paint(ctx, { ...frame, border: 0 });
  const border = Math.min(frame.border, frame.width / 4, frame.height / 4);
  const path = outline(frame, border / 2);
  const outside: LayerEntry[] = [];
  const inside = contents.filter((entry) => {
    if (entry.kind === "group" || !entry.overflow) return true;
    outside.push(entry);
    return false;
  });
  ctx.save();
  const original = ctx.getTransform();
  positionLayer(ctx, frame);
  ctx.clip(path);
  ctx.setTransform(original);
  paintStack(ctx, inside, paint);
  ctx.restore();
  if (border) {
    ctx.save();
    positionLayer(ctx, frame);
    ctx.globalAlpha = frame.opacity / 100;
    strokeFrame(ctx, frame, path, border);
    ctx.restore();
  }
  paintStack(ctx, outside, paint);
}

export function paintStack(ctx: CanvasRenderingContext2D, entries: LayerEntry[], paint: Painter) {
  for (const entry of entries) {
    if (entry.kind !== "group") {
      if (!entry.hidden) paint(ctx, entry);
      continue;
    }
    const frame = panelFrame(entry);
    if (frame) paintPanel(ctx, frame, entry.layers.slice(1), paint);
    else paintStack(ctx, entry.layers, paint);
  }
}
