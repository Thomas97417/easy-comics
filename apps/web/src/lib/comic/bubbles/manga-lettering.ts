import type { BubbleLayout } from "./layout";
import { mangaCurve } from "./manga-curve";

// Find an interior centre even if the frame centre is in a notch. Each row
// is a scan line through the actual ink path and may contain several runs.
const rows = 72;
export function mangaTextArea({ box, style, border }: BubbleLayout, stroke: number) {
  const outline = mangaCurve(box, style.mangaPoints!, style.relief);
  const step = box.height / rows;
  const spans = Array.from({ length: rows }, (_, i) => {
    const y = box.y + (i + 0.5) * step;
    const xs: number[] = [];
    for (let j = 0; j < outline.length; j++) {
      const a = outline[j], b = outline[(j + 1) % outline.length];
      if ((a.y > y) !== (b.y > y)) xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y));
    }
    return xs.sort((a, b) => a - b);
  });

  // Find the widest common interval for each possible band of lines.
  let score = 0, cx = box.x + box.width / 2, middle = rows / 2;
  for (let top = 0; top < rows; top++) {
    const extend = (left: number, right: number, bottom: number) => {
      const area = (right - left) * (bottom + 1 - top);
      if (area > score) {
        score = area;
        cx = (left + right) / 2;
        middle = (top + bottom + 1) / 2;
      }
      const next = spans[bottom + 1];
      if (!next) return;
      for (let k = 0; k < next.length; k += 2) {
        const x = Math.max(left, next[k]), end = Math.min(right, next[k + 1]);
        if (x < end) extend(x, end, bottom + 1);
      }
    };
    const xs = spans[top];
    for (let k = 0; k < xs.length; k += 2) extend(xs[k], xs[k + 1], top);
  }
  const inset = stroke + border * (style.outline === "pencil" ? 0.9 : 0.5);
  const padding = inset + Math.min(16, box.width * 0.05, box.height * 0.07);
  const widths = spans.map(xs => {
    for (let k = 0; k < xs.length; k += 2) {
      const half = Math.min(cx - xs[k], xs[k + 1] - cx);
      if (half > 0) return 2 * (half - padding);
    }
    return 0;
  });
  let reach = Math.min(middle, rows - middle);
  widths.forEach((width, i) => {
    if (width <= 0) reach = Math.min(reach, Math.abs(i + 0.5 - middle));
  });
  function widthAt(distance: number) {
    const radius = (distance + inset) / step;
    const from = Math.max(0, Math.floor(middle - radius));
    const to = Math.min(rows - 1, Math.floor(middle + radius));
    let width = widths[from];
    for (let i = from + 1; i <= to; i++) width = Math.min(width, widths[i]);
    return Math.max(1, width);
  }
  return { cx, cy: box.y + middle * step, height: Math.max(1, 2 * (reach * step - padding)), widthAt };
}
