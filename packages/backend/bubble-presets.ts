import { classicBubbleStyle, type BubbleStyle } from "./bubble-style";

export type BubbleAppearance = {
  fill: string;
  border: number;
  borderColor: string;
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
