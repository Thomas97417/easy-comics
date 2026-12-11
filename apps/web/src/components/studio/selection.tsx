import type { CSSProperties, PointerEvent } from "react";
import type { Corner } from "@/lib/comic/geometry";
import type { Geometry } from "@/lib/comic/model";
import { cn } from "@/lib/utils";

export type GestureAction = { kind: "move" | "rotate" } | { kind: "resize"; corner: Corner };

export function layerPosition(layer: Geometry, scale: number): CSSProperties {
  return {
    left: layer.x * scale,
    top: layer.y * scale,
    width: layer.width * scale,
    height: layer.height * scale,
    transform: `rotate(${layer.rotation}deg)`,
  };
}

const handles = [
  { x: -1, y: -1, position: "top-0 left-0 cursor-nwse-resize", label: "Coin supérieur gauche" },
  { x: 1, y: -1, position: "top-0 left-full cursor-nesw-resize", label: "Coin supérieur droit" },
  { x: -1, y: 1, position: "top-full left-0 cursor-nesw-resize", label: "Coin inférieur gauche" },
  { x: 1, y: 1, position: "top-full left-full cursor-nwse-resize", label: "Coin inférieur droit" },
] as const;

const handleClass =
  "pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 touch-none border-[1.5px] border-primary bg-white after:absolute after:-inset-2";

type Props = {
  layer: Geometry;
  scale: number;
  locked: boolean;
  onGesture: (event: PointerEvent, action: GestureAction) => void;
};

export function Selection({ layer, scale, locked, onGesture }: Props) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-10 outline-[1.5px] outline-primary",
        locked && "outline-dashed",
      )}
      style={layerPosition(layer, scale)}
    >
      {!locked && (
        <>
          <div className="absolute -top-4 left-1/2 h-4 w-px bg-primary" />
          <div
            title="Faire pivoter le calque"
            className={cn(handleClass, "-top-4 left-1/2 size-2.5 cursor-crosshair rounded-full")}
            onPointerDown={(event) => onGesture(event, { kind: "rotate" })}
          />
          {handles.map(({ x, y, position, label }) => (
            <div
              key={label}
              title={`Redimensionner · ${label}`}
              className={cn(handleClass, position, "size-2 rounded-[1px]")}
              onPointerDown={(event) => onGesture(event, { kind: "resize", corner: { x, y } })}
            />
          ))}
        </>
      )}
    </div>
  );
}
