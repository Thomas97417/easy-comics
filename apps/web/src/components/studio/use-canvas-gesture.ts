import { useRef, useState } from "react";
import type { PointerEvent, RefObject } from "react";
import { normalizeAngle, resizeFromCorner } from "@/lib/comic/geometry";
import type { Geometry, Layer } from "@/lib/comic/model";
import type { GestureAction } from "./selection";

type Point = { x: number; y: number };
type Gesture = {
  pointer: number;
  layer: Layer;
  action: GestureAction;
  start: Point;
  center: Point;
  patch?: Partial<Geometry>;
};

function angle(origin: Point, point: Point) {
  return Math.atan2(point.y - origin.y, point.x - origin.x) * (180 / Math.PI);
}

export function useCanvasGesture(
  artboard: RefObject<HTMLDivElement | null>,
  scale: number,
  keepAspect: boolean,
  onCommit: (id: string, patch: Partial<Geometry>) => void,
) {
  const active = useRef<Gesture>(null);
  const [draft, setDraft] = useState<{ id: string; patch: Partial<Geometry> } | null>(null);

  function start(event: PointerEvent, layer: Layer, action: GestureAction) {
    const paper = artboard.current;
    if (!paper || layer.locked || event.button !== 0 || !event.isPrimary) return;
    event.stopPropagation();
    const rect = paper.getBoundingClientRect();
    active.current = {
      pointer: event.pointerId,
      layer,
      action,
      start: { x: event.clientX, y: event.clientY },
      center: {
        x: rect.left + (layer.x + layer.width / 2) * scale,
        y: rect.top + (layer.y + layer.height / 2) * scale,
      },
    };
    paper.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent) {
    const gesture = active.current;
    if (!gesture || event.pointerId !== gesture.pointer) return;
    const { action, layer, start, center } = gesture;
    const delta = { x: (event.clientX - start.x) / scale, y: (event.clientY - start.y) / scale };
    let patch: Partial<Geometry>;
    if (action.kind === "resize") {
      patch = resizeFromCorner(layer, delta, action.corner, keepAspect || event.shiftKey);
    } else if (action.kind === "rotate") {
      const current = angle(center, { x: event.clientX, y: event.clientY });
      const step = event.shiftKey ? 15 : 1;
      patch = {
        rotation: normalizeAngle(
          Math.round((layer.rotation + current - angle(center, start)) / step) * step,
        ),
      };
    } else {
      patch = { x: Math.round(layer.x + delta.x), y: Math.round(layer.y + delta.y) };
    }
    gesture.patch = patch;
    setDraft({ id: layer.id, patch });
  }

  function finish(event: PointerEvent, commit: boolean) {
    const gesture = active.current;
    if (!gesture || event.pointerId !== gesture.pointer) return;
    active.current = null;
    setDraft(null);
    if (commit && gesture.patch) onCommit(gesture.layer.id, gesture.patch);
  }

  return { draft, start, move, finish };
}
