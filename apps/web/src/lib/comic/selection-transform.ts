import { clamp, resizeFromSize, type ResizeHandle } from "./geometry";
import type { Geometry, Layer, LayerEdit } from "./model";
import { transformChild } from "./panels/transform";

export { selectionFrame } from "@my-better-t-app/backend/geometry";

export function selectionEdits(
  layers: Layer[],
  frame: Geometry,
  patch: Partial<Geometry>,
  handle?: ResizeHandle,
): LayerEdit[] {
  const from = { ...frame, flipX: false, flipY: false };
  const to = { ...from, ...patch };
  if (patch.width !== undefined || patch.height !== undefined) {
    const ratio = patch.width !== undefined ? patch.width / frame.width : patch.height! / frame.height;
    const smallest = Math.min(...layers.map((layer) => Math.min(layer.width, layer.height)));
    const scale = clamp(ratio, Math.min(1, 1 / smallest), Math.max(1, 8000 / Math.max(frame.width, frame.height)));
    to.width = frame.width * scale;
    to.height = frame.height * scale;
    if (handle) Object.assign(to, resizeFromSize(frame, handle, to));
  }
  return layers.map((layer) => ({ id: layer.id, patch: transformChild(layer, from, to) }));
}
