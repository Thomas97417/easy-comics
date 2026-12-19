import { Move } from "lucide-react";
import { doubleLobes, lobeCenter, lobeDistance } from "@/lib/comic/bubbles/double-geometry";
import type { BubbleLayout } from "@/lib/comic/bubbles/layout";
import { reflect, type Point } from "@/lib/comic/geometry";
import type { BubbleLayer } from "@/lib/comic/model";
import { resizeCursor } from "@/lib/comic/selection-cursors";
import { cn } from "@/lib/utils";
import type { useCanvasGesture } from "../use-canvas-gesture";

const corners = [
  { x: -1, y: -1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: 1, y: 1 },
] as const;

type Props = {
  layer: BubbleLayer;
  layout: BubbleLayout;
  scale: number;
  tailHandles: Point[];
  startGesture: ReturnType<typeof useCanvasGesture>["start"];
};

export function DoubleBubbleHandles({ layer, layout, scale, tailHandles, startGesture }: Props) {
  const lobes = doubleLobes(layout.box, layout.style);
  return (
    <>
      <div
        title="Déplacer la double bulle"
        className="pointer-events-auto absolute -top-4 left-1/4 flex size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full border border-primary bg-background text-primary shadow-sm active:cursor-grabbing"
        onPointerDown={(event) => startGesture(event, layer, { kind: "move" })}
      >
        <Move className="size-3" />
      </div>
      {([0, 1] as const).map(index => {
        const part = lobes[index];
        const center = lobeCenter(part);
        return corners.map((handle, i) => {
          const point = {
            x: center.x + handle.x * part.width * Math.SQRT1_2 / 2,
            y: center.y + handle.y * part.height * Math.SQRT1_2 / 2,
          };
          const visible = lobeDistance(lobes[1 - index], point) > 1.02 &&
            tailHandles.every(p => Math.hypot(p.x - point.x, p.y - point.y) * scale >= 15);
          return (
            <div
              key={index + "-" + i}
              data-lobe-handle={index}
              title={index ? "Redimensionner la seconde bulle" : "Redimensionner la première bulle"}
              className={cn(
                "absolute size-2.5 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-[1.5px] border-primary bg-background after:absolute after:-inset-1.5 hover:ring-2 hover:ring-primary/25",
                visible ? "pointer-events-auto" : "invisible",
              )}
              style={{
                left: (layer.flipX ? layer.width - point.x : point.x) * scale,
                top: (layer.flipY ? layer.height - point.y : point.y) * scale,
                cursor: resizeCursor(reflect(layer, handle), layer.rotation),
              }}
              onPointerDown={event => startGesture(event, layer, { kind: "bubble-lobe", index, handle })}
            />
          );
        });
      })}
    </>
  );
}
