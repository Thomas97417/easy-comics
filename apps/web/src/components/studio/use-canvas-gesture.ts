import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent, RefObject } from "react";
import { editDoubleBubble } from "@/lib/comic/bubbles/double-edit";
import type { LobeIndex } from "@/lib/comic/bubbles/double-geometry";
import { dragMangaPoint } from "@/lib/comic/bubbles/manga-edit";
import { dragBubbleTail } from "@/lib/comic/bubbles/tail-edit";
import type { BubbleTailControl } from "@/lib/comic/bubbles/tail-edit";
import { normalizeAngle, resizeFromHandle } from "@/lib/comic/geometry";
import type { Point, ResizeHandle } from "@/lib/comic/geometry";
import { moveImage, resizeImageFromHandle } from "@/lib/comic/image-placement";
import type { Geometry, ImagePlacement, Layer, LayerEdit, LayerUpdate } from "@/lib/comic/model";
import { selectionEdits } from "@/lib/comic/selection-transform";
import { snapDistanceInPixels, snapLayerPosition, snapLayerResize, snapSelectionMove } from "@/lib/comic/smart-guides";
import type { GuideTargets, SmartGuide } from "@/lib/comic/smart-guides";

type GestureAction =
  | { kind: "move" | "rotate" }
  | { kind: "bubble-tail"; control: BubbleTailControl }
  | { kind: "bubble-lobe"; index: LobeIndex; handle?: ResizeHandle }
  | { kind: "manga-point"; index: number }
  | { kind: "resize"; handle: ResizeHandle }
  | { kind: "resize-selection"; bounds: Geometry; handle: ResizeHandle }
  | { kind: "rotate-selection"; bounds: Geometry }
  | { kind: "move-image"; placement: ImagePlacement }
  | { kind: "resize-image"; placement: ImagePlacement; handle: ResizeHandle };

type Gesture = {
  pointer: number;
  target: Element;
  layer: Layer;
  layers: Layer[];
  action: GestureAction;
  scale: number;
  start: Point;
  center: Point;
  edits?: LayerEdit[];
};

type Options = {
  targets: GuideTargets;
  scale: number;
  selection?: Layer[];
  keepAspect: boolean;
  adjustingImage: boolean;
  editingPoints?: boolean;
  onCommit: (edits: LayerEdit[]) => void;
};

type Draft = { edits: LayerEdit[]; guides?: SmartGuide[] };

function angle(origin: Point, point: Point) {
  return Math.atan2(point.y - origin.y, point.x - origin.x) * (180 / Math.PI);
}

export function useCanvasGesture(
  artboard: RefObject<HTMLDivElement | null>,
  { targets, scale, selection, keepAspect, adjustingImage, editingPoints, onCommit }: Options,
) {
  const active = useRef<Gesture>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  useLayoutEffect(() => {
    const gesture = active.current;
    if (!gesture) return;
    const { action, target, pointer } = gesture;
    const imageGesture = action.kind === "move-image" || action.kind === "resize-image";
    const sameSelection =
      selection?.length === gesture.layers.length &&
      gesture.layers.every((layer, index) => selection[index] === layer);
    if (sameSelection && gesture.scale === scale && imageGesture === adjustingImage &&
        (action.kind !== "manga-point" || editingPoints))
      return;

    active.current = null;
    if (target.hasPointerCapture(pointer)) target.releasePointerCapture(pointer);
    setDraft(null);
  }, [selection, scale, adjustingImage, editingPoints]);

  const start = useCallback((event: PointerEvent, layer: Layer, action: GestureAction, layers = [layer]) => {
    const paper = artboard.current;
    if (
      !paper ||
      active.current ||
      layers.some((item) => item.locked) ||
      event.button !== 0 ||
      !event.isPrimary
    ) return;
    event.stopPropagation();
    const rect = paper.getBoundingClientRect();
    const pivot = "bounds" in action ? action.bounds : layer;
    active.current = {
      pointer: event.pointerId,
      target: event.currentTarget,
      layer,
      layers,
      action,
      scale,
      start: { x: event.clientX, y: event.clientY },
      center: {
        x: rect.left + (pivot.x + pivot.width / 2) * scale,
        y: rect.top + (pivot.y + pivot.height / 2) * scale,
      },
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, [artboard, scale]);

  function move(event: PointerEvent) {
    const gesture = active.current;
    if (!gesture || event.pointerId !== gesture.pointer) return;
    const { action, layer, layers, start, center } = gesture;
    if (event.pointerType === "touch" && !gesture.edits && (action.kind === "move" || action.kind === "bubble-lobe") &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) <= 6) return;
    const delta = {
      x: (event.clientX - start.x) / gesture.scale,
      y: (event.clientY - start.y) / gesture.scale,
    };
    if (!delta.x && !delta.y && !gesture.edits && (action.kind === "move" || action.kind === "resize"))
      return;

    let edits: LayerEdit[] | undefined;
    let patch: LayerUpdate | undefined;
    let guides: SmartGuide[] | undefined;
    if (action.kind === "move") {
      if (layers.length > 1) {
        const { offset, guides: moveGuides } = event.altKey
          ? { offset: { x: Math.round(delta.x), y: Math.round(delta.y) }, guides: [] }
          : snapSelectionMove(layers, delta, targets, gesture.scale);
        guides = moveGuides;
        edits = layers.map((item) => ({
          id: item.id,
          patch: { x: item.x + offset.x, y: item.y + offset.y },
        }));
      } else {
        const position = { x: layer.x + delta.x, y: layer.y + delta.y };
        if (event.altKey) {
          patch = { x: Math.round(position.x), y: Math.round(position.y) };
        } else {
          ({ patch, guides } = snapLayerPosition(layer, position, targets, gesture.scale));
        }
      }
    } else if (action.kind === "resize") {
      const preserveAspect = keepAspect || event.shiftKey;
      if (event.altKey) {
        patch = resizeFromHandle(layer, delta, action.handle, preserveAspect);
      } else {
        ({ patch, guides } = snapLayerResize(
          layer, delta, action.handle, preserveAspect, targets, gesture.scale,
        ));
      }
    } else if (action.kind === "resize-selection") {
      const { bounds, handle } = action;
      const { width } = resizeFromHandle(bounds, delta, handle, true, "fractional");
      edits = selectionEdits(layers, bounds, { width }, handle);
    } else if (action.kind === "rotate" || action.kind === "rotate-selection") {
      const current = angle(center, { x: event.clientX, y: event.clientY });
      const step = event.shiftKey ? 15 : 1;
      const initial = action.kind === "rotate-selection" ? action.bounds.rotation : layer.rotation;
      const rotation = normalizeAngle(Math.round((initial + current - angle(center, start)) / step) * step);
      if (action.kind === "rotate-selection") edits = selectionEdits(layers, action.bounds, { rotation });
      else patch = { rotation };
    } else if (action.kind === "manga-point" && layer.kind === "bubble") {
      if (Math.hypot(delta.x, delta.y) * gesture.scale > 1) {
        patch = dragMangaPoint(layer, action.index, delta);
        if (!patch) return; // Hold the last simple outline if two edges cross.
      }
    } else if (action.kind === "bubble-lobe" && layer.kind === "bubble") {
      patch = editDoubleBubble(layer, action.index, delta, action.handle, event.shiftKey);
    } else if (action.kind === "bubble-tail" && layer.kind === "bubble") {
      const snapDistance = event.altKey ? 0 : snapDistanceInPixels / gesture.scale;
      const bubbleStyle = dragBubbleTail(layer, action.control, delta, snapDistance);
      if (bubbleStyle) patch = { bubbleStyle };
    } else if (
      layer.kind === "image" &&
      (action.kind === "move-image" || action.kind === "resize-image")
    ) {
      const placement =
        action.kind === "move-image"
          ? moveImage(layer, action.placement, delta)
          : resizeImageFromHandle(layer, action.placement, delta, action.handle);
      if (placement !== action.placement) patch = { imagePlacement: placement };
    }
    gesture.edits = patch ? [{ id: layer.id, patch }] : edits;
    setDraft(gesture.edits ? { edits: gesture.edits, guides } : null);
  }

  function finish(event: PointerEvent, commit: boolean) {
    const gesture = active.current;
    if (!gesture || event.pointerId !== gesture.pointer) return;
    active.current = null;
    setDraft(null);
    if (commit && gesture.edits) onCommit(gesture.edits);
  }

  return { draft, start, move, finish };
}
