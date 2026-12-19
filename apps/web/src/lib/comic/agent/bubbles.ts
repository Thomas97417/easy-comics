import type { AgentCommand, AgentContext } from "@my-better-t-app/backend/agent/commands";
import { readingOrder, reshapeDoubleBubble, swapReplies } from "../bubbles/double-edit";
import { doubleLobes } from "../bubbles/double-geometry";
import { bubbleLayout, type BubbleBounds } from "../bubbles/layout";
import { mangaHandles } from "../bubbles/manga-curve";
import { clockwise, resetManga, reshapeManga } from "../bubbles/manga-edit";
import { bubbleTailBase, bubbleTailSettings } from "../bubbles/tail-base";
import { aimBubbleTail, moveBubbleTail, tailAttachment, withTip } from "../bubbles/tail-edit";
import { clamp, pointInLayer } from "../geometry";
import type { BubbleLayer, ComicPage } from "../model";

type Patch = Extract<AgentCommand, { tool: "updateLayer" }>["patch"];
type Snapshot = AgentContext["layers"][number];
const unit = { x: 0, y: 0, width: 1, height: 1 };

export function bubbleSettings(layer: BubbleLayer, detailed: boolean): Partial<Snapshot> {
  const layout = bubbleLayout(layer);
  const bubbleTail: Snapshot["bubbleTail"] = bubbleTailSettings(layout);
  if (!detailed) return { bubbleTail };
  const { box, style } = layout;
  const { shape, outline, cornerRadius, relief } = style;
  const bubbleStyle: Snapshot["bubbleStyle"] = { shape, outline, cornerRadius, relief };
  if (shape === "manga") bubbleStyle.mangaPoints = style.mangaPoints;
  if (shape === "double" || bubbleStyle.mangaPoints) {
    const { center } = bubbleTailBase(layout);
    bubbleTail.anchor = {
      x: clamp((center.x - box.x) / box.width, 0, 1),
      y: clamp((center.y - box.y) / box.height, 0, 1),
    };
  }
  if (shape !== "double") return { bubbleStyle, bubbleTail };
  const [firstBounds, secondBounds] = doubleLobes(unit, style);
  return {
    bubbleTail,
    bubbleStyle: { ...bubbleStyle, firstBounds, secondBounds, readingOrder: readingOrder(layer).reverse ? "reverse" : "forward" },
    secondFontSize: layer.secondFontSize ?? "shared",
    dialogueBreak: layer.dialogueBreak !== undefined && layer.dialogueBreak <= 1200 ? layer.dialogueBreak : undefined,
  };
}

function reshape(layer: BubbleLayer, changes: NonNullable<Patch["bubbleStyle"]>): BubbleLayer {
  const { mangaPoints, resetManga: reset, firstBounds, secondBounds, readingOrder: order, ...appearance } = changes;
  const style = { ...bubbleLayout(layer).style, ...appearance };
  let next = { ...layer, bubbleStyle: style };
  const { box } = bubbleLayout(next);
  if (reset) next.bubbleStyle = resetManga(next);
  if (mangaPoints) {
    const points = mangaHandles(box, clockwise(mangaPoints), style.relief);
    const patch = reshapeManga(next, points, !style.mangaPoints);
    if (!patch) throw new Error("Tracé manga trop petit ou invalide. Agrandissez le contour de la bulle.");
    next = { ...next, ...patch };
  }
  if (firstBounds || secondBounds) {
    const [a, b] = doubleLobes(unit, style);
    const lobes = doubleLobes(box, { ...style, lobes: [{ ...a, ...firstBounds }, { ...b, ...secondBounds }] });
    const bounded = (part: BubbleBounds) => ({
      ...part, width: Math.max(8, part.width), height: Math.max(8, part.height),
    });
    const patch = reshapeDoubleBubble(next, firstBounds && bounded(lobes[0]), secondBounds && bounded(lobes[1]));
    if (Math.max(patch.width, patch.height) > 8000) throw new Error("Double bulle trop grande.");
    next = { ...next, ...patch };
  }
  if (order && readingOrder(next).reverse !== (order === "reverse")) next.bubbleStyle = swapReplies(next.bubbleStyle);
  return next;
}

function editTail(page: ComicPage, layer: BubbleLayer, changes: NonNullable<Patch["bubbleTail"]>) {
  const { target, anchor, tailSide, tailPosition, ...settings } = changes;
  let style = bubbleLayout(layer).style;
  if (anchor) {
    const layout = bubbleLayout(layer);
    const { box } = layout;
    const base = bubbleTailBase(layout);
    const hit = base.contour.nearest({ x: box.x + anchor.x * box.width, y: box.y + anchor.y * box.height });
    style = moveBubbleTail(layer, tailAttachment(layout, base, hit));
  } else if (tailSide || tailPosition !== undefined) {
    // Explicit tip coordinates already describe the final frame.
    const attachment = { ...(tailSide && { tailSide }), ...(tailPosition !== undefined && { tailPosition }) };
    style = target || (settings.tailTip !== undefined && settings.tailReach !== undefined)
      ? { ...style, ...attachment, ...(style.mangaPoints && { mangaTail: undefined }) }
      : moveBubbleTail(layer, attachment);
  }
  const bubbleStyle = { ...style, ...settings };
  if (!target) return bubbleStyle;
  const point = { x: page.width * target.x / 100, y: page.height * target.y / 100 };
  if (bubbleStyle.tailShape === "none") bubbleStyle.tailShape = "pointed";
  const bubble = { ...layer, bubbleStyle };
  return anchor ? withTip(bubbleLayout(bubble), pointInLayer(bubble, point))
    : aimBubbleTail(bubble, point, { tailSide, tailPosition });
}

export function editBubble(page: ComicPage, layer: BubbleLayer, changes: Patch) {
  const { bubbleStyle, secondFontSize, bubbleTail } = changes;
  const next = bubbleStyle ? reshape(layer, bubbleStyle) : { ...layer };
  if (secondFontSize !== undefined) next.secondFontSize = secondFontSize === "shared" ? undefined : secondFontSize;
  if (bubbleTail) next.bubbleStyle = editTail(page, next, bubbleTail);
  return next;
}
