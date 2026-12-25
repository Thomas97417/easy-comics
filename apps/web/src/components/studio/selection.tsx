import type { CSSProperties, PointerEvent, ReactNode } from "react";
import type { ResizeHandle } from "@/lib/comic/geometry";
import type { Geometry } from "@/lib/comic/model";
import { resizeCursor, rotationCursor } from "@/lib/comic/selection-cursors";
import { cn } from "@/lib/utils";

export function layerPosition(layer: Geometry, scale: number): CSSProperties {
  return {
    left: layer.x * scale,
    top: layer.y * scale,
    width: layer.width * scale,
    height: layer.height * scale,
    transform: `rotate(${layer.rotation}deg)`,
  };
}

export const resizeCorners = [
  { x: -1, y: -1, position: "top-0 left-0", label: "Coin supérieur gauche" },
  { x: 1, y: -1, position: "top-0 left-full", label: "Coin supérieur droit" },
  { x: -1, y: 1, position: "top-full left-0", label: "Coin inférieur gauche" },
  { x: 1, y: 1, position: "top-full left-full", label: "Coin inférieur droit" },
] as const;

const edges = [
  { x: -1, y: 0, position: "top-1/2 left-0 h-3.5 w-2", label: "Bord gauche" },
  { x: 1, y: 0, position: "top-1/2 left-full h-3.5 w-2", label: "Bord droit" },
  { x: 0, y: -1, position: "top-0 left-1/2 h-2 w-3.5", label: "Bord supérieur" },
  { x: 0, y: 1, position: "top-full left-1/2 h-2 w-3.5", label: "Bord inférieur" },
] as const;

const handleClass =
  "pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 touch-none border-[1.5px] border-primary bg-background after:absolute after:-inset-2 hover:ring-2 hover:ring-primary/25";

type Props = {
  children?: ReactNode;
  layer: Geometry;
  scale: number;
  showEdges?: boolean;
  resizeLabel?: string;
  rotateLabel?: string;
  onResize?: (event: PointerEvent, handle: ResizeHandle) => void;
  onRotate?: (event: PointerEvent) => void;
};

export function Selection({
  children,
  layer,
  scale,
  showEdges,
  resizeLabel = "Redimensionner",
  rotateLabel = "Faire pivoter le calque",
  onResize,
  onRotate,
}: Props) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-10 outline-[1.5px] outline-primary",
        !onResize && "outline-dashed",
      )}
      style={layerPosition(layer, scale)}
    >
      {onRotate && (
        <>
          {/* Place the outer targets behind the visible handles so resizing takes priority. */}
          {resizeCorners.map((corner) => (
            <div
              key={corner.label}
              title={`Faire pivoter · ${corner.label}`}
              className={cn(
                "absolute size-7 -translate-1/2 touch-none rounded-full pointer-fine:pointer-events-auto",
                corner.position,
              )}
              style={{
                marginLeft: corner.x * 8,
                marginTop: corner.y * 8,
                cursor: rotationCursor(corner, layer.rotation),
              }}
              onPointerDown={onRotate}
            />
          ))}
          <div className="absolute -top-4 left-1/2 h-4 w-px bg-primary" />
          <div
            title={rotateLabel}
            className={cn(handleClass, "-top-4 left-1/2 size-2.5 rounded-full")}
            style={{ cursor: rotationCursor({ x: 0, y: -1 }, layer.rotation) }}
            onPointerDown={onRotate}
          />
        </>
      )}
      {onResize &&
        (showEdges ? [...edges, ...resizeCorners] : resizeCorners).map((handle) => (
          <div
            key={handle.label}
            title={`${resizeLabel} · ${handle.label}`}
            className={cn(
              handleClass,
              "size-2 rounded-[1px]",
              handle.position,
              onRotate && handle.x !== 0 && handle.y !== 0 && "pointer-fine:after:-inset-1",
            )}
            style={{ cursor: resizeCursor(handle, layer.rotation) }}
            onPointerDown={(event) => onResize(event, handle)}
          />
        ))}
      {children}
    </div>
  );
}
