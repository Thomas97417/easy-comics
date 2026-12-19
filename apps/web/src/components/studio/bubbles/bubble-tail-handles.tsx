import { GripHorizontal } from "lucide-react";
import type { PointerEvent } from "react";
import type { BubbleLayout } from "@/lib/comic/bubbles/layout";
import { bubbleTailBase, tailCoordinates, tailPoint } from "@/lib/comic/bubbles/tail-base";
import type { BubbleTailControl } from "@/lib/comic/bubbles/tail-edit";
import { traceTailEdges } from "@/lib/comic/bubbles/tail-outline";
import type { Point } from "@/lib/comic/geometry";
import type { BubbleLayer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";

const labels = {
  "base-start": "Déplacer le premier point d’attache",
  "base-end": "Déplacer le second point d’attache",
  tip: "Déplacer la pointe de la queue",
  move: "Faire glisser la queue autour de la bulle",
} satisfies Record<BubbleTailControl, string>;

type Props = {
  layer: BubbleLayer;
  scale: number;
  tail: NonNullable<ReturnType<typeof bubbleTailControls>>;
  onPointerDown: (event: PointerEvent, control: BubbleTailControl) => void;
};

export function bubbleTailControls(layout: BubbleLayout, scale: number) {
  const { style, tipOnLayer: tip } = layout;
  if (style.tailShape === "none") return null;

  const base = bubbleTailBase(layout);
  // Spread the controls in screen pixels at small zoom levels. Guide lines
  // connect each displaced handle to its actual point on the artwork.
  function endpoint(point: Point, sign: number) {
    const { along } = tailCoordinates(base, point);
    return sign * along * scale >= 19 ? point : tailPoint(base, sign * 19 / scale, 0);
  }
  const { along, outward } = tailCoordinates(base, tip);
  const tipHandle = Math.abs(outward) * scale < 16 && Math.abs(along) * scale < 36
    ? tailPoint(base, along, (outward < 0 ? -16 : 16) / scale) : tip;
  const controls = [
    { id: "base-start", point: base.start, handle: endpoint(base.start, 1) },
    { id: "base-end", point: base.end, handle: endpoint(base.end, -1) },
    { id: "move", point: base.center, handle: base.center },
    { id: "tip", point: tip, handle: tipHandle },
  ] as const;
  return { base, controls, outward, style, tip };
}

export function BubbleTailHandles({ layer, scale, tail, onPointerDown }: Props) {
  const { base, controls, outward, style, tip } = tail;
  function display({ x, y }: Point) {
    return {
      x: (layer.flipX ? layer.width - x : x) * scale,
      y: (layer.flipY ? layer.height - y : y) * scale,
    };
  }

  const angle = Math.atan2(
    base.tangent.y * (layer.flipY ? -1 : 1), base.tangent.x * (layer.flipX ? -1 : 1),
  );

  // Use the painted edges for hit testing, including bends outside the triangle.
  function hitArea() {
    function pair(point: Point) {
      const { x, y } = display(point);
      return `${x},${y}`;
    }
    if (style.tailShape === "dots") return `M${pair(base.center)} L${pair(tip)}`;
    let path = `M${pair(base.start)}`;
    traceTailEdges({
      lineTo(x, y) { path += ` L${pair({ x, y })}`; },
      quadraticCurveTo(cx, cy, x, y) { path += ` Q${pair({ x: cx, y: cy })} ${pair({ x, y })}`; },
    }, base, tip, style.tailShape);
    return path + " Z";
  }

  return (
    <>
      <svg className="absolute inset-0 size-full overflow-visible text-primary">
        {outward > 0 && (
          <path
            data-tail-area=""
            d={hitArea()}
            strokeLinejoin="round"
            strokeWidth={style.tailShape === "dots" ? 16 : 8}
            className="pointer-events-auto cursor-grab touch-none fill-transparent stroke-transparent active:cursor-grabbing"
            onPointerDown={(event) => onPointerDown(event, "move")}
          >
            <title>{labels.move}</title>
          </path>
        )}
        {controls.map(({ id, point, handle }) => {
          if (handle === point) return null;
          const from = display(point);
          const to = display(handle);
          return <line key={id} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="currentColor" />;
        })}
      </svg>
      {controls.map(({ id, handle }) => {
        const { x, y } = display(handle);
        return (
          <div
            key={id}
            title={labels[id]}
            data-tail-handle={id}
            className={cn(
              "pointer-events-auto absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none border-[1.5px] after:absolute after:-inset-1 hover:ring-2 hover:ring-primary/35 active:cursor-grabbing",
              id === "move" && "flex h-3.5 w-[18px] items-center justify-center rounded-full border-background bg-primary text-primary-foreground shadow-sm",
              id === "tip" && "size-2.5 rotate-45 rounded-[2px] border-primary bg-background",
              id.startsWith("base") && "size-2.5 rounded-full border-background bg-primary ring-1 ring-primary",
            )}
            style={{ left: x, top: y, transform: id === "move" ? `rotate(${angle}rad)` : undefined }}
            onPointerDown={(event) => onPointerDown(event, id)}
          >
            {id === "move" && <GripHorizontal className="size-3.5" />}
          </div>
        );
      })}
    </>
  );
}
