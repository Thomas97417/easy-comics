import type { Lobes } from "./double-geometry";
import type { Point } from "../geometry";

export type MangaPoint = Point & { corner?: boolean };

export type BubbleShape = "rounded" | "oval" | "rectangle" | "cloud" | "burst" | "manga" | "double";
export type BubbleOutline = "solid" | "dashed" | "dotted" | "pencil";
export type BubbleTailShape = "pointed" | "curved" | "lightning" | "dots" | "none";
export type BubbleTailSide = "bottom" | "left" | "top" | "right";

export type BubbleStyle = {
  shape: BubbleShape;
  outline: BubbleOutline;
  cornerRadius: number;
  relief: number;
  // Clockwise control points relative to the body, excluding the tail.
  mangaPoints?: MangaPoint[];
  // Fractional curve index, so even a recessed edge can hold the tail.
  mangaTail?: number;
  firstLobe?: "right" | "left";
  // In dialogue order, as fractions of the body (excluding the tail).
  lobes?: Lobes;
  tailShape: BubbleTailShape;
  tailSide: BubbleTailSide;
  tailPosition: number;
  tailTip: number;
  tailWidth: number;
  // Keep the original strip and width reference fixed as the tail travels around the body.
  tailInsetSide?: BubbleTailSide;
  // The original tail strip still determines the body bounds of saved bubbles.
  tailLength?: number;
  // Signed distance from the body's edge, as a percentage of the perpendicular dimension.
  tailReach?: number;
};

// Drafts created before style controls use the original silhouette and tail proportions.
export const classicBubbleStyle: BubbleStyle = {
  shape: "rounded",
  outline: "solid",
  cornerRadius: 30,
  relief: 50,
  tailShape: "pointed",
  tailSide: "bottom",
  tailPosition: 29.5,
  tailTip: 22,
  tailWidth: 11,
};

export function bubbleStyleOf(layer: { bubbleStyle?: BubbleStyle }) {
  return layer.bubbleStyle ?? classicBubbleStyle;
}

export function tailIsHorizontal(side: BubbleTailSide) {
  return side === "top" || side === "bottom";
}

const legacyFraction = 0.22;
const legacyLimit = 26;

export function bubbleTailInset(style: BubbleStyle, depth: number) {
  if (style.tailShape === "none") return 0;
  return style.tailLength === undefined
    ? Math.min(depth * legacyFraction, legacyLimit)
    : depth * (style.tailLength / 100);
}

// Inverse of depth - bubbleTailInset for edits made directly on the body.
export function depthWithTail(style: BubbleStyle, body: number) {
  if (style.tailShape === "none") return body;
  return style.tailLength === undefined
    ? Math.min(body / (1 - legacyFraction), body + legacyLimit)
    : body / (1 - style.tailLength / 100);
}
