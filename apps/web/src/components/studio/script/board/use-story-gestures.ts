import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from "react";
import type { Point, ResizeHandle } from "@/lib/comic/geometry";
import type { GuideTargets } from "@/lib/comic/smart-guides";
import { canvasPoint, type Camera, type Size } from "@/lib/comic/story/canvas";
import { storyGuideTargets } from "@/lib/comic/story/guides";
import type { Beat } from "@/lib/comic/story/plan";
import { applyPreview, previewCards, selectInBox, type CardPreview, type Marquee } from "@/lib/comic/story/selection";
import type { Board } from "./use-board";

type Gesture = Point & { camera: Camera; pointer: number };
type CardDrag = Gesture & { kind: "card"; cards: Beat[]; handle?: ResizeHandle; targets?: GuideTargets };
type BoxDrag = Gesture & { kind: "box"; start: Point; initial?: ReadonlySet<string> };
type Drag = CardDrag | BoxDrag | (Gesture & ({ kind: "pan" } | { kind: "link"; beat: Beat }));
type Options = {
  board: Board;
  canvas: RefObject<HTMLDivElement | null>;
  size: Size;
  camera: Camera;
  view: (camera: Camera) => void;
  snapping: boolean;
};

function additive(event: MouseEvent) {
  return event.shiftKey || event.ctrlKey || event.metaKey;
}

export function useStoryGestures({ board, canvas, size, camera, view, snapping }: Options) {
  const { plan, linking, selection, selecting, selectedIds } = board;
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const [moving, move] = useState<CardPreview>();
  const [marquee, sweep] = useState<Marquee>();
  const [placement, setPlacement] = useState<Point & { from?: string; choosing: boolean }>();

  function point(event: MouseEvent, at = camera) {
    return canvasPoint(at, canvas.current!.getBoundingClientRect(), event);
  }
  function place(event: MouseEvent, from?: Beat, choosing = true) {
    if (choosing) board.linkFrom(undefined);
    setPlacement({ ...point(event), from: from?.id, choosing });
  }
  function start(event: PointerEvent, beat?: Beat, action?: "link" | ResizeHandle) {
    event.stopPropagation();
    if (event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    moved.current = false;
    const gesture = { x: event.clientX, y: event.clientY, camera, pointer: event.pointerId };
    if (!beat) {
      drag.current = !linking && (selecting || additive(event))
        ? { ...gesture, kind: "box", start: point(event), initial: additive(event) ? selectedIds : undefined }
        : { ...gesture, kind: "pan" };
    } else if (action === "link") {
      drag.current = { ...gesture, kind: "link", beat };
    } else {
      let cards = [beat];
      if (!action && !linking) {
        if (selectedIds.has(beat.id)) cards = selection;
        else if (additive(event) || selecting) cards = [...selection, beat];
      }
      drag.current = { ...gesture, kind: "card", cards, handle: action };
    }
  }
  function cardChange(d: CardDrag, event: PointerEvent) {
    const { scale } = d.camera;
    const delta = { x: (event.clientX - d.x) / scale, y: (event.clientY - d.y) / scale };
    const enabled = snapping && !event.altKey;
    if (enabled) d.targets ??= storyGuideTargets(plan.beats, d.cards, d.camera, size);
    return previewCards(d.cards, delta, d.handle, scale, enabled ? d.targets : undefined);
  }
  function boxSelection(d: BoxDrag, event: PointerEvent) {
    return selectInBox(plan.beats, d.start, point(event, d.camera), d.initial);
  }
  function update(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const dx = event.clientX - d.x, dy = event.clientY - d.y;
    if (!moved.current && Math.hypot(dx, dy) < 4) return;
    moved.current = true;
    if (d.kind === "pan") view({ ...d.camera, x: d.camera.x + dx, y: d.camera.y + dy });
    else if (d.kind === "box") sweep(boxSelection(d, event));
    else if (d.kind === "link") place(event, d.beat, false);
    else move(cardChange(d, event));
  }
  function resetGesture() {
    drag.current = null;
    move(undefined);
    sweep(undefined);
    setPlacement(undefined);
  }
  function keyDown(event: KeyboardEvent) {
    if (!drag.current) {
      moved.current = false;
      return;
    }
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    moved.current = true;
    resetGesture();
  }
  function finish(event: PointerEvent) {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    resetGesture();
    if (event.type !== "pointerup" || !moved.current || d.kind === "pan") return;
    if (d.kind === "box") {
      board.selectCards(boxSelection(d, event).ids);
    } else if (d.kind === "link") {
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (!hit || !canvas.current?.contains(hit)) return;
      const target = hit.closest<HTMLElement>("[data-beat]")?.dataset.beat;
      if (target) board.select(target, d.beat);
      else place(event, d.beat);
    } else {
      const preview = cardChange(d, event);
      if (!linking && d.cards.some(b => !selectedIds.has(b.id))) board.selectCards(new Set(d.cards.map(b => b.id)));
      if (preview.patches.size) board.change(current => ({ ...current, beats: applyPreview(current.beats, preview) }));
    }
  }
  function click(event: MouseEvent, id: string, port = false) {
    if (moved.current) { moved.current = false; return; }
    if (port && !linking) { board.focus(id, "inspect"); board.linkFrom(id); }
    else if (!linking && (selecting || additive(event))) board.toggleCard(id);
    else board.select(id);
  }

  return { drag, moved, moving, marquee, placement, setPlacement, place, start, update, finish, click, keyDown };
}
