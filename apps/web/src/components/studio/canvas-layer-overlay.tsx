import { imageSelectionBounds } from "@/lib/comic/image-placement";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { layerPosition, Selection } from "./selection";
import type { useCanvasGesture } from "./use-canvas-gesture";
import type { ImageAdjustment } from "./use-image-placement";

type OverlayProps = {
  layers: Layer[];
  selected?: Layer;
  scale: number;
  imageAdjustment?: ImageAdjustment;
  startGesture: ReturnType<typeof useCanvasGesture>["start"];
  onSelect: (id: string) => void;
  onEditImage: (id: string) => void;
  onImport: (id: string) => void;
};

export function CanvasLayerOverlay({
  layers,
  selected,
  scale,
  imageAdjustment,
  startGesture,
  onSelect,
  onEditImage,
  onImport,
}: OverlayProps) {
  return (
    <>
      <div className="absolute inset-0 overflow-hidden">
        {layers.filter((layer) => !layer.hidden).map((layer) => {
          const adjustment = imageAdjustment?.layer.id === layer.id ? imageAdjustment : undefined;
          return (
            <div
              key={layer.id}
              data-frame-id={layer.kind === "panel" && !layer.locked ? layer.id : undefined}
              className={cn("absolute touch-none", !layer.locked && "cursor-move", adjustment && "z-10")}
              style={layerPosition(layer, scale)}
              onPointerDown={(event) => {
                if (event.button !== 0 || !event.isPrimary) return;
                event.stopPropagation();
                onSelect(layer.id);
                if (!adjustment) startGesture(event, layer, { kind: "move" });
                else if (adjustment.placement) {
                  startGesture(event, layer, { kind: "move-image", placement: adjustment.placement });
                }
              }}
              onDoubleClick={() => {
                if (layer.locked) return;
                if (layer.kind === "panel") onImport(layer.id);
                if (layer.kind === "image") onEditImage(layer.id);
              }}
            />
          );
        })}
      </div>
      {selected && (
        <CanvasSelection
          layer={selected}
          scale={scale}
          imageAdjustment={imageAdjustment}
          startGesture={startGesture}
        />
      )}
    </>
  );
}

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
    />
  );
}
