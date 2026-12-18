import { memo, useContext, useMemo } from "react";
import { layerLocations, panelFrame } from "@/lib/comic/layer-stack";
import { framePoint, rectangle } from "@/lib/comic/panels/geometry";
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
  const masks = useMemo(() => {
    const byId = new Map<string, string[]>();
    for (const { entry, ancestors } of layerLocations(entries)) {
      if (entry.kind === "group") continue;
      const clips: string[] = [];
      for (const group of ancestors) {
        const frame = panelFrame(group);
        if (!frame || frame === entry) continue;
        if (frame.hidden) clips.push("inset(100%)");
        else if (!(entry.overflow && group === ancestors.at(-1))) {
          const points = (frame.polygon ?? rectangle).map(p => framePoint(frame, p));
          clips.push(`polygon(${points.map(p => p.x * scale + "px " + p.y * scale + "px").join(",")})`);
        }
      }
      if (clips.length) byId.set(entry.id, clips);
    }
    return byId;
  }, [entries, scale]);
  const selectedIds = new Set(selection.map((layer) => layer.id));
  const canMoveSelection = selection.every((layer) => !layer.locked);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {layers.filter((layer) => !layer.hidden).map((layer) => {
        const adjustment = imageAdjustment?.layer.id === layer.id ? imageAdjustment : undefined;
        const inSelection = selectedIds.has(layer.id);
        const protectedByProposal = protectedLayerIds.has(layer.id);
        const movable = !protectedByProposal && !layer.locked && (!inSelection || canMoveSelection);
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
              protectedByProposal && "cursor-not-allowed",
              (adjustment || (inSelection && selection.length === 1 && isFrame(layer) &&
                entries.some(entry => entry.kind === "group" && panelFrame(entry)?.id === layer.id))) && "z-10",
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
              if (!inSelection) onSelect(layer.id);
              if (!adjustment) {
                startGesture(event, layer, { kind: "move" }, inSelection ? selection : [layer]);
              } else if (adjustment.placement) {
                startGesture(event, layer, { kind: "move-image", placement: adjustment.placement });
              }
            }}
            onDoubleClick={() => {
              if (protectedByProposal || layer.locked || selection.length > 1) return;
              if (layer.kind === "text" && layer.sound) create("editSound");
              if (layer.kind === "effect") create("editEffect");
              if (layer.kind === "panel") onImport(layer.id);
              if (layer.kind === "image") onEditImage(layer.id);
            }}
          />
        );
        for (const mask of masks.get(layer.id) ?? []) {
          target = <div key={layer.id} className="pointer-events-none absolute inset-0" style={{ clipPath: mask }}>{target}</div>;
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
