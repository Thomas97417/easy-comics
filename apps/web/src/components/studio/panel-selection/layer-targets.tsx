import { memo } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { groupCanvasLayers } from "@/lib/comic/layer-index";
import { doubleLobes, lobeAt } from "@/lib/comic/bubbles/double-geometry";
import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import { pointInLayer } from "@/lib/comic/geometry";
import { useLayerActivation } from "./use-layer-activation";
import { panelHit, visibleTargets, type PanelMasks } from "@/lib/comic/panels/picking";
import { isFrame } from "@/lib/comic/panels/contents";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { layerPosition } from "../selection";
import type { ImageAdjustment } from "../use-image-placement";
import type { useCanvasGesture } from "../use-canvas-gesture";
import type { PickRequest } from "./picker";

export type TargetProps = {
  editor: Pick<ComicEditor, "canvasGroupPath" | "layerIndex" | "selectedEntryIds" | "canTransformSelection">;
  layers: Layer[];
  protectedLayerIds: ReadonlySet<string>;
  selection: Layer[];
  scale: number;
  imageAdjustment?: ImageAdjustment;
  startGesture: ReturnType<typeof useCanvasGesture>["start"];
  onSelect: (id: string, toggle?: boolean) => void;
  onEditImage: (id: string) => void;
  onImport: (id: string, inside?: boolean) => void;
  masks: PanelMasks;
  fixedFrames: Set<string>;
  onPick: (request: PickRequest) => void;
  onHover: (id?: string) => void;
};

export const LayerTargets = memo(function LayerTargets(props: TargetProps) {
  const {
    editor,
    layers,
    protectedLayerIds,
    masks,
    fixedFrames,
    onHover,
    selection,
    scale,
    imageAdjustment,
    startGesture,
    onSelect,
  } = props;
  const { surface, localPoint, begin, release, doubleClick } = useLayerActivation(props);
  const selectedIds = new Set(selection.map((layer) => layer.id));
  const canMoveSelection = editor.canTransformSelection && selection.every((layer) => !fixedFrames.has(layer.id));
  const active = selection.length === 1 ? selection[0] : undefined;
  const ordered = visibleTargets(layers, masks, active);

  const editing = active && masks.get(active.id)?.parent.frame;

  return (
    <div ref={surface} className="absolute inset-0 overflow-hidden">
      {ordered.map((layer) => {
        const mask = masks.get(layer.id);
        const frame = mask?.parent.frame;
        const adjustment = imageAdjustment?.layer.id === layer.id ? imageAdjustment : undefined;
        const inSelection = selectedIds.has(layer.id);
        const preferred = inSelection || !frame || editing === frame ? layer : frame;
        const panel = frame ?? (isFrame(layer) ? layer : undefined);
        const [group] = editor.canvasGroupPath(preferred.id);
        const protectedByProposal = protectedLayerIds.has(layer.id);
        const blocked = protectedByProposal || protectedLayerIds.has(preferred.id);
        const movable =
          !blocked &&
          (!group || !editor.layerIndex.immovable.has(group.id)) &&
          !preferred.locked &&
          !fixedFrames.has(preferred.id) &&
          (!selectedIds.has(preferred.id) || canMoveSelection);
        const polygon = isFrame(layer) && layer.polygon;
        const clipPath = polygon
          ? `polygon(${polygon
              .map(({ x, y }) => (layer.flipX ? 1 - x : x) * 100 + "% " + (layer.flipY ? 1 - y : y) * 100 + "%")
              .join(",")})`
          : undefined;
        let target = (
          <div
            key={layer.id}
            data-layer-id={layer.id}
            data-frame-id={layer.kind === "panel" && !layer.locked && !protectedByProposal ? layer.id : undefined}
            className={cn(
              "pointer-events-auto absolute touch-none",
              movable && "cursor-move",
              blocked && "cursor-not-allowed",
              adjustment && "z-10",
            )}
            style={{ ...layerPosition(layer, scale), clipPath }}
            onPointerEnter={(event) => {
              if (
                event.pointerType === "mouse" &&
                !event.buttons &&
                !blocked &&
                !selectedIds.has(preferred.id) &&
                (!editing || panel === editing)
              )
                onHover(group?.id ?? preferred.id);
            }}
            onPointerLeave={() => onHover(undefined)}
            onPointerDown={(event) => {
              if (event.button !== 0 || !event.isPrimary) return;
              event.stopPropagation();
              onHover(undefined);
              begin(event);
              if (editing && editing !== panel && !event.shiftKey && !event.altKey) {
                onSelect(editing.id);
                return;
              }
              if (protectedByProposal) return;
              if (event.shiftKey) {
                onSelect(group?.id ?? preferred.id, true);
                return;
              }
              if (group) {
                const selected = editor.selectedEntryIds.has(group.id);
                if (!selected) onSelect(group.id);
                const index = editor.layerIndex;
                if (index.immovable.has(group.id) || (selected && !canMoveSelection)) return;
                const members = selected ? selection : groupCanvasLayers(index, group.id);
                if (members.length) startGesture(event, members[0], { kind: "move" }, members);
                return;
              }
              let picked = preferred;
              if (mask && (mask.overflow || editing)) {
                const point = localPoint(event);
                const hit = panelHit(mask.parent.points, point, event.pointerType === "touch" ? 10 : 6);
                if (hit === "edge") picked = mask.parent.frame;
                else if (hit === "outside" && mask.overflow) picked = layer;
              }
              if (protectedLayerIds.has(picked.id)) return;
              if (adjustment && picked === layer) {
                if (adjustment.placement)
                  startGesture(event, layer, { kind: "move-image", placement: adjustment.placement });
                return;
              }
              const selected = selectedIds.has(picked.id);
              if (!selected) onSelect(picked.id);
              if (fixedFrames.has(picked.id) || (selected && !canMoveSelection)) return;
              if (active?.id === picked.id && picked.kind === "bubble" && picked.bubbleStyle?.shape === "double") {
                const point = localPoint(event);
                const local = pointInLayer(picked, { x: point.x / scale, y: point.y / scale });
                const { box, style } = bubbleLayout(picked);
                const index = lobeAt(doubleLobes(box, style), local);
                if (index !== undefined) {
                  startGesture(event, picked, { kind: "bubble-lobe", index });
                  return;
                }
              }
              startGesture(event, picked, { kind: "move" }, selected ? selection : [picked]);
            }}
            onPointerUp={(event) => release(event, layer, panel)}
            onDoubleClick={(event) => doubleClick(event, layer, panel)}
          />
        );
        for (const clipPath of mask?.clips ?? []) {
          target = (
            <div key={layer.id} className="pointer-events-none absolute inset-0" style={{ clipPath }}>
              {target}
            </div>
          );
        }
        return target;
      })}
    </div>
  );
});
