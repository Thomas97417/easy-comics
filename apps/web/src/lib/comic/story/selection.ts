import type { Point, ResizeHandle } from "../geometry";
import type { GuideTargets, SmartGuide } from "../smart-guides";
import type { Size } from "./canvas";
import { snapCard, snapCards } from "./guides";
import { cardBox, type Beat } from "./plan";

type Patch = Point & Partial<Size>;
export type CardPreview = { patches: Map<string, Patch>; guides: SmartGuide[] };
export type Marquee = { box: Point & Size; ids: Set<string> };

export function selectInBox(beats: Beat[], start: Point, end: Point, initial?: ReadonlySet<string>): Marquee {
  const x = Math.min(start.x, end.x), y = Math.min(start.y, end.y);
  const right = Math.max(start.x, end.x), bottom = Math.max(start.y, end.y);
  const ids = new Set(initial);
  for (const beat of beats) {
    const box = cardBox(beat);
    if (box.x < right && box.x + box.width > x && box.y < bottom && box.y + box.height > y) ids.add(beat.id);
  }
  return { ids, box: { x, y, width: right - x, height: bottom - y } };
}

export function previewCards(
  cards: Beat[], delta: Point, handle: ResizeHandle | undefined, scale: number, targets?: GuideTargets,
): CardPreview {
  const patches = new Map<string, Patch>();
  if (cards.length === 1) {
    const [beat] = cards;
    const box = cardBox(beat);
    const { patch, guides } = snapCard(beat, delta, handle, scale, targets);
    if (patch.x !== box.x || patch.y !== box.y ||
      ("width" in patch && (patch.width !== box.width || patch.height !== box.height))) patches.set(beat.id, patch);
    return { patches, guides };
  }

  // La même translation pour toutes les cartes, y compris les positions au demi-pixel.
  const { offset, guides } = snapCards(cards, delta, scale, targets);
  if (offset.x || offset.y) {
    for (const beat of cards) patches.set(beat.id, { x: beat.x + offset.x, y: beat.y + offset.y });
  }
  return { patches, guides };
}

export function applyPreview(beats: Beat[], { patches }: CardPreview) {
  return beats.map(beat => {
    const patch = patches.get(beat.id);
    return patch ? { ...beat, ...patch } : beat;
  });
}
