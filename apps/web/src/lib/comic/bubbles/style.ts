import { classicBubbleStyle, type BubbleStyle, type BubbleTailSide } from "@my-better-t-app/backend/bubble-style";

export * from "@my-better-t-app/backend/bubble-style";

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
