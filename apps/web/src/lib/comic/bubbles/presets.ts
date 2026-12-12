import type { BubbleLayer } from "../model";
import { bubbleStyleOf, classicBubbleStyle } from "./style";
import type { BubbleStyle } from "./style";

export type BubbleAppearance = Pick<BubbleLayer, "fill" | "border" | "borderColor"> & {
  bubbleStyle: BubbleStyle;
};

type BubblePreset = {
  id: string;
  name: string;
  text: string;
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
] as const satisfies readonly BubblePreset[];

export type BubblePresetId = (typeof bubblePresets)[number]["id"];

export function matchesBubblePreset(layer: BubbleLayer, appearance: BubbleAppearance) {
  const { fill, border, borderColor, bubbleStyle } = appearance;
  if (layer.fill !== fill || layer.border !== border || layer.borderColor !== borderColor) return false;
  const style = bubbleStyleOf(layer);
  return style.tailReach === bubbleStyle.tailReach && style.tailLength === bubbleStyle.tailLength &&
    (Object.keys(bubbleStyle) as (keyof BubbleStyle)[]).every((key) => style[key] === bubbleStyle[key]);
}
