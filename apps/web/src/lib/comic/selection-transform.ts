import { clamp, resizeFromSize, rotate, rotatedBounds, unionBounds, type ResizeHandle } from "./geometry";
import type { Geometry, Layer, LayerEdit } from "./model";
import { transformChild } from "./panels/transform";

function rotateBox({ x, y, width, height }: Omit<Geometry, "rotation">, angle: number) {
  const center = rotate({ x: x + width / 2, y: y + height / 2 }, angle);
  return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

// Use the first visible member's axes so the box turns with the selection.
// The same frame can be reconstructed after saving or undoing a rotation.
export function selectionFrame(layers: Layer[]): Geometry | undefined {
  const visible = layers.filter((layer) => !layer.hidden);
  if (!visible.length) return;
  const { rotation } = visible[0];
  const boxes = visible.map((layer) =>
    rotatedBounds({ ...rotateBox(layer, -rotation), rotation: layer.rotation - rotation }),
  );
  return { ...rotateBox(unionBounds(boxes), rotation), rotation };
}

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
