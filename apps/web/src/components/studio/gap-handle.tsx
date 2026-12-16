import { maxWebtoonGap } from "@my-better-t-app/backend/comic-file";
import { ChevronsUpDown } from "lucide-react";
import { useRef, useState } from "react";
import { clamp } from "@/lib/comic/geometry";

export function GapHandle({ gap, scale, commit }: {
  gap: number; scale: number; commit: (value: number) => void;
}) {
  const origin = useRef<number | null>(null);
  const [preview, setPreview] = useState<number>();
  const change = (value: number) => clamp(Math.round(value), 0, maxWebtoonGap);
  return (
    <div role="slider" aria-label="Espace après la séquence" aria-orientation="vertical" tabIndex={0}
      aria-valuenow={preview ?? gap} aria-valuemin={0} aria-valuemax={maxWebtoonGap}
      title="Étirer l’espace après la séquence"
      className="absolute top-full left-1/2 z-20 flex h-6 -translate-1/2 cursor-ns-resize touch-none items-center gap-1 rounded-full border bg-background px-2 text-[10px] font-semibold shadow hover:text-primary"
      style={{ marginTop: (preview ?? gap) * scale }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.stopPropagation();
        origin.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (origin.current === null) return;
        setPreview(change(gap + (event.clientY - origin.current) / scale));
      }}
      onPointerUp={(event) => {
        if (origin.current === null) return;
        const next = change(gap + (event.clientY - origin.current) / scale);
        if (gap !== next) commit(next);
      }}
      onLostPointerCapture={() => { origin.current = null; setPreview(undefined); }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 100 : 10;
        const next = { ArrowUp: gap - step, ArrowDown: gap + step, Home: 0, End: maxWebtoonGap };
        if (!Object.hasOwn(next, event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        commit(change(next[event.key as keyof typeof next]));
      }}>
      <ChevronsUpDown className="size-3" />{preview ?? gap} px
    </div>
  );
}
