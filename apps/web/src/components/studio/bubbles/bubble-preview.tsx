import { useLayoutEffect, useRef } from "react";
import { paintBubble } from "@/lib/comic/bubbles/paint";
import type { BubblePreset } from "@/lib/comic/bubbles/presets";

export function BubblePreview({ preset, className }: { preset: BubblePreset; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const context = ref.current?.getContext("2d");
    if (!context) return;
    const { appearance, size } = preset;
    const { width, height } = size ?? { width: 330, height: 140 };
    const scale = Math.min(132 / width, 64 / height);
    context.resetTransform();
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    context.setTransform(scale, 0, 0, scale, (144 - width * scale) / 2, (72 - height * scale) / 2);
    paintBubble(context, { ...appearance, width, height, border: 2.7 / scale });
  }, [preset]);

  return <canvas ref={ref} width={144} height={72} className={className} aria-hidden="true" />;
}
