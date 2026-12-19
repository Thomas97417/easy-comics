import type { Point } from "./geometry";

const resizeCursors = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"] as const;

// Reuse the same cursor images as the selection turns, including at each 15° snap.
const rotationStep = 15;
const rotationCursors = Array.from({ length: 360 / rotationStep }, (_, i) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">
    <path transform="rotate(${i * rotationStep + 90} 16 16)" stroke="white" stroke-width="1.5" stroke-linejoin="round"
      d="M3 22 5 13 7 15A14 14 0 0 1 25 15L27 13 29 22 19 20 22 18A10 10 0 0 0 10 18L13 20Z"/>
  </svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, crosshair`;
});

function handleCursor(handle: Point, rotation: number, cursors: readonly string[], step: number) {
  const angle = (Math.atan2(handle.y, handle.x) * 180) / Math.PI + rotation;
  const direction = Math.round(angle / step);
  return cursors[((direction % cursors.length) + cursors.length) % cursors.length];
}

export function resizeCursor(handle: Point, rotation: number) {
  return handleCursor(handle, rotation, resizeCursors, 45);
}

export function rotationCursor(handle: Point, rotation: number) {
  return handleCursor(handle, rotation, rotationCursors, rotationStep);
}
