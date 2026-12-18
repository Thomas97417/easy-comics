import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import { selectionBounds } from "@/lib/comic/geometry";
import type { Layer } from "@/lib/comic/model";
import { BubbleTailHandles, bubbleTailControls } from "../bubbles/bubble-tail-handles";
import { DoubleBubbleHandles } from "../bubbles/double-bubble-handles";
import { Selection } from "../selection";
import type { useCanvasGesture } from "../use-canvas-gesture";
import type { ImageAdjustment } from "../use-image-placement";

type SelectionProps = {
  layer: Layer;
  scale: number;
  single: boolean;
  startGesture: ReturnType<typeof useCanvasGesture>["start"];
  imageAdjustment?: ImageAdjustment;
};

export function CanvasSelection({ layer, scale, single, imageAdjustment, startGesture }: SelectionProps) {
  if (layer.locked) return <Selection layer={layer} scale={scale} />;

  if (layer.kind === "image" && imageAdjustment?.layer.id === layer.id) {
    const placement = layer.imagePlacement ?? imageAdjustment.placement;
    return (
      <>
        <Selection layer={layer} scale={scale} />
        {placement && (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
            <Selection
              layer={selectionBounds(layer, placement)}
              scale={scale}
              resizeLabel="Redimensionner l’image"
              onResize={(event, handle) => startGesture(event, layer, { kind: "resize-image", placement, handle })}
            />
          </div>
        )}
      </>
    );
  }

  const layout = layer.kind === "bubble" && bubbleLayout(layer);
  const tail = layout && bubbleTailControls(layout, scale);
  return (
    <Selection
      layer={layer}
      scale={scale}
      showEdges={layer.kind === "panel" || layer.kind === "image"}
      onResize={(event, handle) => startGesture(event, layer, { kind: "resize", handle })}
      onRotate={(event) => startGesture(event, layer, { kind: "rotate" })}
    >
      {single && layer.kind === "bubble" && layout && layout.style.shape === "double" && (
        <DoubleBubbleHandles
          layer={layer}
          layout={layout}
          scale={scale}
          tailHandles={tail ? tail.controls.map(control => control.handle) : []}
          startGesture={startGesture}
        />
      )}
      {layer.kind === "bubble" && tail && (
        <BubbleTailHandles
          layer={layer}
          scale={scale}
          tail={tail}
          onPointerDown={(event, control) => startGesture(event, layer, { kind: "bubble-tail", control })}
        />
      )}
    </Selection>
  );
}
