import { bubblePresets, type BubbleAppearance, type BubblePreset, type BubblePresetId } from "@my-better-t-app/backend/bubble-presets";
import { clamp } from "../geometry";
import { centeredBounds, newText, type BubbleLayer, type ComicPage } from "../model";
import type { BubbleBounds } from "./layout";
import { bubbleStyleOf, type BubbleStyle } from "./style";

export * from "@my-better-t-app/backend/bubble-presets";

export function newBubble(page: ComicPage, presetId?: BubblePresetId, visible?: BubbleBounds): BubbleLayer {
  const preset: BubblePreset = bubblePresets.find(({ id }) => id === presetId) ?? bubblePresets[0];
  const layer: BubbleLayer = { ...newText(page, "bubble"), kind: "bubble", ...preset.appearance, text: preset.text };
  if (preset.size) {
    const { width, height } = preset.size;
    Object.assign(layer, centeredBounds(page, width, height));
  }
  // Keep the usual centre unless the new bubble would be clipped or hidden by the menu.
  if (visible && visible.width > 0 && visible.height > 0) {
    const { x, y, width, height } = visible;
    if (layer.x < x || layer.x + layer.width > x + width) {
      layer.x = clamp(Math.round(x + (width - layer.width) / 2), 0, page.width - layer.width);
    }
    if (layer.y < y || layer.y + layer.height > y + height) {
      layer.y = clamp(Math.round(y + (height - layer.height) / 2), 0, page.height - layer.height);
    }
  }
  return layer;
}

// Switching ink on a freehand bubble must not replace the authored path.
export function presetAppearance(layer: BubbleLayer, appearance: BubbleAppearance): BubbleAppearance {
  const style = layer.bubbleStyle;
  if (style?.shape !== "manga" || !style.mangaPoints || appearance.bubbleStyle.shape !== "manga") return appearance;
  return { ...appearance, bubbleStyle: { ...style, outline: appearance.bubbleStyle.outline } };
}

export function matchesBubblePreset(layer: BubbleLayer, appearance: BubbleAppearance) {
  const { fill, border, borderColor, bubbleStyle } = appearance;
  if (layer.fill !== fill || layer.border !== border || layer.borderColor !== borderColor) return false;
  const style = bubbleStyleOf(layer);
  return style.tailReach === bubbleStyle.tailReach && style.tailLength === bubbleStyle.tailLength &&
    (Object.keys(bubbleStyle) as (keyof BubbleStyle)[]).every((key) => style[key] === bubbleStyle[key]);
}
