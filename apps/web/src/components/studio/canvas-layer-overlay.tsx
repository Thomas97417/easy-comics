import { memo } from "react";
import { imageSelectionBounds } from "@/lib/comic/image-placement";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { BubbleTailHandles } from "./bubbles/bubble-tail-handles";
import { layerPosition, Selection } from "./selection";
import type { useCanvasGesture } from "./use-canvas-gesture";
import type { ImageAdjustment } from "./use-image-placement";

type OverlayProps = {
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
  layers, protectedLayerIds,
  selection,
  scale,
  imageAdjustment,
  startGesture,
  onSelect,
  onEditImage,
  onImport,
}: Omit<OverlayProps, "selected" | "primaryId">) {
  const selectedIds = new Set(selection.map((layer) => layer.id));
  const canMoveSelection = selection.every((layer) => !layer.locked);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {layers.filter((layer) => !layer.hidden).map((layer) => {
        const adjustment = imageAdjustment?.layer.id === layer.id ? imageAdjustment : undefined;
        const inSelection = selectedIds.has(layer.id);
        const protectedByProposal = protectedLayerIds.has(layer.id);
        const movable = !protectedByProposal && !layer.locked && (!inSelection || canMoveSelection);
        return (
          <div
            key={layer.id}
            data-layer-id={layer.id}
            data-frame-id={layer.kind === "panel" && !layer.locked && !protectedByProposal ? layer.id : undefined}
            className={cn(
              "absolute touch-none",
              movable && "cursor-move",
              protectedByProposal && "cursor-not-allowed",
              adjustment && "z-10",
            )}
            style={layerPosition(layer, scale)}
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
              if (layer.kind === "panel") onImport(layer.id);
              if (layer.kind === "image") onEditImage(layer.id);
            }}
          />
        );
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
