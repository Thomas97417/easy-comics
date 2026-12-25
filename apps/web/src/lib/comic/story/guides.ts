import { resizeFromSize, type Point, type ResizeHandle } from "../geometry";
import { guideTargets, snapLayerPosition, snapSelectionMove, type GuideTargets, type SmartGuide } from "../smart-guides";
import { solveSnap } from "../smart-guides/solve";
import { projectBounds } from "../smart-guides/targets";
import { transformCard, wireLabel, type Camera, type Size } from "./canvas";
import { cardBox, type Beat } from "./plan";

function cardFrame(beat: Beat) {
  return { ...cardBox(beat), id: beat.id, kind: "card" as const, rotation: 0 };
}

export function wireLabelCovered(x: number, y: number, guides: SmartGuide[]) {
  return guides.some(guide => {
    if (guide.kind !== "spacing") return false;
    const box = projectBounds({ x: x - wireLabel.width / 2, y: y - wireLabel.height / 2, ...wireLabel }, guide.axis);
    return guide.gaps.some(gap => gap.from < box.end && gap.to > box.start &&
      gap.position >= box.crossStart && gap.position <= box.crossEnd);
  });
}

export function storyGuideTargets(beats: Beat[], moving: Beat[], camera: Camera, size: Size) {
  const { x, y, scale } = camera;
  const excluded = new Set(moving.map(beat => beat.id));
  const visible = beats.flatMap(beat => {
    if (excluded.has(beat.id)) return [];
    const box = cardFrame(beat);
    if (size.width && size.height && (
      x + box.x * scale >= size.width || x + (box.x + box.width) * scale <= 0 ||
      y + box.y * scale >= size.height || y + (box.y + box.height) * scale <= 0
    )) return [];
    return [{ bounds: box, layer: box }];
  });
  return guideTargets(visible);
}

export function snapCards(cards: Beat[], delta: Point, scale: number, targets?: GuideTargets) {
  if (!targets) return { offset: { x: Math.round(delta.x), y: Math.round(delta.y) }, guides: [] };
  return snapSelectionMove(cards.map(cardFrame), delta, targets, scale);
}

export function snapCard(
  beat: Beat, delta: Point, handle: ResizeHandle | undefined, scale: number, targets?: GuideTargets,
) {
  if (!targets) return { patch: transformCard(beat, delta, handle), guides: [] };
  const box = cardFrame(beat);
  if (!handle) {
    const position = { x: box.x + delta.x, y: box.y + delta.y };
    return snapLayerPosition(box, position, targets, scale);
  }

  // Mesurer au pointeur exact. Seules les tailles entières autorisées peuvent valider un repère.
  const sample = (dx: number, dy: number) => ({
    ...resizeFromSize(box, handle, {
      width: box.width + (delta.x + dx) * handle.x,
      height: box.height + (delta.y + dy) * handle.y,
    }),
    rotation: 0,
  });
  const resize = (dx: number, dy: number) => ({
    ...box, ...transformCard(beat, { x: delta.x + dx, y: delta.y + dy }, handle),
  });
  const { geometry, guides } = solveSnap({
    proposed: sample(0, 0),
    samples: { x: sample(1, 0), y: sample(0, 1) },
    fallback: resize(0, 0),
    matchDimensions: true,
    matchGutters: true,
    apply: offset => resize(offset.x, offset.y),
  }, targets, new Set([beat.id]), scale);
  const { x, y, width, height } = geometry;
  return { patch: { x, y, width, height }, guides };
}
