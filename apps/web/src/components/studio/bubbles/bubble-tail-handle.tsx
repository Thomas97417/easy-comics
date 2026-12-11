import type { PointerEvent } from "react";
import { bubbleLayout } from "@/lib/comic/bubbles/layout";
import type { BubbleLayer } from "@/lib/comic/model";

type Props = {
  layer: BubbleLayer;
  scale: number;
  onPointerDown: (event: PointerEvent) => void;
};

export function BubbleTailHandle({ layer, scale, onPointerDown }: Props) {
  const { style, tipOnLayer } = bubbleLayout(layer);
  if (style.tailShape === "none") return null;
  return (
    <div
      title="Orienter la pointe de la queue"
      className="pointer-events-auto absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 touch-none rounded-[2px] border-[1.5px] border-primary bg-background after:absolute after:-inset-2.5 hover:ring-2 hover:ring-primary/25 active:cursor-grabbing cursor-grab"
      style={{
        left: (layer.flipX ? layer.width - tipOnLayer.x : tipOnLayer.x) * scale,
        top: (layer.flipY ? layer.height - tipOnLayer.y : tipOnLayer.y) * scale,
      }}
      onPointerDown={onPointerDown}
    />
  );
}
