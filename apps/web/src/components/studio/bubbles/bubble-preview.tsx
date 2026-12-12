import { useLayoutEffect, useRef } from "react";
import { paintBubble } from "@/lib/comic/bubbles/paint";
import type { BubbleAppearance } from "@/lib/comic/bubbles/presets";

export function BubblePreview({ appearance, className }: { appearance: BubbleAppearance; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context) return;
    const width = 330;
    const height = 140;
    const scale = 0.4;
    context.resetTransform();
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    context.setTransform(scale, 0, 0, scale, 6, 8);
    paintBubble(context, { ...appearance, width, height, border: Math.max(6, appearance.border) });
  }, [appearance]);

  return <canvas ref={ref} width={144} height={72} className={className} aria-hidden="true" />;
}
