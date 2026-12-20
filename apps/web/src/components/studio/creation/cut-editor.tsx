import { useRef, useState, type PointerEvent } from "react";
import type { Point } from "@/lib/comic/geometry";
import { extendCut, moveCut, snapCutEnd, type CutGuide, type CutLine } from "@/lib/comic/panels/cut-guides";
import { editCut, translateCut } from "@/lib/comic/panels/cut-stops";
import { cn } from "@/lib/utils";
import { pointList } from "./panel-preview";
import { localPoint, PointHandles } from "./shape-editor";

type Props = {
  lines: CutLine[];
  active: number;
  guides: boolean;
  ratio: number;
  change: (lines: CutLine[], active: number) => void;
};

type Drag = {
  id: number;
  mode: "draw" | "move" | "from" | "to";
  index: number;
  start: Point;
  rect: DOMRect;
  lines: CutLine[];
  active: number;
};

export function CutEditor({ lines, active, guides, ratio, change }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [guide, setGuide] = useState<CutGuide>();
  const selected = lines[active];
  // Keep the selected stroke reachable even when two lines coincide.
  const order = lines.map((_, i) => i).filter((i) => i !== active);
  if (selected) order.push(active);

  function start(event: PointerEvent, mode: Drag["mode"], index: number) {
    event.stopPropagation();
    if (event.button !== 0 || !event.isPrimary || drag.current) return;
    const rect = area.current!.getBoundingClientRect();
    drag.current = { id: event.pointerId, mode, index, start: localPoint(event, rect), rect, lines, active };
    area.current!.setPointerCapture(event.pointerId);
    if (mode === "move") change(lines, index);
  }

  function move(event: PointerEvent) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const { mode, start, rect, index, lines: original } = current;
    const point = localPoint(event, rect);
    const snap = guides && !event.altKey;
    if (mode === "move") {
      const result = moveCut(original[index], start, point, rect, snap);
      change(translateCut(original, index, result.line), index);
      setGuide(result.guide);
      return;
    }
    const origin = mode === "draw" ? start : mode === "from" ? original[index].to : original[index].from;
    const length = Math.hypot((point.x - origin.x) * rect.width, (point.y - origin.y) * rect.height);
    if (mode === "draw" && length < 4) {
      setGuide(undefined);
      change(original, current.active);
      return;
    }
    const size = { width: rect.width, height: rect.width / ratio };
    const result = snap ? snapCutEnd(origin, point, size, original, index) : { point, guide: undefined };
    const line = mode === "from" ? { from: result.point, to: origin } : { from: origin, to: result.point };
    const next = editCut(original, index, line, snap ? length : undefined);
    const stop = mode === "from" ? next[index].fromStop : next[index].toStop;
    setGuide(snap && stop !== undefined
      ? { label: `Arrêt sur la coupe ${stop + 1}`, reference: stop }
      : result.guide);
    change(next, index);
  }

  function finish(event: PointerEvent) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    if (event.type !== "pointerup") change(current.lines, current.active);
    drag.current = null;
    setGuide(undefined);
  }

  return (
    <div
      ref={area}
      aria-label="Aperçu des coupes"
      role="group"
      className="absolute inset-0 cursor-crosshair touch-none select-none"
      onPointerDown={(event) => start(event, "draw", lines.length)}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        {order.map((i) => {
          const { from, to } = extendCut(lines[i]);
          const points = pointList([from, to]);
          const aligned = guide && (i === active || i === guide.reference);
          return (
            <g key={i}>
              <polyline
                points={points}
                strokeWidth={i === active || aligned ? 2 : 1.5}
                strokeDasharray={aligned ? undefined : "5 4"}
                vectorEffect="non-scaling-stroke"
                className={cn("drop-shadow-[0_0_1px_white]",
                  aligned ? "stroke-sky-600" : i === active ? "stroke-brand" : "stroke-foreground/65")}
              />
              <polyline
                points={points}
                strokeWidth="16"
                vectorEffect="non-scaling-stroke"
                pointerEvents="stroke"
                className="cursor-move stroke-transparent"
                onPointerDown={(event) => start(event, "move", i)}
              />
            </g>
          );
        })}
      </svg>
      {selected && (
        <PointHandles
          points={[selected.from, selected.to]}
          start={(event, i) => start(event, i ? "to" : "from", active)}
          change={(index, point) => change(editCut(lines, active, { ...selected, [index ? "to" : "from"]: point }), active)}
        />
      )}
      {guide && (
        <span role="status" className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md bg-sky-700 px-2 py-1 text-[11px] font-medium whitespace-nowrap text-white shadow-sm">
          {guide.label}
        </span>
      )}
    </div>
  );
}
