import { z } from "zod";
import { bubblePresets } from "../bubble-presets";
import { maxMangaPoints, type BubbleShape } from "../bubble-style";
import { comicFonts, type ComicFont } from "../comic-fonts";
import { validPolygon } from "../panel-shapes";
import { percent, point } from "./graphics";

export const font = z.enum(Object.keys(comicFonts) as ComicFont[]);
export const fonts = Object.entries(comicFonts).map(([id, { name }]) => ({ id, name }));
export const preset = z.enum(bubblePresets.map(item => item.id));
export const bubbles = bubblePresets.map(({ id, name, appearance, ...options }) => {
  const { shape, outline, relief, cornerRadius, tailShape, tailSide, tailPosition, tailWidth, tailTip } = appearance.bubbleStyle;
  return {
    id, name, ...("size" in options && { size: options.size }),
    fill: appearance.fill, border: appearance.border, borderColor: appearance.borderColor,
    bubbleStyle: { shape, outline, relief, cornerRadius },
    bubbleTail: { tailShape, tailSide, tailPosition, tailWidth, tailTip },
  };
});

const bubbleTail = z.strictObject({
  tailShape: z.enum(["pointed", "curved", "lightning", "dots", "none"]),
  tailSide: z.enum(["bottom", "left", "top", "right"]),
  tailPosition: percent,
  tailWidth: percent.min(4),
  tailTip: z.number(),
  tailReach: z.number(),
  anchor: point.optional(),
});

// Lobe coordinates are fractions of the current body. A lobe can extend
// beyond the old frame, which is then recomputed by the editor.
const offset = z.number().min(-1).max(2);
const extent = z.number().min(0).max(2).refine(n => n > 0);
const lobe = z.strictObject({ x: offset, y: offset, width: extent, height: extent });
const mangaPoint = point.extend({ corner: z.boolean().optional() });
const style = z.strictObject({
  shape: z.enum(["rounded", "oval", "rectangle", "cloud", "burst", "manga", "double"]),
  outline: z.enum(["solid", "dashed", "dotted", "pencil"]),
  relief: percent,
  cornerRadius: z.number().min(0).max(4000),
  mangaPoints: z.array(mangaPoint).min(3).max(maxMangaPoints).refine(validPolygon).optional(),
  readingOrder: z.enum(["forward", "reverse"]).optional(),
  firstBounds: lobe.partial().optional(),
  secondBounds: lobe.partial().optional(),
});

export const bubbleSnapshot = {
  bubbleStyle: style.optional(),
  bubbleTail: bubbleTail.optional(),
  secondFontSize: z.union([z.number(), z.literal("shared")]).optional(),
  dialogueBreak: z.number().int().min(0).max(1200).optional(),
};

const options = z.strictObject({
  bubbleStyle: style.partial().extend({ resetManga: z.boolean().optional() }).optional(),
  bubbleTail: bubbleTail.partial().extend({
    target: z.strictObject({ x: percent, y: percent }).optional(),
  }).optional(),
  secondFontSize: z.union([z.number().min(6).max(640), z.literal("shared")]).optional(),
});

export const bubbleOptions = options.shape;
type Settings = z.infer<typeof options> & { preset?: z.infer<typeof preset> };

// Resolve edits in order, including a preset chosen earlier in the same plan.
export function checkBubble(current: BubbleShape | undefined, changes: Settings) {
  const { bubbleStyle: settings, bubbleTail: tail, secondFontSize } = changes;
  const model = bubblePresets.find(item => item.id === changes.preset);
  const shape = settings?.shape ?? model?.appearance.bubbleStyle.shape ?? current ?? "rounded";
  for (const part of [settings, tail, settings?.firstBounds, settings?.secondBounds]) {
    if (part && !Object.keys(part).length) throw new Error("Indiquez les réglages de la bulle à modifier.");
  }
  if (settings?.resetManga && settings.mangaPoints) throw new Error("Choisissez un tracé ou sa réinitialisation.");
  if ((settings?.mangaPoints || settings?.resetManga) && shape !== "manga")
    throw new Error("Le tracé libre nécessite une bulle Manga ou Crayon.");
  if ((settings?.readingOrder || settings?.firstBounds || settings?.secondBounds || secondFontSize !== undefined) && shape !== "double")
    throw new Error("Ces réglages nécessitent une double bulle.");
  if (tail?.target && tail.tailShape === "none") throw new Error("Choisissez une queue visible pour désigner une cible.");
  if (tail?.anchor && (tail.tailSide || tail.tailPosition !== undefined))
    throw new Error("Choisissez anchor ou le couple tailSide et tailPosition pour placer l’attache.");
  return shape;
}
