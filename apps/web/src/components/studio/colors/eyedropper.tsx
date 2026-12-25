import { Pipette } from "lucide-react";
import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { sampleColor } from "@/lib/comic/colors";
import { clamp } from "@/lib/comic/geometry";
import type { ComicPage } from "@/lib/comic/model";
import { ComicSurface } from "../comic-surface";

type Props = {
  page: ComicPage;
  onClose: () => void;
  onPick: (color: string) => void;
};

export function Eyedropper({ page, onPick, onClose }: Props) {
  const target = useRef<HTMLButtonElement>(null);
  const lens = useRef<HTMLCanvasElement>(null);
  const [sample, setSample] = useState<ReturnType<typeof sampleColor>>();
  const { width, height } = page;

  function inspect(clientX: number, clientY: number, pick = false) {
    const canvas = target.current?.querySelector("canvas");
    if (!canvas) return;
    try {
      const result = sampleColor(canvas, clientX, clientY);
      if (!result) return;
      if (pick) return onPick(result.color);
      const zoom = lens.current?.getContext("2d");
      if (zoom) {
        zoom.clearRect(0, 0, 9, 9);
        zoom.drawImage(canvas, result.x - 4, result.y - 4, 9, 9, 0, 0, 9, 9);
      }
      setSample(result);
    } catch {
      toast.error("Impossible de prélever cette couleur.");
      onClose();
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent initialFocus={target} className="w-fit max-w-[96vw] gap-3 rounded-xl p-3 sm:max-w-[96vw]">
        <div className="flex items-center justify-between gap-3 pr-9">
          <DialogTitle className="flex items-center gap-1.5"><Pipette className="size-4" /> Pipette</DialogTitle>
          <span className="flex items-center gap-1.5 font-mono text-xs">
            <span className="size-5 rounded border" style={{ backgroundColor: sample?.color }} />
            {sample?.color.toUpperCase() ?? "#------"}
          </span>
        </div>
        <DialogDescription className="text-xs">Choisissez une couleur sur la planche.</DialogDescription>
        <button ref={target} type="button" aria-label="Prélever une couleur sur la planche"
          className="relative mx-auto block cursor-crosshair touch-none overflow-hidden rounded-md border outline-offset-2"
          style={{ width: `min(86vw, ${72 * width / height}dvh)`, aspectRatio: width / height }}
          onPointerMove={event => inspect(event.clientX, event.clientY)}
          onPointerDown={event => inspect(event.clientX, event.clientY)}
          onPointerLeave={() => setSample(undefined)}
          onClick={event => {
            if (event.detail === 0 && sample) onPick(sample.color);
            else inspect(event.clientX, event.clientY, true);
          }}
          onKeyDown={event => {
            if (!event.key.startsWith("Arrow")) return;
            event.preventDefault();
            const rect = event.currentTarget.querySelector("canvas")!.getBoundingClientRect();
            const step = event.shiftKey ? 10 : 1;
            const x = (sample?.x ?? Math.floor(width / 2)) + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0);
            const y = (sample?.y ?? Math.floor(height / 2)) + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0);
            inspect(rect.left + (clamp(x, 0, width - 1) + 0.5) * rect.width / width,
              rect.top + (clamp(y, 0, height - 1) + 0.5) * rect.height / height);
          }}>
          <ComicSurface page={page} className="block size-full" />
          <span hidden={!sample} className="pointer-events-none absolute size-[74px] -translate-x-1/2 rounded-md border bg-background shadow-md"
            style={sample && {
              left: `clamp(38px, ${100 * sample.x / width}%, 100% - 38px)`,
              top: `calc(${100 * sample.y / height}% + ${sample.y < height / 2 ? 18 : -92}px)`,
            }}>
            <canvas ref={lens} width={9} height={9} className="size-full rounded-md [image-rendering:pixelated]" />
            <span className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 ring-1 ring-white outline-1 outline-black" />
          </span>
        </button>
      </DialogContent>
    </Dialog>
  );
}
