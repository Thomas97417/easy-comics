import { useEffect, useEffectEvent } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { moveImage } from "@/lib/comic/image-placement";
import type { CanvasTool } from "./comic-canvas";
import { matchLayerShortcut } from "./layer-shortcuts";
import type { ImageAdjustment } from "./use-image-placement";
import type { LayerActions } from "./use-layer-panel";

const directions = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
} as const;

type Options = {
  dismiss: () => void;
  blocked: boolean;
  readOnly: boolean;
  layerActions: LayerActions;
  removePoint?: () => void;
  imageAdjustment?: ImageAdjustment;
  toggleMeasurements: () => void;
};

export function useStudioShortcuts(
  editor: ComicEditor,
  setTool: (tool: CanvasTool) => void,
  { dismiss, blocked, readOnly, imageAdjustment, layerActions, removePoint, toggleMeasurements }: Options,
) {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      blocked ||
      readOnly ||
      event.defaultPrevented ||
      event.isComposing ||
      (event.target instanceof HTMLElement &&
        event.target.closest(
          "input, textarea, select, [contenteditable], [role='menu'], [role='dialog'], [role='alertdialog'], [data-view='chat'], [data-view='script'], [data-view='preview'], [role='separator']",
        ))
    )
      return;
    if (event.target instanceof HTMLElement && event.target.closest("[data-slot='sidebar']") &&
      !event.target.closest("[role='tab']")) return;
    if (event.target instanceof HTMLElement && event.target.closest("[role='tablist'], [data-studio-views]") &&
      (event.key.startsWith("Arrow") || event.key === "Delete" || event.key === "Backspace")) return;
    const layerShortcut = matchLayerShortcut(event);
    if (layerShortcut) {
      const action = layerActions[layerShortcut];
      if ((layerShortcut === "copy" || layerShortcut === "paste") &&
        (action.disabled || window.getSelection()?.toString())) return;
      event.preventDefault();
      if (layerShortcut === "remove" && removePoint) {
        if (!event.repeat) removePoint();
        return;
      }
      if (!event.repeat && !action.disabled) action.run();
      return;
    }
    const key = event.key.toLowerCase();
    const command = event.metaKey || event.ctrlKey;
    const { layer, selectedLayers } = editor;
    if (command && (key === "z" || key === "y")) {
      if (key === "z" && !event.shiftKey) editor.undo();
      else editor.redo();
      event.preventDefault();
    } else if (!command && !event.altKey) {
      if (key === "v") setTool("select");
      else if (key === "h") setTool("pan");
      else if (key === "m") {
        if (!event.repeat) toggleMeasurements();
        event.preventDefault();
      }
      else if (key === "escape") dismiss();
      else if (selectedLayers.length) {
        const direction = directions[event.key as keyof typeof directions];
        if (!direction) return;
        event.preventDefault();
        if (!editor.canEditSelection) return;

        const step = event.shiftKey ? 10 : 1;
        const delta = { x: direction[0] * step, y: direction[1] * step };
        if (!imageAdjustment) {
          editor.updateLayers(
            selectedLayers.map((item) => ({
              id: item.id,
              patch: { x: item.x + delta.x, y: item.y + delta.y },
            })),
          );
        } else if (layer && imageAdjustment.placement) {
          editor.updateLayer(layer.id, {
            imagePlacement: moveImage(imageAdjustment.layer, imageAdjustment.placement, delta),
          });
        }
      }
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
