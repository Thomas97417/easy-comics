export type Geometry = { x: number; y: number; width: number; height: number; rotation: number };
export type FrameGeometry = Geometry & { flipX: boolean; flipY: boolean };
type Point = { x: number; y: number };

export function centeredBounds(page: Pick<Geometry, "width" | "height">, width: number, height: number) {
  const fittedWidth = Math.min(width, Math.round(page.width * 0.9));
  const fittedHeight = Math.min(height, Math.round(page.height * 0.9));
  return {
    x: Math.round((page.width - fittedWidth) / 2),
    y: Math.round((page.height - fittedHeight) / 2),
    width: fittedWidth,
    height: fittedHeight,
  };
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeAngle(value: number) {
  return (((value % 360) + 540) % 360) - 180;
}

export function rotate(point: Point, angle: number): Point {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

export function rotatedBounds(layer: Geometry) {
  const { x: cos, y: sin } = rotate({ x: 1, y: 0 }, layer.rotation);
  const width = Math.abs(cos) * layer.width + Math.abs(sin) * layer.height;
  const height = Math.abs(sin) * layer.width + Math.abs(cos) * layer.height;
  return {
    x: layer.x + (layer.width - width) / 2,
    y: layer.y + (layer.height - height) / 2,
    width,
    height,
  };
}

export function unionBounds(boxes: Omit<Geometry, "rotation">[]) {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - x;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) - y;
  return { x, y, width, height };
}

function rotateBox({ x, y, width, height }: Omit<Geometry, "rotation">, angle: number) {
  const center = rotate({ x: x + width / 2, y: y + height / 2 }, angle);
  return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

// Use the first visible member's axes so the box turns with the selection.
// The same frame can be reconstructed after saving or undoing a rotation.
export function selectionFrame(layers: (Geometry & { hidden?: boolean })[]): Geometry | undefined {
  const visible = layers.filter((layer) => !layer.hidden);
  if (!visible.length) return;
  const { rotation } = visible[0];
  const boxes = visible.map((layer) =>
    rotatedBounds({ ...rotateBox(layer, -rotation), rotation: layer.rotation - rotation }),
  );
  return { ...rotateBox(unionBounds(boxes), rotation), rotation };
}

export function framePoint(frame: FrameGeometry, point: Point) {
  const offset = rotate(
    {
      x: (point.x - 0.5) * frame.width * (frame.flipX ? -1 : 1),
      y: (point.y - 0.5) * frame.height * (frame.flipY ? -1 : 1),
    },
    frame.rotation,
  );
  return { x: frame.x + frame.width / 2 + offset.x, y: frame.y + frame.height / 2 + offset.y };
}

export function transformGeometry(layer: FrameGeometry, from: FrameGeometry, to: FrameGeometry): FrameGeometry {
  const offset = rotate(
    {
      x: layer.x + layer.width / 2 - from.x - from.width / 2,
      y: layer.y + layer.height / 2 - from.y - from.height / 2,
    },
    -from.rotation,
  );
  const center = framePoint(to, {
    x: 0.5 + (offset.x / from.width) * (from.flipX ? -1 : 1),
    y: 0.5 + (offset.y / from.height) * (from.flipY ? -1 : 1),
  });
  const sx = to.width / from.width,
    sy = to.height / from.height;
  const width = layer.width * sx,
    height = layer.height * sy;
  const flipX = from.flipX !== to.flipX,
    flipY = from.flipY !== to.flipY;
  const angle = (layer.rotation - from.rotation) * (flipX !== flipY ? -1 : 1);
  return {
    x: center.x - width / 2,
    y: center.y - height / 2,
    width,
    height,
    flipX: layer.flipX !== flipX,
    flipY: layer.flipY !== flipY,
    rotation: normalizeAngle(to.rotation + angle),
  };
}
