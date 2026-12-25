import { framePoint, transformGeometry, unionBounds } from "../geometry";
import { newFrameIds } from "./cuts";
import type { simulatePlan } from "./validate";

const percentages = { x: 0, y: 0, width: 100, height: 100, rotation: 0, flipX: false, flipY: false };

// Carry placement, never approved dialogue or sound text, into the image request.
// The provider draws one continuous image even when it will be cut into panels.
export function overlayNotes({ plan, targets }: ReturnType<typeof simulatePlan>, id: string) {
  const frame = targets.get(id);
  if (!frame) return [];
  const pieces = new Set([id]);
  for (const command of plan.commands) {
    if (command.tool === "cutPanel" && pieces.has(command.id)) {
      for (const piece of newFrameIds(command)) pieces.add(piece);
    }
  }
  let canvas = frame;
  if (pieces.size > 1) {
    const frames = [...pieces].map(key => targets.get(key)!);
    if (frames.some(f => f.rotation || f.flipX || f.flipY)) return [];
    canvas = { ...frame, ...unionBounds(frames) };
  }
  const notes: string[] = [];
  for (const command of plan.commands) {
    if (command.pageId !== frame.pageId || !("text" in command || command.tool === "addEffect")) continue;
    const layer = targets.get(command.id);
    if (!layer || layer.hidden || ("opacity" in command && command.opacity === 0)) continue;
    const mask = layer.parent && targets.get(layer.parent)?.frameId;
    if (mask && !pieces.has(mask)) continue;
    const box = transformGeometry(layer, canvas, percentages);
    const radial = command.tool === "addEffect" && command.effect;
    if (radial && !["focus", "burst"].includes(radial.pattern)) continue;
    const point = framePoint(box, radial
      ? { x: (radial.centerX ?? 50) / 100, y: (radial.centerY ?? 50) / 100 }
      : { x: .5, y: .5 });
    if (point.x < 0 || point.x > 100 || point.y < 0 || point.y > 100) continue;
    const position = `x ${Math.round(point.x)} %, y ${Math.round(point.y)} %`;
    notes.push(radial
      ? `Place le point fort de l’action vers ${position}. Les rayons seront ajoutés séparément.`
      : `Garde un fond simple vers ${position} (zone ${Math.round(box.width)} % × ${Math.round(box.height)} %) pour le lettrage.`);
    if (notes.length === 8) break;
  }
  return notes.length ? ["Repères depuis le haut gauche du dessin, sans tracer de zone ni masquer de visage.", ...notes] : [];
}
