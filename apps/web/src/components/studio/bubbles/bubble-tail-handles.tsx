import { Fragment } from "react";
import type { PointerEvent } from "react";
import { bubbleBodyOutline } from "@/lib/comic/bubbles/body-outline";
import { bubbleLayout, bubblePointOnLayer } from "@/lib/comic/bubbles/layout";
import { bubbleTailAnchors } from "@/lib/comic/bubbles/tail-base";
import type { BubbleTailControl } from "@/lib/comic/bubbles/tail-edit";
import type { Point } from "@/lib/comic/geometry";
import type { BubbleLayer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";

const labels = {
  "base-start": "Déplacer le premier point d’attache",
  "base-end": "Déplacer le second point d’attache",
  tip: "Déplacer la pointe de la queue",
} satisfies Record<BubbleTailControl, string>;

type Props = {
  layer: BubbleLayer;
  scale: number;
  onPointerDown: (event: PointerEvent, control: BubbleTailControl) => void;
};

export function BubbleTailHandles({ layer, scale, onPointerDown }: Props) {
  const layout = bubbleLayout(layer);
  const { style, box, radius, tip, transform } = layout;
  if (style.tailShape === "none") return null;

  const anchors = bubbleTailAnchors(bubbleBodyOutline(box, style, radius), layout);
  const controls: { id: BubbleTailControl; point: Point; offset: number }[] = [];
  if (anchors) {
    // Keep both handles reachable when the base is narrow at the current zoom level.
    const gap = Math.max(0, 16 / scale - (anchors.right.x - anchors.left.x));
    let startGap = gap / 2;
    if (anchors.left.atCorner !== anchors.right.atCorner) startGap = anchors.left.atCorner ? 0 : gap;
    controls.push({ id: "base-start", point: anchors.left, offset: -startGap });
    controls.push({ id: "base-end", point: anchors.right, offset: gap - startGap });
  }
  controls.push({ id: "tip", point: tip, offset: 0 });

  function displayPoint(point: Point) {
    const { x, y } = bubblePointOnLayer(point, transform);
    return {
      x: (layer.flipX ? layer.width - x : x) * scale,
      y: (layer.flipY ? layer.height - y : y) * scale,
    };
  }

  return controls.map(({ id, point, offset }) => {
    const origin = displayPoint(point);
    const position = displayPoint({ x: point.x + offset, y: point.y });
    const angle = Math.atan2(position.y - origin.y, position.x - origin.x);
    return (
      <Fragment key={id}>
        {offset !== 0 && (
          <span
            className="absolute h-px origin-left bg-primary"
            style={{ left: origin.x, top: origin.y, width: Math.abs(offset * scale), transform: `rotate(${angle}rad)` }}
          />
        )}
        <div
          title={labels[id]}
          data-tail-handle={id}
          className={cn(
            "pointer-events-auto absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none after:absolute after:-inset-1 hover:ring-2 hover:ring-primary/35 active:cursor-grabbing",
            id === "tip"
              ? "rotate-45 rounded-[2px] border-[1.5px] border-primary bg-background"
              : "rounded-full border-2 border-background bg-primary ring-1 ring-primary",
          )}
          style={{ left: position.x, top: position.y }}
          onPointerDown={(event) => onPointerDown(event, id)}
        />
      </Fragment>
    );
  });
}
