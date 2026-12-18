import { memo, useContext, useMemo, useRef } from "react";
import { panelHit, panelMasks, visibleTargets } from "@/lib/comic/panels/picking";
import { isFrame } from "@/lib/comic/panels/contents";
import { CreationContext } from "./creation/creation-dialog";
import { imageSelectionBounds } from "@/lib/comic/image-placement";
import type { Layer, LayerEntry } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { BubbleTailHandles } from "./bubbles/bubble-tail-handles";
import { layerPosition, Selection } from "./selection";
import type { useCanvasGesture } from "./use-canvas-gesture";
import type { ImageAdjustment } from "./use-image-placement";

type OverlayProps = {
  entries: LayerEntry[];
  layers: Layer[];
  protectedLayerIds: ReadonlySet<string>;
  selection: Layer[];
  selected: Layer[];
  primaryId?: string;
  scale: number;
  imageAdjustment?: ImageAdjustment;
  startGesture: ReturnType<typeof useCanvasGesture>["start"];
  onSelect: (id: string, toggle?: boolean) => void;
  onEditImage: (id: string) => void;
  onImport: (id: string) => void;
};

export function CanvasLayerOverlay({ selected, primaryId, ...targets }: OverlayProps) {
  const { scale, imageAdjustment, startGesture } = targets;
  return (
    <>
      <LayerTargets {...targets} />
      {selected.map((layer) =>
        layer.id === primaryId ? (
          <CanvasSelection
            key={layer.id}
            layer={layer}
            scale={scale}
            imageAdjustment={imageAdjustment}
            startGesture={startGesture}
          />
        ) : (
          <Selection key={layer.id} layer={layer} scale={scale} />
        ),
      )}
    </>
  );
}

const LayerTargets = memo(function LayerTargets({
  entries, layers, protectedLayerIds,
  selection,
  scale,
  imageAdjustment,
  startGesture,
  onSelect,
  onEditImage,
  onImport,
}: Omit<OverlayProps, "selected" | "primaryId">) {
  const create = useContext(CreationContext);
  const surface = useRef<HTMLDivElement>(null);
  const masks = useMemo(() => panelMasks(entries, layers, scale), [entries, layers, scale]);
  const selectedIds = new Set(selection.map((layer) => layer.id));
  const canMoveSelection = selection.every((layer) => !layer.locked);
  const active = selection.length === 1 ? selection[0] : undefined;
  const ordered = visibleTargets(layers, masks, active);

  return (
    <div ref={surface} className="absolute inset-0 overflow-hidden">
      {ordered.map((layer) => {
        const mask = masks.get(layer.id);
        const frame = mask?.parent.frame;
        const adjustment = imageAdjustment?.layer.id === layer.id ? imageAdjustment : undefined;
        const inSelection = selectedIds.has(layer.id);
        const preferred = inSelection || !frame ? layer : frame;
        const protectedByProposal = protectedLayerIds.has(layer.id);
        const blocked = protectedByProposal || protectedLayerIds.has(preferred.id);
        const movable = !blocked && !preferred.locked && (!selectedIds.has(preferred.id) || canMoveSelection);
        const polygon = isFrame(layer) && layer.polygon;
        const clipPath = polygon ? `polygon(${polygon.map(({x,y}) =>
          (layer.flipX ? 1-x : x) * 100 + "% " + (layer.flipY ? 1-y : y) * 100 + "%").join(",")})` : undefined;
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
            onPointerDown={(event) => {
              if (event.button !== 0 || !event.isPrimary) return;
              event.stopPropagation();
              if (protectedByProposal) return;
              if (event.shiftKey) {
                onSelect(layer.id, true);
                return;
              }
              let picked = preferred;
              if (mask && (mask.overflow || (inSelection && selection.length === 1))) {
                const rect = surface.current!.getBoundingClientRect();
                const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
                const hit = panelHit(mask.parent.points, point, event.pointerType === "touch" ? 10 : 6);
                if (hit === "edge") picked = mask.parent.frame;
                else if (hit === "outside" && mask.overflow) picked = layer;
              }
              if (protectedLayerIds.has(picked.id)) return;
              if (adjustment && picked === layer) {
                if (adjustment.placement) startGesture(event, layer, { kind: "move-image", placement: adjustment.placement });
                return;
              }
              const selected = selectedIds.has(picked.id);
              if (!selected) onSelect(picked.id);
              startGesture(event, picked, { kind: "move" }, selected ? selection : [picked]);
            }}
            onDoubleClick={(event) => {
              if (event.shiftKey || protectedByProposal || selection.length > 1 || adjustment) return;
              if (!inSelection) onSelect(layer.id);
              if (layer.locked) return;
              if (layer.kind === "text" && layer.sound) create("editSound");
              if (layer.kind === "effect") create("editEffect");
              if (layer.kind === "panel") onImport(layer.id);
              if (layer.kind === "image") onEditImage(layer.id);
            }}
          />
        );
        for (const clipPath of mask?.clips ?? []) {
          target = <div key={layer.id} className="pointer-events-none absolute inset-0" style={{ clipPath }}>{target}</div>;
        }
        return target;
      })}
    </div>
  );
});

type SelectionProps = Pick<OverlayProps, "scale" | "startGesture" | "imageAdjustment"> & {
  layer: Layer;
};

function CanvasSelection({ layer, scale, imageAdjustment, startGesture }: SelectionProps) {
  if (layer.locked) return <Selection layer={layer} scale={scale} />;

  if (layer.kind === "image" && imageAdjustment?.layer.id === layer.id) {
    const placement = layer.imagePlacement ?? imageAdjustment.placement;
    return (
      <>
        <Selection layer={layer} scale={scale} />
        {placement && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            <Selection
              layer={imageSelectionBounds(layer, placement)}
              scale={scale}
              resizeLabel="Redimensionner l’image"
              onResize={(event, handle) =>
                startGesture(event, layer, { kind: "resize-image", placement, handle })
              }
            />
          </div>
        )}
      </>
    );
  }

  return (
    <Selection
      layer={layer}
      scale={scale}
      showEdges={layer.kind === "panel" || layer.kind === "image"}
      onResize={(event, handle) => startGesture(event, layer, { kind: "resize", handle })}
      onRotate={(event) => startGesture(event, layer, { kind: "rotate" })}
    >
      {layer.kind === "bubble" && (
        <BubbleTailHandles
          layer={layer}
          scale={scale}
          onPointerDown={(event, control) => startGesture(event, layer, { kind: "bubble-tail", control })}
        />
      )}
    </Selection>
  );
}
