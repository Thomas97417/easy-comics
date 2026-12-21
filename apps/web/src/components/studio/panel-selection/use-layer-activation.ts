import { useContext, useRef, type MouseEvent, type PointerEvent } from "react";
import type { Point } from "@/lib/comic/geometry";
import type { FrameLayer, Layer } from "@/lib/comic/model";
import { layersAtPoint, panelContents } from "@/lib/comic/panels/selection";
import { CreationContext } from "../creation/creation-dialog";
import type { TargetProps } from "./layer-targets";

type Tap = Point & { time: number; layerId: string };

export function useLayerActivation({
  editor,
  layers,
  selection,
  scale,
  protectedLayerIds,
  imageAdjustment,
  masks,
  onSelect,
  onEditImage,
  onImport,
  onPick,
}: TargetProps) {
  const create = useContext(CreationContext);
  const surface = useRef<HTMLDivElement>(null);
  const start = useRef<{ point: Point; id?: string; time: number } | null>(null);
  const lastDoubleTap = useRef(-Infinity);
  const previous = useRef<Tap | null>(null);
  const active = selection.length === 1 ? selection[0] : undefined;

  function localPoint(event: MouseEvent) {
    const rect = surface.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function candidates(panel: FrameLayer, point: Point) {
    return layersAtPoint(panel, panelContents(layers, masks, panel), { x: point.x / scale, y: point.y / scale });
  }

  function activate(event: MouseEvent, layer: Layer, panel?: FrameLayer) {
    if (event.shiftKey || event.altKey || protectedLayerIds.has(layer.id)) return;
    const target = panel?.id ?? layer.id;
    const [group, nested] = editor.canvasGroupPath(target);
    if (group) {
      onSelect(nested?.id ?? target);
      return;
    }
    if (selection.length > 1) return;
    const point = localPoint(event);
    const hits = panel ? candidates(panel, point) : [];
    if (panel && hits.length > 1) {
      onPick({ frameId: panel.id, point, ids: hits.map((item) => item.id) });
      return;
    }
    if (hits.length === 1 && hits[0].id !== active?.id) {
      onSelect(hits[0].id);
      return;
    }
    if (imageAdjustment?.layer.id === layer.id) return;
    if (active?.id !== layer.id) onSelect(layer.id);
    if (layer.locked) return;
    if (layer.kind === "text" && layer.sound) create("editSound");
    if (layer.kind === "effect") create("editEffect");
    if (layer.kind === "panel") onImport(layer.id);
    if (layer.kind === "image") onEditImage(layer.id);
  }

  function begin(event: PointerEvent) {
    start.current = { point: localPoint(event), id: active?.id, time: event.timeStamp };
    if (event.pointerType !== "touch") previous.current = null;
  }

  function release(event: PointerEvent, layer: Layer, panel?: FrameLayer) {
    const down = start.current;
    start.current = null;
    if (!down || !event.isPrimary || event.shiftKey) return;
    const point = localPoint(event);
    const travel = Math.hypot(point.x - down.point.x, point.y - down.point.y);
    // Alt still disables snapping during a drag.
    if (event.altKey && panel && travel < 3) {
      const hits = candidates(panel, point).filter((item) => !protectedLayerIds.has(item.id));
      const index = hits.findIndex((item) => item.id === down.id);
      if (hits.length) onSelect(hits[(index + 1) % hits.length].id);
      return;
    }
    if (event.pointerType !== "touch") return;
    const tap = previous.current;
    previous.current = null;
    if (travel > 6 || event.timeStamp - down.time > 400) return;
    if (
      tap &&
      tap.layerId === layer.id &&
      event.timeStamp - tap.time < 400 &&
      Math.hypot(tap.x - point.x, tap.y - point.y) < 22
    ) {
      activate(event, layer, panel);
      lastDoubleTap.current = event.timeStamp;
    } else previous.current = { ...point, time: event.timeStamp, layerId: layer.id };
  }

  function doubleClick(event: MouseEvent, layer: Layer, panel?: FrameLayer) {
    // Some mobile browsers synthesize a dblclick after the two touch events.
    if (event.timeStamp - lastDoubleTap.current > 500) activate(event, layer, panel);
  }
  return { surface, localPoint, begin, release, doubleClick };
}
