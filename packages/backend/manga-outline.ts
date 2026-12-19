type BubbleBounds = { x: number; y: number; width: number; height: number };
export const originalIndices = [0, 20, 40, 60, 80, 100, 110, 120, 130, 140, 150, 160, 180];

// A few long pen movements, with a tighter turn on the lower left.
// Each segment gives the two control points and the end, in a 100 × 100 frame.
const strokes = [
  [100, 54, 99, 60, 92, 68],
  [89, 73, 91, 87, 80, 92],
  [73, 96, 60, 95, 47, 96],
  [35, 96, 31, 98, 25, 99],
  [19, 100, 13, 87, 11, 77],
  [9, 66, 0, 43, 1, 29],
  [2, 14, 8, 2, 26, 1.5],
  [45, 0, 68, 3, 87, 13],
  [93, 16, 92, 20, 96, 24],
  [99, 28, 100, 36, 100, 44],
];

// Sample once. Varying the radius along each ray keeps the tail attachment
// unique at any irregularity setting, even while resizing a bubble.
const rays = strokes.flatMap(([ax, ay, bx, by, ex, ey], i) => {
  const [, , , , sx, sy] = strokes[(i + strokes.length - 1) % strokes.length];
  return Array.from({ length: 20 }, (_, j) => {
    const t = j / 20;
    const s = 1 - t;
    const curve = (start: number, a: number, b: number, end: number) =>
      (s ** 3 * start + 3 * s * s * t * a + 3 * s * t * t * b + t ** 3 * end) / 50 - 1;
    const x = curve(sx, ax, bx, ex);
    const y = curve(sy, ay, by, ey);
    const angle = Math.atan2(y, x);
    const ripple = 0.006 * Math.sin(17 * angle) + 0.003 * Math.sin(31 * angle + 1);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const limit = 1 / Math.max(Math.abs(cos), Math.abs(sin));
    return { cos, sin, variation: Math.min(limit, Math.hypot(x, y) + ripple) - 1 };
  });
});

export function mangaOutline(box: BubbleBounds, relief: number) {
  return rays.map(({ cos, sin, variation }) => {
    const radius = 1 + variation * relief / 100;
    return {
      x: box.x + box.width / 2 * (1 + radius * cos),
      y: box.y + box.height / 2 * (1 + radius * sin),
    };
  });
}

export function templateHandles(box: BubbleBounds, relief: number) {
  const outline = mangaOutline(box, relief);
  return originalIndices.map(i => outline[i]);
}
