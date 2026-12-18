export type BubbleShape = "rounded" | "oval" | "rectangle" | "cloud" | "burst" | "manga" | "double";
export type BubbleOutline = "solid" | "dashed" | "dotted" | "pencil";
export type BubbleTailShape = "pointed" | "curved" | "lightning" | "dots" | "none";
export type BubbleTailSide = "bottom" | "left" | "top" | "right";

export type BubbleStyle = {
  shape: BubbleShape;
  outline: BubbleOutline;
  cornerRadius: number;
  relief: number;
  firstLobe?: "right" | "left";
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

export function bubbleTailInset(style: BubbleStyle, depth: number) {
  if (style.tailShape === "none") return 0;
  return style.tailLength === undefined
    ? Math.min(depth * 0.22, 26)
    : depth * (style.tailLength / 100);
}
