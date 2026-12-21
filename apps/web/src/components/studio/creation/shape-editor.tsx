import { useRef, type PointerEvent } from "react";
import { Plus } from "lucide-react";
import { clamp, type Point } from "@/lib/comic/geometry";

export function localPoint(event: PointerEvent, rect: DOMRect) {
  return {
    x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
    y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
  };
}

type HandlesProps = {
  points: Point[];
  start: (event: PointerEvent, index: number) => void;
  change: (index: number, point: Point) => void;
  remove?: (index: number) => void;
};

export function PointHandles({ points, start, change, remove }: HandlesProps) {
  return points.map((p, i) => (
    <button
      key={i}
      type="button"
      aria-label={`Déplacer le point ${i + 1}`}
      className="absolute size-4 -translate-1/2 cursor-grab touch-none rounded-full border-2 border-white bg-brand shadow ring-1 ring-brand/40 after:absolute after:-inset-2 focus-visible:ring-4 active:cursor-grabbing"
      style={{ left: p.x * 100 + "%", top: p.y * 100 + "%" }}
      onPointerDown={(event) => start(event, i)}
      onDoubleClick={() => remove?.(i)}
      onKeyDown={(event) => {
        if (event.key === "Delete" || event.key === "Backspace") remove?.(i);
        if (!event.key.startsWith("Arrow")) return;
        event.preventDefault();
        const step = event.shiftKey ? 0.1 : 0.01;
        change(i, {
          x: clamp(p.x + step * (Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft")), 0, 1),
          y: clamp(p.y + step * (Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp")), 0, 1),
        });
      }}
    />
  ));
}

export function ShapeEditor({ points, setPoints }: { points: Point[]; setPoints: (points: Point[]) => void }) {
  const drag = useRef<{ id: number; index: number }>(null);
  function change(index: number, point: Point) {
    setPoints(points.map((p, i) => (i === index ? point : p)));
  }
  return (
    <div
      className="absolute inset-0 touch-none select-none"
      onPointerMove={(event) => {
        if (drag.current?.id === event.pointerId)
          change(drag.current.index, localPoint(event, event.currentTarget.getBoundingClientRect()));
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    >
      {points.length < 16 && points.map((p, i) => {
        const next = points[(i + 1) % points.length];
        const mid = { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 };
        return (
          <button
            key={i}
            type="button"
            aria-label={`Ajouter un point sur le côté ${i + 1}`}
            className="absolute grid size-5 -translate-1/2 cursor-pointer place-items-center rounded-full border bg-background text-foreground shadow-sm hover:text-brand"
            style={{ left: mid.x * 100 + "%", top: mid.y * 100 + "%" }}
            onClick={() => setPoints([...points.slice(0, i + 1), mid, ...points.slice(i + 1)])}
          >
            <Plus className="size-3" />
          </button>
        );
      })}
      <PointHandles
        points={points}
        change={change}
        start={(event, index) => {
          if (event.button !== 0 || !event.isPrimary) return;
          drag.current = { id: event.pointerId, index };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        remove={(index) => {
          if (points.length > 3) setPoints(points.filter((_, i) => i !== index));
        }}
      />
    </div>
  );
}
