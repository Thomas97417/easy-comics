import { scaledFontSizes } from "../fonts";
import { transformGeometry, type FrameGeometry } from "@my-better-t-app/backend/geometry";
import { flattenLayers, panelFrame } from "../layer-stack";
import type { Layer, LayerEdit, LayerEntry, LayerUpdate } from "../model";

export function transformChild(layer: Layer, from: FrameGeometry, to: FrameGeometry): LayerUpdate {
  if (
    from.width === to.width &&
    from.height === to.height &&
    from.rotation === to.rotation &&
    from.flipX === to.flipX &&
    from.flipY === to.flipY
  ) {
    return { x: layer.x + (to.x - from.x), y: layer.y + (to.y - from.y) };
  }
  const sx = to.width / from.width, sy = to.height / from.height;
  const placement = layer.kind === "image" ? layer.imagePlacement : undefined;
  return {
    ...transformGeometry(layer, from, to),
    ...("fontSize" in layer && scaledFontSizes(layer, Math.min(sx, sy), 1)),
    ...("textStroke" in layer &&
      layer.textStroke && {
        textStroke: { ...layer.textStroke, width: layer.textStroke.width * Math.min(sx, sy) },
      }),
    ...(placement && {
      imagePlacement: {
        x: placement.x * sx,
        y: placement.y * sy,
        width: placement.width * sx,
        height: placement.height * sy,
      },
    }),
  };
}

// Apply the same transform during pointer preview and commit. A group selection already
// includes its children, so those explicit edits take precedence.
export function panelEdits(entries: LayerEntry[], edits: LayerEdit[]) {
  const patches = new Map(edits.map(({ id, patch }) => [id, patch]));
  const result = [...edits];
  function visit(stack: LayerEntry[]) {
    for (const entry of stack) {
      if (entry.kind !== "group") continue;
      const frame = panelFrame(entry);
      const patch = frame && patches.get(frame.id);
      if (
        frame &&
        patch &&
        [patch.x, patch.y, patch.width, patch.height, patch.rotation, patch.flipX, patch.flipY].some(
          (v) => v !== undefined,
        )
      ) {
        const to = { ...frame, ...patch };
        for (const child of flattenLayers(entry.layers.slice(1))) {
          if (!patches.has(child.id)) result.push({ id: child.id, patch: transformChild(child, frame, to) });
        }
      } else visit(entry.layers);
    }
  }
  visit(entries);
  return result;
}
