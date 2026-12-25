import { cardLimits } from "@my-better-t-app/backend/story-plan";
import { RotateCcw } from "lucide-react";
import type { PointerEvent } from "react";
import type { ResizeHandle } from "@/lib/comic/geometry";
import { resizeCursor } from "@/lib/comic/selection-cursors";
import { cardBox, cardHeight, cardWidth, type Beat } from "@/lib/comic/story/plan";
import { cn } from "@/lib/utils";
import { NumberField } from "../../inspector-fields";
import { resizeCorners } from "../../selection";
import { IconButton } from "../../studio-controls";

export function CardDimensions({ beat, patch }: { beat: Beat; patch: (size: Pick<Beat, "width" | "height">) => void }) {
  const { width, height } = cardBox(beat);
  return (
    <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
      <div className="min-w-0 space-y-1">
        <span>Largeur</span>
        <NumberField label="Largeur de la carte" suffix="px" value={width} {...cardLimits.width} onCommit={width => patch({ width })} />
      </div>
      <div className="min-w-0 space-y-1">
        <span>Hauteur</span>
        <NumberField label="Hauteur de la carte" suffix="px" value={height} {...cardLimits.height} onCommit={height => patch({ height })} />
      </div>
      <IconButton label="Rétablir la taille par défaut" disabled={width === cardWidth && height === cardHeight}
        onClick={() => patch({ width: undefined, height: undefined })}><RotateCcw /></IconButton>
    </div>
  );
}

type CornerProps = {
  color: string;
  beat: Beat;
  original: Beat;
  drag: (event: PointerEvent, beat: Beat, handle: ResizeHandle) => void;
};

export function CardCorners({ color, beat, original, drag }: CornerProps) {
  const { width, height } = cardBox(beat);
  const initial = cardBox(original);
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-[3px]">
      {resizeCorners.map(handle => (
        <div key={handle.label} title={`Redimensionner la carte · ${handle.label}`}
          className={cn("pointer-events-auto absolute size-2.5 -translate-1/2 touch-none rounded-[3px] border-2 bg-card after:absolute after:-inset-2 hover:scale-125", handle.position)}
          style={{ borderColor: color, cursor: resizeCursor(handle, 0) }}
          onPointerDown={event => drag(event, beat, handle)} />
      ))}
      {(width !== initial.width || height !== initial.height) && (
        <span className="absolute top-full left-1/2 mt-2 -translate-x-1/2 rounded-md border bg-popover px-2 py-1 text-[11px] whitespace-nowrap shadow-sm">
          {width} × {height} px
        </span>
      )}
    </div>
  );
}
