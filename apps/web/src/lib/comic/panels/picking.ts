import { clamp, type Point } from "../geometry";
import { layerLocations, panelFrame } from "../layer-stack";
import type { FrameLayer, Layer, LayerEntry } from "../model";
import { isFrame } from "./contents";
import { framePoint, rectangle } from "./geometry";

type Outline = { frame: FrameLayer; points: Point[]; clip: string };

export type PanelMasks = ReturnType<typeof panelMasks>;

export function frameVertices(frame: FrameLayer, scale: number) {
  return (frame.polygon ?? rectangle).map((vertex) => {
    const p = framePoint(frame, vertex);
    return { x: p.x * scale, y: p.y * scale };
  });
}

export function panelMasks(entries: LayerEntry[], layers: Layer[], scale: number) {
  // Use the effective layers so inherited locks also apply to canvas gestures.
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  const outlines = new Map<string, Outline>();
  const masks = new Map<string, { clips: string[]; parent: Outline; overflow: boolean }>();
  for (const { entry, ancestors } of layerLocations(entries)) {
    if (entry.kind === "group") continue;
    const clips: string[] = [];
    let parent: Outline | undefined;
    let overflow = false;
    for (const group of ancestors) {
      const base = panelFrame(group);
      if (!base || base.id === entry.id) continue;
      const frame = byId.get(base.id);
      if (!isFrame(frame)) continue;
      let outline = outlines.get(frame.id);
      if (!outline) {
        const points = frameVertices(frame, scale);
        const clip = `polygon(${points.map(p => p.x + "px " + p.y + "px").join(",")})`;
        outline = { frame, points, clip };
        outlines.set(frame.id, outline);
      }
      parent = outline;
      overflow = !!entry.overflow && group === ancestors.at(-1);
      if (frame.hidden) clips.push("inset(100%)");
      else if (!overflow) clips.push(outline.clip);
    }
    if (parent) masks.set(entry.id, { parent, clips, overflow });
  }
  return masks;
}

// A child chosen in the layer list remains draggable under a full-size effect.
// Only change hit order inside its own panel, never the order of the artwork.
export function visibleTargets(layers: Layer[], masks: PanelMasks, active?: Layer) {
  const visible = layers.filter((layer) => !layer.hidden);
  const parent = active && masks.get(active.id)?.parent;
  if (!parent) return visible;
  const index = visible.findIndex((layer) => layer.id === active.id);
  if (index < 0) return visible;
  for (let i = visible.length - 1; i > index; i--) {
    if (masks.get(visible[i].id)?.parent !== parent) continue;
    const [selected] = visible.splice(index, 1);
    visible.splice(i, 0, selected);
    break;
  }
  return visible;
}

// Keep a narrow strip along the contour available even while editing a child.
// Distances use screen pixels so the grip stays usable at every zoom level.
export function panelHit(points: Point[], point: Point, grip: number) {
  let inside = false;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const dx = b.x - a.x, dy = b.y - a.y;
    const x = point.x - a.x, y = point.y - a.y;
    const t = clamp((x * dx + y * dy) / (dx * dx + dy * dy || 1), 0, 1);
    if (Math.hypot(x - t * dx, y - t * dy) <= grip) return "edge";
    if ((a.y > point.y) !== (b.y > point.y) && x < (y * dx) / dy) inside = !inside;
  }
  return inside ? "inside" : "outside";
}
