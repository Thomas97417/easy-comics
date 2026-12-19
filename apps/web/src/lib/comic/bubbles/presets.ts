import { clamp } from "../geometry";
import { centeredBounds, newText, type BubbleLayer, type ComicPage } from "../model";
import type { BubbleBounds } from "./layout";
import { bubbleStyleOf, classicBubbleStyle } from "./style";
import type { BubbleStyle } from "./style";

export type BubbleAppearance = Pick<BubbleLayer, "fill" | "border" | "borderColor"> & {
  bubbleStyle: BubbleStyle;
};

export type BubblePreset = {
  id: string;
  name: string;
  text: string;
  size?: { width: number; height: number };
  appearance: BubbleAppearance;
};

function appearance(bubbleStyle: Partial<BubbleStyle>, fill = "#ffffff", border = 4) {
  return {
    fill,
    border,
    borderColor: "#191820",
    bubbleStyle: { ...classicBubbleStyle, ...bubbleStyle },
  };
}

export const bubblePresets = [
  {
    id: "dialogue",
    name: "Dialogue",
    text: "Écris ton dialogue…",
    appearance: appearance({}),
  },
  {
    id: "thought",
    name: "Pensée",
    text: "Et si…",
    appearance: appearance(
      { shape: "cloud", tailShape: "dots", tailLength: 30, tailTip: 18 },
      "#f4efff",
    ),
  },
  {
    id: "shout",
    name: "Cri",
    text: "Hé !",
    appearance: appearance({ shape: "burst", tailShape: "none", relief: 70 }, "#ffe8a6", 5),
  },
  {
    id: "whisper",
    name: "Chuchotement",
    text: "Chut…",
    appearance: appearance({
      shape: "oval",
      outline: "dashed",
      tailShape: "curved",
      tailPosition: 65,
      tailTip: 79,
      tailLength: 24,
    }),
  },
  {
    id: "radio",
    name: "Radio",
    text: "Allô ?",
    appearance: appearance(
      { shape: "rectangle", tailShape: "lightning", tailPosition: 69, tailTip: 82, tailWidth: 17, tailLength: 31 },
      "#d8f4fa",
    ),
  },
  {
    id: "narration",
    name: "Narration",
    text: "Plus tard…",
    appearance: appearance({ shape: "rectangle", tailShape: "none" }, "#ffedcd"),
  },
  {
    id: "manga",
    name: "Manga",
    text: "C’EST VRAIMENT POSSIBLE ?",
    size: { width: 218, height: 296 },
    appearance: appearance({
      shape: "manga", relief: 92, tailPosition: 55, tailWidth: 8, tailTip: 47, tailLength: 11,
    }, "#ffffff", 3),
  },
  {
    id: "pencil",
    name: "Crayon",
    text: "Attends un peu…",
    size: { width: 256, height: 226 },
    appearance: appearance({
      shape: "manga", relief: 48, outline: "pencil", tailShape: "curved",
      tailPosition: 71, tailWidth: 10, tailTip: 85, tailLength: 17,
    }),
  },
  {
    id: "double",
    name: "Double",
    text: "TU AS ENTENDU CE BRUIT ?\n\nÇA VENAIT DE DERRIÈRE LA PORTE !",
    size: { width: 398, height: 376 },
    appearance: appearance({
      shape: "double", firstLobe: "right", tailSide: "right", tailPosition: 40,
      tailWidth: 6, tailTip: 34, tailLength: 10,
    }, "#ffffff", 3),
  },
] as const satisfies readonly BubblePreset[];

export type BubblePresetId = (typeof bubblePresets)[number]["id"];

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
