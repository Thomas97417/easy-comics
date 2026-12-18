import { imageSelectionBounds } from "@/lib/comic/image-placement";
import type { Layer } from "@/lib/comic/model";
import { BubbleTailHandles } from "../bubbles/bubble-tail-handles";
import { Selection } from "../selection";
import type { useCanvasGesture } from "../use-canvas-gesture";
import type { ImageAdjustment } from "../use-image-placement";

type SelectionProps = {
  layer: Layer;
  scale: number;
  startGesture: ReturnType<typeof useCanvasGesture>["start"];
  imageAdjustment?: ImageAdjustment;
};

export function CanvasSelection({ layer, scale, imageAdjustment, startGesture }: SelectionProps) {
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
              onResize={(event, handle) => startGesture(event, layer, { kind: "resize-image", placement, handle })}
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
