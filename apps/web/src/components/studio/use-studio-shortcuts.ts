import { useEffect, useEffectEvent } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { moveImage } from "@/lib/comic/image-placement";
import type { CanvasTool } from "./comic-canvas";
import type { ImageAdjustment } from "./use-image-placement";

const directions = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
} as const;

type Options = {
  dismiss: () => void;
  blocked: boolean;
  imageAdjustment?: ImageAdjustment;
};

export function useStudioShortcuts(
  editor: ComicEditor,
  setTool: (tool: CanvasTool) => void,
  { dismiss, blocked, imageAdjustment }: Options,
) {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      blocked ||
      event.defaultPrevented ||
      event.isComposing ||
      (event.target instanceof HTMLElement &&
        event.target.closest(
          "input, textarea, select, [contenteditable], [role='menu'], [role='dialog']",
        ))
    )
      return;
    const key = event.key.toLowerCase();
    const command = event.metaKey || event.ctrlKey;
    const { layer } = editor;
    if (command && ["z", "y", "d"].includes(key)) {
      if (key === "z") {
        if (event.shiftKey) editor.redo();
        else editor.undo();
      } else if (key === "y") editor.redo();
      else if (layer) editor.duplicateLayer(layer);
      else return;
      event.preventDefault();
    } else if (!command && !event.altKey) {
      if (key === "v") setTool("select");
      else if (key === "h") setTool("pan");
      else if (key === "escape") dismiss();
      else if (layer && !layer.locked) {
        const direction = directions[event.key as keyof typeof directions];
        if (direction) {
          const step = event.shiftKey ? 10 : 1;
          const delta = { x: direction[0] * step, y: direction[1] * step };
          if (!imageAdjustment) {
            editor.updateLayer(layer.id, { x: layer.x + delta.x, y: layer.y + delta.y });
          } else if (imageAdjustment.placement) {
            editor.updateLayer(layer.id, {
              imagePlacement: moveImage(imageAdjustment.layer, imageAdjustment.placement, delta),
            });
          }
        } else if (key === "delete" || key === "backspace") editor.removeLayer(layer.id);
        else return;
        event.preventDefault();
      }
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
