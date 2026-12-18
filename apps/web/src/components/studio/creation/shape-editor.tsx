import { useRef, type PointerEvent } from "react";
import { Plus } from "lucide-react";
import { clamp, type Point } from "@/lib/comic/geometry";
import { rectangle, type Cut } from "@/lib/comic/panels/geometry";

export function pointList(points: Point[]) {
  return points.map((p) => `${p.x * 100},${p.y * 100}`).join(" ");
}

type Props = {
  points: Point[];
  parts: Point[][];
  cut?: Cut;
  setCut: (cut: Cut) => void;
  setPoints: (points: Point[]) => void;
  remove: (index: number) => void;
};

export function ShapeEditor({ points, parts, cut, setCut, setPoints, remove }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; index: number }>(null);
  const handles = cut ? [cut.from, cut.to] : points;
  function local(event: PointerEvent) {
    const rect = area.current!.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    };
  }
  function change(index: number, point: Point) {
    if (cut) setCut({ ...cut, [index ? "to" : "from"]: point });
    else setPoints(points.map((p, i) => (i === index ? point : p)));
  }
  function start(event: PointerEvent, index: number) {
    if (event.button !== 0 || !event.isPrimary) return;
    drag.current = { id: event.pointerId, index };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  return (
    <div
      ref={area}
      className="absolute inset-0 touch-none select-none"
      style={{ cursor: cut ? "crosshair" : undefined }}
      onPointerDown={(event) => {
        if (!cut || event.target !== event.currentTarget || event.button !== 0 || !event.isPrimary) return;
        const p = local(event);
        setCut({ ...cut, from: p, to: p });
        start(event, 1);
      }}
      onPointerMove={(event) => {
        if (drag.current?.id === event.pointerId) change(drag.current.index, local(event));
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    >
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        {(cut ? parts : [points]).map((part, index) => (
          <polygon
            key={index}
            points={pointList(part)}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            className="fill-brand/10 stroke-brand"
          />
        ))}
        <polygon
          points={pointList(rectangle)}
          fill="none"
          strokeDasharray="3 4"
          vectorEffect="non-scaling-stroke"
          className="stroke-foreground/30"
        />
        {cut && (
          <polyline
            points={pointList(handles)}
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2"
            className="stroke-brand"
          />
        )}
      </svg>
      {!cut &&
        points.length < 16 &&
        points.map((p, i) => {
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
      {handles.map((p, i) => (
        <button
          key={i}
          type="button"
          aria-label={`Déplacer le point ${i + 1}`}
          className="absolute size-4 -translate-1/2 cursor-grab touch-none rounded-full border-2 border-white bg-brand shadow ring-1 ring-brand/40 after:absolute after:-inset-2 focus-visible:ring-4 active:cursor-grabbing"
          style={{ left: p.x * 100 + "%", top: p.y * 100 + "%" }}
          onPointerDown={(event) => start(event, i)}
          onDoubleClick={() => {
            if (!cut) remove(i);
          }}
          onKeyDown={(event) => {
            if (!cut && (event.key === "Delete" || event.key === "Backspace")) remove(i);
            if (!event.key.startsWith("Arrow")) return;
            event.preventDefault();
            const step = event.shiftKey ? 0.1 : 0.01;
            change(i, {
              x: clamp(p.x + step * (Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft")), 0, 1),
              y: clamp(p.y + step * (Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp")), 0, 1),
            });
          }}
        />
      ))}
    </div>
  );
}
